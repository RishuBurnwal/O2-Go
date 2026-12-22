<?php
/**
 * O2 Go live API — PHP 8.1 front controller for Hostinger (LiteSpeed, no Node).
 *
 * Serves the same `/api/admin/*` contract the React admin panel expects and
 * stores all data in the live MariaDB database. Extended with catalog,
 * checkout, customer auth and Need Help endpoints in later sections.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

/* --------------------------------- config -------------------------------- */

function load_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }
    $candidates = [
        __DIR__ . '/../../o2go-api-config.php',
        __DIR__ . '/../o2go-api-config.php',
        __DIR__ . '/o2go-api-config.php',
    ];
    foreach ($candidates as $path) {
        if (is_file($path)) {
            $loaded = require $path;
            if (is_array($loaded)) {
                $config = $loaded;
                return $config;
            }
        }
    }
    json_error('Server configuration missing.', 500);
    exit;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $cfg = load_config();
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $cfg['db_host'] ?? '127.0.0.1',
        (int)($cfg['db_port'] ?? 3306),
        $cfg['db_name'] ?? ''
    );
    try {
        $pdo = new PDO($dsn, (string)($cfg['db_user'] ?? ''), (string)($cfg['db_pass'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        json_error('Database connection failed.', 500);
        exit;
    }
    return $pdo;
}

/* --------------------------------- helpers ------------------------------- */

function json_out($body, int $status = 200): void
{
    // Any authenticated call that extended the idle window returns the fresh
    // token so the browser can keep its copy in sync.
    if (!empty($GLOBALS['o2go_refreshed_token'])) {
        header('X-Admin-Token: ' . $GLOBALS['o2go_refreshed_token']);
        header('Access-Control-Expose-Headers: X-Admin-Token');
    }
    if (!empty($GLOBALS['o2go_session_meta'])) {
        header('X-Admin-Session: ' . json_encode($GLOBALS['o2go_session_meta'], JSON_UNESCAPED_SLASHES));
        header('Access-Control-Expose-Headers: X-Admin-Token, X-Admin-Session');
    }
    if (!empty($GLOBALS['o2go_customer_token'])) {
        header('X-Customer-Token: ' . $GLOBALS['o2go_customer_token']);
        header('Access-Control-Expose-Headers: X-Admin-Token, X-Admin-Session, X-Customer-Token');
    }
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(string $message, int $status = 400, array $extra = []): void
{
    json_out(array_merge(['error' => $message, 'message' => $message], $extra), $status);
}

function read_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function str_val($value, string $fallback = ''): string
{
    if (is_string($value)) {
        return $value;
    }
    if (is_int($value) || is_float($value)) {
        return (string)$value;
    }
    return $fallback;
}

/**
 * Read a string field from an input array, using `$fallback` when the key is
 * absent (or null). Unlike `$input[$key] ?? ''`, an absent key never wipes an
 * existing DB value with an empty string.
 */
function field_str(array $input, string $key, string $fallback = ''): string
{
    return array_key_exists($key, $input) && $input[$key] !== null
        ? str_val($input[$key], $fallback)
        : $fallback;
}

function num_val($value, float $fallback = 0.0): float
{
    return (is_numeric($value) ? (float)$value : $fallback);
}

function int_val($value, int $fallback = 0): int
{
    return (is_numeric($value) ? (int)$value : $fallback);
}

function parse_json_array($value): array
{
    if (is_array($value)) {
        return array_values($value);
    }
    if (!is_string($value) || trim($value) === '') {
        return [];
    }
    $decoded = json_decode($value, true);
    return is_array($decoded) ? array_values($decoded) : [];
}

function parse_json_object($value): array
{
    if (is_array($value)) {
        return $value;
    }
    if (!is_string($value) || trim($value) === '') {
        return [];
    }
    $decoded = json_decode($value, true);
    return is_array($decoded) ? $decoded : [];
}

function is_duplicate_error(Throwable $e): bool
{
    if ($e instanceof PDOException) {
        $code = (string)($e->getCode() ?? '');
        $msg = $e->getMessage();
        return $code === '23000' || stripos($msg, 'Duplicate entry') !== false || stripos($msg, 'UNIQUE') !== false;
    }
    return false;
}

function token_from_request(): string
{
    $header = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
    if (is_string($header) && $header !== '') {
        return trim($header);
    }
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (is_string($auth) && stripos($auth, 'bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    $cookie = $_COOKIE['o2go_admin'] ?? '';
    return is_string($cookie) ? trim($cookie) : '';
}

/* ------------------------------- JWT tokens ------------------------------ */

/** Idle window: a session dies after 30 minutes without a request (1800s). */
const ADMIN_IDLE_SECONDS = 1800;

/** Absolute cap: a session can never outlive 24 hours from sign-in. */
const ADMIN_MAX_SESSION_SECONDS = 86400;

function b64url_encode(string $raw): string
{
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function b64url_decode(string $encoded): string
{
    $padded = str_pad(strtr($encoded, '-_', '+/'), (int)(ceil(strlen($encoded) / 4) * 4), '=');
    $decoded = base64_decode($padded, true);
    return $decoded === false ? '' : $decoded;
}

function jwt_secret(): string
{
    static $secret = null;
    if ($secret !== null) {
        return $secret;
    }
    $cfg = load_config();
    $configured = isset($cfg['jwt_secret']) && is_string($cfg['jwt_secret']) ? $cfg['jwt_secret'] : '';
    $secret = $configured !== ''
        ? $configured
        : hash('sha256', (string)($cfg['db_pass'] ?? '') . '|o2go-admin-jwt');
    return $secret;
}

/** Sign a compact HS256 JWT with the given claims. */
function jwt_sign(array $claims): string
{
    $header = b64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = b64url_encode(json_encode($claims, JSON_UNESCAPED_SLASHES));
    $signature = b64url_encode(hash_hmac('sha256', $header . '.' . $payload, jwt_secret(), true));
    return $header . '.' . $payload . '.' . $signature;
}

/** Verify a JWT and return its claims, or null when invalid / expired. */
function jwt_verify(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) {
        return null;
    }
    [$header, $payload, $signature] = $parts;
    $expected = b64url_encode(hash_hmac('sha256', $header . '.' . $payload, jwt_secret(), true));
    if (!hash_equals($expected, $signature)) {
        return null;
    }
    $claims = json_decode(b64url_decode($payload), true);
    if (!is_array($claims)) {
        return null;
    }
    $now = time();
    if (isset($claims['exp']) && (int)$claims['exp'] < $now) {
        return null;
    }
    return $claims;
}

function current_request_token(): string
{
    $token = token_from_request();
    if ($token !== '') {
        return $token;
    }
    // The signed-in browser may hold the token only in the HttpOnly cookie,
    // which is checked inside token_from_request(); nothing else to read here.
    return '';
}

/**
 * Resolve the signed-in admin for the request token.
 *
 * Two independent clocks guard the session:
 *  - idle: `admin_sessions.expires_at` is a sliding deadline pushed 30 minutes
 *    into the future by every authenticated request;
 *  - absolute: `created_at + 24h`, never extended, so a session cannot live
 *    longer than a day even with continuous activity.
 *
 * The JWT proves the token was issued by us; the `admin_sessions` row proves it
 * was not revoked. Every successful check slides the idle deadline and hands
 * the browser a replacement JWT that expires with the session.
 */
function admin_username_for_token(string $token): ?string
{
    if ($token === '') {
        return null;
    }
    $claims = jwt_verify($token);
    if ($claims === null) {
        return null;
    }
    $username = isset($claims['sub']) ? (string)$claims['sub'] : '';
    $jti = isset($claims['jti']) ? (string)$claims['jti'] : '';
    if ($username === '' || $jti === '') {
        return null;
    }

    $stmt = db()->prepare(
        'SELECT token, username, expires_at, (UNIX_TIMESTAMP(created_at) * 1000) AS created_ms '
        . 'FROM admin_sessions WHERE token = ? LIMIT 1'
    );
    $stmt->execute([$jti]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    // A disabled account loses every live session immediately.
    $activeStmt = db()->prepare('SELECT is_active FROM admins WHERE username = ? LIMIT 1');
    $activeStmt->execute([$username]);
    if ((int)($activeStmt->fetchColumn() ?: 0) !== 1) {
        db()->prepare('DELETE FROM admin_sessions WHERE token = ?')->execute([$jti]);
        return null;
    }

    $nowMs = (int)round(microtime(true) * 1000);
    $createdMs = (int)$row['created_ms'];
    // Guard against a clock skew between PHP and MariaDB making created_ms bogus.
    if ($createdMs <= 0 || $createdMs > $nowMs) {
        $createdMs = $nowMs;
    }
    $absoluteMs = $createdMs + ADMIN_MAX_SESSION_SECONDS * 1000;

    $expire = function () use ($jti): void {
        db()->prepare('DELETE FROM admin_sessions WHERE token = ?')->execute([$jti]);
    };

    if ($nowMs >= $absoluteMs || $nowMs >= (int)$row['expires_at']) {
        $expire();
        return null;
    }

    // Slide the idle deadline, but never past the 24-hour absolute cap.
    $newExpiryMs = min($nowMs + ADMIN_IDLE_SECONDS * 1000, $absoluteMs);
    db()->prepare('UPDATE admin_sessions SET expires_at = ? WHERE token = ?')->execute([$newExpiryMs, $jti]);

    $GLOBALS['o2go_session_meta'] = [
        'idleExpiresAt' => (int)round($newExpiryMs / 1000),
        'absoluteExpiresAt' => (int)round($absoluteMs / 1000),
        'idleSeconds' => ADMIN_IDLE_SECONDS,
    ];

    $refreshed = jwt_sign([
        'sub' => $username,
        'jti' => $jti,
        'iat' => time(),
        'exp' => (int)round($newExpiryMs / 1000),
    ]);
    $GLOBALS['o2go_refreshed_token'] = $refreshed;
    setcookie('o2go_admin', $refreshed, [
        'expires' => (int)round($newExpiryMs / 1000),
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'),
    ]);
    return $username;
}

function require_admin(): string
{
    $username = admin_username_for_token(token_from_request());
    if ($username === null) {
        json_error('Please sign in to continue.', 401);
    }
    return $username;
}

/* --------------------------- RBAC + audit trail --------------------------- */

/**
 * Permission map (least privilege, SOP section 21).
 * Owner is implicit superuser. Every admin route guards with require_permission().
 * Keep in sync with src/lib/admin-types.ts (ROLE_PERMISSIONS) and docs/ADMIN_PERMISSIONS.md.
 */
const ROLE_PERMISSIONS = [
    'owner' => ['*'],
    'admin' => [
        'dashboard.view', 'orders.view', 'orders.edit', 'orders.delete', 'orders.export',
        'catalog.view', 'catalog.edit', 'products.delete',
        'accessories.view', 'accessories.edit',
        'brands.view', 'brands.edit', 'brands.delete',
        'coupons.view', 'coupons.edit', 'coupons.delete',
        'content.view', 'content.edit', 'content.delete',
        'reviews.view', 'reviews.edit', 'reviews.delete',
        'leads.view', 'leads.edit', 'leads.delete',
        'customers.view', 'customers.edit', 'customers.delete',
        'rx.view', 'rx.review',
        'fulfillment.view', 'fulfillment.edit', 'fulfillment.delete',
        'finance.view', 'finance.edit',
        'settings.view', 'settings.edit',
        'audit.view',
    ],
    'catalog' => [
        'dashboard.view',
        'catalog.view', 'catalog.edit',
        'accessories.view', 'accessories.edit',
        'brands.view', 'brands.edit', 'brands.delete',
        'coupons.view', 'coupons.edit', 'coupons.delete',
    ],
    'support' => [
        'dashboard.view',
        'orders.view', 'orders.edit',
        'leads.view', 'leads.edit', 'leads.delete',
        'customers.view', 'customers.edit',
        'rx.view', 'rx.review',
        'content.view', 'content.edit',
        'reviews.view', 'reviews.edit',
    ],
    'finance' => [
        'dashboard.view',
        'orders.view', 'orders.export',
        'finance.view', 'finance.edit',
        'coupons.view', 'coupons.edit',
        'audit.view',
    ],
    'rx_reviewer' => [
        'dashboard.view',
        'orders.view',
        'rx.view', 'rx.review',
        'customers.view',
    ],
    'fulfillment' => [
        'dashboard.view',
        'orders.view', 'orders.edit',
        'fulfillment.view', 'fulfillment.edit', 'fulfillment.delete',
        'catalog.view',
    ],
    'analytics' => [
        'dashboard.view',
        'orders.view',
        'finance.view',
        'catalog.view',
        'leads.view',
        'audit.view',
    ],
];

/** SQL constant for owner-submitted types; kept as a function for testability. */
function admin_role(string $username): string
{
    $stmt = db()->prepare('SELECT role FROM admins WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    return (string)($stmt->fetchColumn() ?: '');
}

function admin_permissions(string $role): array
{
    $map = ROLE_PERMISSIONS;
    if ($role === 'owner') {
        return ['*'];
    }
    return $map[$role] ?? [];
}

function admin_can(string $username, string $permission): bool
{
    $perms = admin_permissions(admin_role($username));
    return in_array('*', $perms, true) || in_array($permission, $perms, true);
}

function require_permission(string $username, string $permission): void
{
    if (!admin_can($username, $permission)) {
        json_error('You do not have permission to perform this action.', 403);
    }
}

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64);
}

/**
 * Record one mutation in audit_log. Never throws: a logging problem must not break
 * the business action that already succeeded.
 */
function audit_log(string $actor, string $action, string $entity, string $entityId, $before = null, $after = null): void
{
    try {
        db()->prepare(
            'INSERT INTO audit_log (actor, action, entity, entity_id, before_json, after_json, ip) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            substr($actor, 0, 60),
            substr($action, 0, 80),
            substr($entity, 0, 60),
            substr($entityId, 0, 120),
            $before === null ? null : json_encode($before, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $after === null ? null : json_encode($after, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            client_ip(),
        ]);
    } catch (Throwable $e) {
        // swallow — audit must never break the request
    }
}

function list_audit_log(int $limit = 200, string $entity = ''): array
{
    $limit = max(1, min(500, $limit));
    $params = [];
    $sql = 'SELECT * FROM audit_log';
    if ($entity !== '') {
        $sql .= ' WHERE entity = ?';
        $params[] = $entity;
    }
    $sql .= ' ORDER BY id DESC LIMIT ' . $limit;
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $out = [];
    foreach ($stmt->fetchAll() as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'actor' => str_val($r['actor'] ?? ''),
            'action' => str_val($r['action'] ?? ''),
            'entity' => str_val($r['entity'] ?? ''),
            'entityId' => str_val($r['entity_id'] ?? ''),
            'before' => $r['before_json'] !== null ? json_decode((string)$r['before_json'], true) : null,
            'after' => $r['after_json'] !== null ? json_decode((string)$r['after_json'], true) : null,
            'ip' => str_val($r['ip'] ?? ''),
            'createdAt' => str_val($r['created_at'] ?? ''),
        ];
    }
    return $out;
}

/* ------------------------------ admin accounts --------------------------- */

const ADMIN_MAX_FAILED_LOGINS = 5;
const ADMIN_LOCK_SECONDS = 900;

function password_hash_modern(string $password): string
{
    return password_hash($password, PASSWORD_DEFAULT);
}

function password_needs_rehash_modern(string $hash): bool
{
    return str_starts_with($hash, '$') && password_needs_rehash($hash, PASSWORD_DEFAULT);
}

function hash_password_sha256(string $password, string $salt): string
{
    return hash('sha256', $salt . ':' . $password);
}

function record_admin_login_attempt(string $username, bool $success): void
{
    try {
        db()->prepare('INSERT INTO admin_login_attempts (username, ip, success) VALUES (?, ?, ?)')
            ->execute([substr($username, 0, 60), client_ip(), $success ? 1 : 0]);
    } catch (Throwable $e) {
        // non-fatal bookkeeping
    }
}

function verify_admin(string $username, string $password): bool
{
    $stmt = db()->prepare('SELECT password_hash, salt, is_active, locked_until FROM admins WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    $row = $stmt->fetch();
    if (!$row || (int)$row['is_active'] !== 1) {
        return false;
    }
    $now = date('Y-m-d H:i:s');
    if (!empty($row['locked_until']) && (string)$row['locked_until'] > $now) {
        return false;
    }
    $stored = (string)$row['password_hash'];
    $ok = false;
    if (str_starts_with($stored, '$2y$') || str_starts_with($stored, '$argon2')) {
        $ok = password_verify($password, $stored);
    } else {
        $ok = hash_equals(strtolower($stored), hash_password_sha256($password, (string)$row['salt']));
    }
    if ($ok) {
        // Transparently upgrade legacy salted-SHA256 hashes to bcrypt on next login.
        if (!str_starts_with($stored, '$')) {
            try {
                db()->prepare('UPDATE admins SET password_hash = ?, salt = \'\', failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?')
                    ->execute([password_hash_modern($password), $username]);
            } catch (Throwable $e) {
                db()->prepare('UPDATE admins SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?')
                    ->execute([$username]);
            }
        } else {
            if (password_needs_rehash_modern($stored)) {
                db()->prepare('UPDATE admins SET password_hash = ? WHERE username = ?')
                    ->execute([password_hash_modern($password), $username]);
            }
            db()->prepare('UPDATE admins SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW() WHERE username = ?')
                ->execute([$username]);
        }
        record_admin_login_attempt($username, true);
        return true;
    }
    // Failed attempt: count and lock after the threshold.
    $countStmt = db()->prepare('SELECT failed_login_count FROM admins WHERE username = ? LIMIT 1');
    $countStmt->execute([$username]);
    $count = (int)($countStmt->fetchColumn() ?: 0) + 1;
    if ($count >= ADMIN_MAX_FAILED_LOGINS) {
        db()->prepare('UPDATE admins SET failed_login_count = ?, locked_until = DATE_ADD(NOW(), INTERVAL ? SECOND) WHERE username = ?')
            ->execute([$count, ADMIN_LOCK_SECONDS, $username]);
    } else {
        db()->prepare('UPDATE admins SET failed_login_count = ? WHERE username = ?')
            ->execute([$count, $username]);
    }
    record_admin_login_attempt($username, false);
    return false;
}

function create_admin_session(string $username): string
{
    $nowMs = (int)round(microtime(true) * 1000);
    // Drop this account's dead rows so the table cannot grow without bound.
    db()->prepare('DELETE FROM admin_sessions WHERE expires_at < ?')->execute([$nowMs]);

    $jti = bin2hex(random_bytes(16));
    $idleExpiryMs = min($nowMs + ADMIN_IDLE_SECONDS * 1000, $nowMs + ADMIN_MAX_SESSION_SECONDS * 1000);
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';
    $agent = substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255);
    $stmt = db()->prepare(
        'INSERT INTO admin_sessions (token, username, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)'
    );
    $stmt->execute([$jti, $username, $idleExpiryMs, substr((string)$ip, 0, 64), $agent]);

    $GLOBALS['o2go_session_meta'] = [
        'idleExpiresAt' => (int)round($idleExpiryMs / 1000),
        'absoluteExpiresAt' => (int)round(($nowMs + ADMIN_MAX_SESSION_SECONDS * 1000) / 1000),
        'idleSeconds' => ADMIN_IDLE_SECONDS,
    ];

    return jwt_sign([
        'sub' => $username,
        'jti' => $jti,
        'iat' => time(),
        'exp' => (int)round($idleExpiryMs / 1000),
    ]);
}

function delete_admin_session(string $token): void
{
    if ($token === '') {
        return;
    }
    $claims = jwt_verify($token);
    $jti = is_array($claims) && isset($claims['jti']) ? (string)$claims['jti'] : '';
    if ($jti === '') {
        return;
    }
    db()->prepare('DELETE FROM admin_sessions WHERE token = ?')->execute([$jti]);
}

/* ---------------------------------- orders -------------------------------- */

const ORDER_STATUSES = ['pending', 'confirmed', 'cancelled', 'error', 'shipped', 'delivered'];

function is_order_status($value): bool
{
    return is_string($value) && in_array($value, ORDER_STATUSES, true);
}

function order_item_from_row(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'kind' => str_val($row['kind'] ?? 'product', 'product'),
        'ref' => str_val($row['ref'] ?? ''),
        'name' => str_val($row['name'] ?? ''),
        'qty' => (int)($row['qty'] ?? 0),
        'unitPriceCents' => (int)($row['unit_price_cents'] ?? 0),
        'lineTotalCents' => (int)($row['line_total_cents'] ?? 0),
        'requiresRx' => ((int)($row['requires_rx'] ?? 0) === 1),
        'meta' => parse_json_object($row['meta'] ?? null),
    ];
}

function order_from_row(array $row, array $items): array
{
    $id = (int)$row['id'];
    $mappedItems = [];
    foreach ($items as $item) {
        if ((int)$item['order_id'] === $id) {
            $mappedItems[] = order_item_from_row($item);
        }
    }
    return [
        'id' => $id,
        'reference' => str_val($row['reference'] ?? ''),
        'status' => str_val($row['status'] ?? ''),
        'paymentMethod' => str_val($row['payment_method'] ?? ''),
        'paymentStatus' => str_val($row['payment_status'] ?? ''),
        'paymentOrderId' => str_val($row['payment_order_id'] ?? ''),
        'paymentCaptureId' => str_val($row['payment_capture_id'] ?? ''),
        'customerName' => str_val($row['customer_name'] ?? ''),
        'customerEmail' => str_val($row['customer_email'] ?? ''),
        'customerPhone' => str_val($row['customer_phone'] ?? ''),
        'shippingAddress' => parse_json_object($row['shipping_address'] ?? null),
        'delivery' => parse_json_object($row['delivery'] ?? null),
        'rx' => parse_json_object($row['rx'] ?? null),
        'subtotalCents' => (int)($row['subtotal_cents'] ?? 0),
        'discountCents' => (int)($row['discount_cents'] ?? 0),
        'shippingCents' => (int)($row['shipping_cents'] ?? 0),
        'taxCents' => (int)($row['tax_cents'] ?? 0),
        'totalCents' => (int)($row['total_cents'] ?? 0),
        'couponCode' => str_val($row['coupon_code'] ?? ''),
        'fulfillmentStatus' => str_val($row['fulfillment_status'] ?? 'unfulfilled', 'unfulfilled'),
        'rxStatus' => str_val($row['rx_status'] ?? 'pending', 'pending'),
        'userId' => $row['user_id'] !== null ? (int)$row['user_id'] : null,
        'source' => str_val($row['source'] ?? 'website'),
        'cancelledAt' => $row['cancelled_at'] !== null ? str_val($row['cancelled_at']) : null,
        'notes' => str_val($row['notes'] ?? ''),
        'createdAt' => str_val($row['created_at'] ?? ''),
        'updatedAt' => str_val($row['updated_at'] ?? ''),
        'items' => $mappedItems,
    ];
}

function public_order_status(string $reference, string $email): ?array
{
    $reference = trim($reference);
    $email = strtolower(trim($email));
    if ($reference === '' || $email === '') {
        return null;
    }
    $stmt = db()->prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1');
    $stmt->execute([$reference]);
    $row = $stmt->fetch();
    if (!$row || strtolower(trim((string)($row['customer_email'] ?? ''))) !== $email) {
        return null;
    }
    $itemStmt = db()->prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id');
    $itemStmt->execute([(int)$row['id']]);
    $items = [];
    foreach ($itemStmt->fetchAll() as $it) {
        $items[] = [
            'name' => str_val($it['name'] ?? ''),
            'kind' => str_val($it['kind'] ?? 'product', 'product'),
            'qty' => (int)($it['qty'] ?? 0),
            'lineTotalCents' => (int)($it['line_total_cents'] ?? 0),
        ];
    }
    $shipping = parse_json_object($row['shipping_address'] ?? null);
    return [
        'reference' => str_val($row['reference'] ?? ''),
        'status' => str_val($row['status'] ?? ''),
        'paymentMethod' => str_val($row['payment_method'] ?? ''),
        'paymentStatus' => str_val($row['payment_status'] ?? ''),
        'createdAt' => str_val($row['created_at'] ?? ''),
        'updatedAt' => str_val($row['updated_at'] ?? ''),
        'customerName' => str_val($row['customer_name'] ?? ''),
        'shippingCity' => str_val($shipping['city'] ?? ''),
        'shippingState' => str_val($shipping['state'] ?? ''),
        'subtotalCents' => (int)($row['subtotal_cents'] ?? 0),
        'discountCents' => (int)($row['discount_cents'] ?? 0),
        'shippingCents' => (int)($row['shipping_cents'] ?? 0),
        'taxCents' => (int)($row['tax_cents'] ?? 0),
        'totalCents' => (int)($row['total_cents'] ?? 0),
        'couponCode' => str_val($row['coupon_code'] ?? ''),
        'items' => $items,
    ];
}

function list_orders(?string $status = null): array
{
    $sql = 'SELECT * FROM orders';
    $params = [];
    if ($status !== null && $status !== '' && $status !== 'all') {
        $sql .= ' WHERE status = ?';
        $params[] = $status;
    }
    $sql .= ' ORDER BY id DESC';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    $items = db()->query('SELECT * FROM order_items ORDER BY id')->fetchAll();
    $out = [];
    foreach ($rows as $row) {
        $out[] = order_from_row($row, $items);
    }
    return $out;
}

function find_order_row(string $idOrReference): ?array
{
    if (preg_match('/^\d+$/', $idOrReference)) {
        $stmt = db()->prepare('SELECT * FROM orders WHERE id = ? LIMIT 1');
        $stmt->execute([(int)$idOrReference]);
    } else {
        $stmt = db()->prepare('SELECT * FROM orders WHERE reference = ? LIMIT 1');
        $stmt->execute([$idOrReference]);
    }
    $row = $stmt->fetch();
    return $row ?: null;
}

function get_order(string $idOrReference): ?array
{
    $row = find_order_row($idOrReference);
    if (!$row) {
        return null;
    }
    $stmt = db()->prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id');
    $stmt->execute([(int)$row['id']]);
    $items = $stmt->fetchAll();
    return order_from_row($row, $items);
}

function update_order(string $idOrReference, array $patch): ?array
{
    $row = find_order_row($idOrReference);
    if (!$row) {
        return null;
    }
    $sets = [];
    $values = [];
    $stringCols = [
        'notes' => 'notes',
        'paymentMethod' => 'payment_method',
        'paymentStatus' => 'payment_status',
        'paymentOrderId' => 'payment_order_id',
        'paymentCaptureId' => 'payment_capture_id',
        'customerName' => 'customer_name',
        'customerEmail' => 'customer_email',
        'customerPhone' => 'customer_phone',
    ];
    if (array_key_exists('status', $patch)) {
        if (!is_order_status($patch['status'])) {
            json_error('Invalid order status.', 400);
        }
        $sets[] = 'status = ?';
        $values[] = (string)$patch['status'];
        if ($patch['status'] === 'cancelled' && (string)$row['status'] !== 'cancelled') {
            $sets[] = 'cancelled_at = NOW()';
            if (!array_key_exists('fulfillmentStatus', $patch)) {
                $sets[] = "fulfillment_status = 'cancelled'";
            }
        } elseif ($patch['status'] !== 'cancelled' && (string)$row['status'] === 'cancelled') {
            $sets[] = 'cancelled_at = NULL';
            if (!array_key_exists('fulfillmentStatus', $patch)) {
                $sets[] = "fulfillment_status = 'unfulfilled'";
            }
        }
    }
    if (array_key_exists('fulfillmentStatus', $patch)) {
        $fs = str_val($patch['fulfillmentStatus']);
        if (!in_array($fs, ['unfulfilled', 'processing', 'shipped', 'delivered', 'returned', 'cancelled'], true)) {
            json_error('Invalid fulfillment status.', 400);
        }
        $sets[] = 'fulfillment_status = ?';
        $values[] = $fs;
    }
    if (array_key_exists('rxStatus', $patch)) {
        $rs = str_val($patch['rxStatus']);
        if (!in_array($rs, ['not_required', 'pending', 'approved', 'rejected', 'needs_clarification', 'expired', 'revoked'], true)) {
            json_error('Invalid prescription status.', 400);
        }
        $sets[] = 'rx_status = ?';
        $values[] = $rs;
    }
    if (array_key_exists('couponCode', $patch)) {
        $sets[] = 'coupon_code = ?';
        $values[] = strtoupper(trim(str_val($patch['couponCode'])));
    }
    if (array_key_exists('notes', $patch)) {
        $sets[] = 'notes = ?';
        $values[] = str_val($patch['notes']);
    }
    foreach ($stringCols as $key => $column) {
        if (array_key_exists($key, $patch)) {
            $sets[] = "$column = ?";
            $values[] = str_val($patch[$key]);
        }
    }
    foreach (['shippingAddress' => 'shipping_address', 'delivery' => 'delivery', 'rx' => 'rx'] as $key => $column) {
        if (array_key_exists($key, $patch)) {
            $sets[] = "$column = ?";
            $values[] = json_encode($patch[$key] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
    }
    foreach (['subtotalCents' => 'subtotal_cents', 'shippingCents' => 'shipping_cents', 'taxCents' => 'tax_cents', 'totalCents' => 'total_cents'] as $key => $column) {
        if (array_key_exists($key, $patch)) {
            $sets[] = "$column = ?";
            $values[] = (int)num_val($patch[$key], 0);
        }
    }
    if ($sets) {
        $sets[] = 'updated_at = CURRENT_TIMESTAMP(3)';
        $values[] = (int)$row['id'];
        $stmt = db()->prepare('UPDATE orders SET ' . implode(', ', $sets) . ' WHERE id = ?');
        $stmt->execute($values);
    }
    return get_order((string)(int)$row['id']);
}

function delete_order(string $idOrReference): bool
{
    $row = find_order_row($idOrReference);
    if (!$row) {
        return false;
    }
    $stmt = db()->prepare('DELETE FROM orders WHERE id = ?');
    $stmt->execute([(int)$row['id']]);
    return $stmt->rowCount() > 0;
}

/* --------------------------------- products ------------------------------- */

function product_from_row(array $row, array $optionRows): array
{
    $slug = str_val($row['slug'] ?? '');
    $options = [];
    foreach ($optionRows as $o) {
        if (str_val($o['product_slug'] ?? '') === $slug) {
            $options[] = [
                'id' => str_val($o['variant_code'] ?? ''),
                'label' => str_val($o['label'] ?? ''),
                'price' => (float)($o['price'] ?? 0),
                'sku' => str_val($o['sku'] ?? ''),
                'stockStatus' => str_val($o['stock_status'] ?? 'in_stock'),
                'isActive' => ((int)($o['is_active'] ?? 1) === 1),
            ];
        }
    }
    $bestFor = parse_json_array($row['best_for'] ?? null);
    $included = parse_json_array($row['included'] ?? null);
    return [
        'slug' => $slug,
        'name' => str_val($row['name'] ?? ''),
        'brand' => str_val($row['brand'] ?? ''),
        'type' => str_val($row['type'] ?? 'Portable') === 'Home' ? 'Home' : 'Portable',
        'price' => (float)($row['price'] ?? 0),
        'listPrice' => $row['list_price'] !== null ? (float)$row['list_price'] : null,
        'salePrice' => $row['sale_price'] !== null ? (float)$row['sale_price'] : null,
        'saleStartsAt' => $row['price_effective_from'] ? str_val($row['price_effective_from']) : null,
        'saleEndsAt' => $row['price_effective_to'] ? str_val($row['price_effective_to']) : null,
        'image' => str_val($row['image'] ?? ''),
        'gallery' => parse_json_array($row['gallery'] ?? null),
        'tagline' => str_val($row['tagline'] ?? ''),
        'short' => str_val($row['short'] ?? ''),
        'description' => str_val($row['description'] ?? ''),
        'weight' => (float)($row['weight'] ?? 0),
        'settings' => str_val($row['settings'] ?? ''),
        'maxSetting' => (int)($row['max_setting'] ?? 0),
        'battery' => str_val($row['battery'] ?? ''),
        'batteryHours' => (float)($row['battery_hours'] ?? 0),
        'warranty' => str_val($row['warranty'] ?? ''),
        'noise' => str_val($row['noise'] ?? ''),
        'faa' => ((int)($row['faa'] ?? 0) === 1),
        'sku' => str_val($row['sku'] ?? ''),
        'gtin' => str_val($row['gtin'] ?? ''),
        'mpn' => str_val($row['mpn'] ?? ''),
        'delivery' => str_val($row['delivery'] ?? ''),
        'dimensions' => str_val($row['dimensions'] ?? ''),
        'bestFor' => array_map('strval', $bestFor),
        'included' => array_map('strval', $included),
        'batteryOptions' => $options,
        'status' => str_val($row['status'] ?? 'published', 'published'),
        'position' => (int)($row['position'] ?? 0),
        'requiresRx' => ((int)($row['requires_rx'] ?? 1) === 1),
        'inventoryBehavior' => str_val($row['inventory_behavior'] ?? 'supplier_on_demand', 'supplier_on_demand'),
        'stockStatus' => str_val($row['stock_status'] ?? 'available', 'available'),
        'purchaseLimit' => $row['purchase_limit'] !== null ? (int)$row['purchase_limit'] : null,
        'supplierRef' => str_val($row['supplier_ref'] ?? ''),
        'supplierCost' => $row['supplier_cost'] !== null ? (float)$row['supplier_cost'] : null,
        'seoTitle' => str_val($row['seo_title'] ?? ''),
        'seoDescription' => str_val($row['seo_description'] ?? ''),
        'canonicalPolicy' => str_val($row['canonical_policy'] ?? 'self', 'self'),
        'indexStatus' => str_val($row['index_status'] ?? 'index', 'index'),
        'createdAt' => str_val($row['created_at'] ?? ''),
        'updatedAt' => str_val($row['updated_at'] ?? ''),
    ];
}

function list_products(): array
{
    $rows = db()->query('SELECT * FROM products ORDER BY position, slug')->fetchAll();
    $options = db()->query('SELECT * FROM product_variants ORDER BY product_slug, position, variant_code')->fetchAll();
    $out = [];
    foreach ($rows as $row) {
        $out[] = product_from_row($row, $options);
    }
    return $out;
}

function get_product(string $slug): ?array
{
    $stmt = db()->prepare('SELECT * FROM products WHERE slug = ? LIMIT 1');
    $stmt->execute([$slug]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $optStmt = db()->prepare('SELECT * FROM product_variants WHERE product_slug = ? ORDER BY position, variant_code');
    $optStmt->execute([$slug]);
    return product_from_row($row, $optStmt->fetchAll());
}

function save_product(array $input): array
{
    $slug = trim(str_val($input['slug'] ?? ''));
    if ($slug === '') {
        json_error('Product slug is required.', 400);
    }
    $slug = preg_replace('/[^a-z0-9-]/', '-', strtolower($slug)) ?: '';
    if ($slug === '') {
        json_error('Product slug must contain letters or digits.', 400);
    }
    $existing = get_product($slug);
    $merged = [
        'slug' => $slug,
        'name' => field_str($input, 'name', $existing['name'] ?? $slug),
        'brand' => field_str($input, 'brand', $existing['brand'] ?? 'oxygo'),
        'type' => (($input['type'] ?? null) === 'Home' || ($input['type'] ?? null) === 'Portable')
            ? (string)$input['type']
            : ($existing['type'] ?? 'Portable'),
        'price' => array_key_exists('price', $input) ? num_val($input['price'], 0.0) : (float)($existing['price'] ?? 0),
        'listPrice' => array_key_exists('listPrice', $input)
            ? ($input['listPrice'] === null || $input['listPrice'] === '' ? null : num_val($input['listPrice'], 0.0))
            : ($existing['listPrice'] ?? null),
        'salePrice' => array_key_exists('salePrice', $input)
            ? ($input['salePrice'] === null || $input['salePrice'] === '' ? null : num_val($input['salePrice'], 0.0))
            : ($existing['salePrice'] ?? null),
        'saleStartsAt' => array_key_exists('saleStartsAt', $input) && str_val($input['saleStartsAt']) !== ''
            ? str_val($input['saleStartsAt']) : ($existing['saleStartsAt'] ?? null),
        'saleEndsAt' => array_key_exists('saleEndsAt', $input) && str_val($input['saleEndsAt']) !== ''
            ? str_val($input['saleEndsAt']) : ($existing['saleEndsAt'] ?? null),
        'image' => field_str($input, 'image', $existing['image'] ?? ''),
        'gallery' => array_key_exists('gallery', $input) && is_array($input['gallery'])
            ? array_map('strval', $input['gallery'])
            : ($existing['gallery'] ?? []),
        'tagline' => field_str($input, 'tagline', $existing['tagline'] ?? ''),
        'short' => field_str($input, 'short', $existing['short'] ?? ''),
        'description' => field_str($input, 'description', $existing['description'] ?? ''),
        'weight' => array_key_exists('weight', $input) ? num_val($input['weight'], 0.0) : (float)($existing['weight'] ?? 0),
        'settings' => field_str($input, 'settings', $existing['settings'] ?? ''),
        'maxSetting' => array_key_exists('maxSetting', $input) ? int_val($input['maxSetting'], 0) : (int)($existing['maxSetting'] ?? 0),
        'battery' => field_str($input, 'battery', $existing['battery'] ?? ''),
        'batteryHours' => array_key_exists('batteryHours', $input) ? num_val($input['batteryHours'], 0.0) : (float)($existing['batteryHours'] ?? 0),
        'warranty' => field_str($input, 'warranty', $existing['warranty'] ?? ''),
        'noise' => field_str($input, 'noise', $existing['noise'] ?? ''),
        'faa' => array_key_exists('faa', $input) ? (bool)$input['faa'] : (bool)($existing['faa'] ?? false),
        'sku' => field_str($input, 'sku', $existing['sku'] ?? ''),
        'gtin' => field_str($input, 'gtin', $existing['gtin'] ?? ''),
        'mpn' => field_str($input, 'mpn', $existing['mpn'] ?? ''),
        'delivery' => field_str($input, 'delivery', $existing['delivery'] ?? ''),
        'dimensions' => field_str($input, 'dimensions', $existing['dimensions'] ?? ''),
        'bestFor' => array_key_exists('bestFor', $input) && is_array($input['bestFor'])
            ? array_map('strval', $input['bestFor'])
            : ($existing['bestFor'] ?? []),
        'included' => array_key_exists('included', $input) && is_array($input['included'])
            ? array_map('strval', $input['included'])
            : ($existing['included'] ?? []),
        'status' => in_array(str_val($input['status'] ?? ''), ['draft', 'published', 'archived'], true)
            ? str_val($input['status'])
            : ($existing['status'] ?? 'published'),
        'requiresRx' => array_key_exists('requiresRx', $input) ? (bool)$input['requiresRx'] : (bool)($existing['requiresRx'] ?? true),
        'inventoryBehavior' => in_array(str_val($input['inventoryBehavior'] ?? ''), ['supplier_on_demand', 'in_stock', 'backorder', 'preorder', 'discontinued'], true)
            ? str_val($input['inventoryBehavior'])
            : ($existing['inventoryBehavior'] ?? 'supplier_on_demand'),
        'stockStatus' => in_array(str_val($input['stockStatus'] ?? ''), ['available', 'lead_time', 'backorder', 'unavailable'], true)
            ? str_val($input['stockStatus'])
            : ($existing['stockStatus'] ?? 'available'),
        'purchaseLimit' => array_key_exists('purchaseLimit', $input)
            ? ($input['purchaseLimit'] === null || $input['purchaseLimit'] === '' ? null : max(1, int_val($input['purchaseLimit'], 1)))
            : ($existing['purchaseLimit'] ?? null),
        'supplierRef' => field_str($input, 'supplierRef', $existing['supplierRef'] ?? ''),
        'supplierCost' => array_key_exists('supplierCost', $input)
            ? ($input['supplierCost'] === null || $input['supplierCost'] === '' ? null : num_val($input['supplierCost'], 0.0))
            : ($existing['supplierCost'] ?? null),
        'seoTitle' => field_str($input, 'seoTitle', $existing['seoTitle'] ?? ''),
        'seoDescription' => field_str($input, 'seoDescription', $existing['seoDescription'] ?? ''),
        'canonicalPolicy' => in_array(str_val($input['canonicalPolicy'] ?? ''), ['self', 'parent', 'none'], true)
            ? str_val($input['canonicalPolicy'])
            : ($existing['canonicalPolicy'] ?? 'self'),
        'indexStatus' => in_array(str_val($input['indexStatus'] ?? ''), ['index', 'noindex'], true)
            ? str_val($input['indexStatus'])
            : ($existing['indexStatus'] ?? 'index'),
        'batteryOptions' => [],
    ];
    if (array_key_exists('batteryOptions', $input) && is_array($input['batteryOptions'])) {
        foreach ($input['batteryOptions'] as $option) {
            if (!is_array($option)) {
                continue;
            }
            $merged['batteryOptions'][] = [
                'id' => str_val($option['id'] ?? ''),
                'label' => str_val($option['label'] ?? ''),
                'price' => num_val($option['price'] ?? 0, 0.0),
                'sku' => str_val($option['sku'] ?? ''),
                'stockStatus' => str_val($option['stockStatus'] ?? 'in_stock', 'in_stock'),
                'isActive' => array_key_exists('isActive', $option) ? (bool)$option['isActive'] : true,
            ];
        }
    } elseif ($existing) {
        $merged['batteryOptions'] = $existing['batteryOptions'];
    }

    $pdo = db();
    try {
        // Brand FK: auto-register minimal brand row.
        $brandStmt = $pdo->prepare(
            "INSERT IGNORE INTO brands (slug, name, about, position, is_published) VALUES (?, ?, '', 0, 1)"
        );
        $brandStmt->execute([substr($merged['brand'], 0, 80), substr($merged['brand'], 0, 120)]);

        if ($existing) {
            $posStmt = $pdo->prepare('SELECT position FROM products WHERE slug = ? LIMIT 1');
            $posStmt->execute([$slug]);
            $position = (int)($posStmt->fetchColumn() ?? 0);
        } else {
            $next = $pdo->query('SELECT COALESCE(MAX(position), -1) + 1 FROM products')->fetchColumn();
            $position = (int)($next ?? 0);
        }

        $pdo->beginTransaction();
        $upsert = $pdo->prepare(
            "INSERT INTO products (
               slug, name, brand, type, price, list_price, sale_price, price_effective_from, price_effective_to,
               image, gallery, tagline, short, description, weight,
               settings, max_setting, battery, battery_hours, warranty, noise, faa, sku, gtin, mpn,
               delivery, dimensions, best_for, included, position, status,
               requires_rx, inventory_behavior, stock_status, purchase_limit,
               supplier_ref, supplier_cost, seo_title, seo_description, canonical_policy, index_status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name), brand = VALUES(brand), type = VALUES(type),
               price = VALUES(price), list_price = VALUES(list_price), sale_price = VALUES(sale_price),
               price_effective_from = VALUES(price_effective_from), price_effective_to = VALUES(price_effective_to),
               image = VALUES(image), gallery = VALUES(gallery),
               tagline = VALUES(tagline), short = VALUES(short), description = VALUES(description), weight = VALUES(weight),
               settings = VALUES(settings), max_setting = VALUES(max_setting),
               battery = VALUES(battery), battery_hours = VALUES(battery_hours),
               warranty = VALUES(warranty), noise = VALUES(noise), faa = VALUES(faa),
               sku = VALUES(sku), gtin = VALUES(gtin), mpn = VALUES(mpn),
               delivery = VALUES(delivery), dimensions = VALUES(dimensions),
               best_for = VALUES(best_for), included = VALUES(included), position = VALUES(position),
               status = VALUES(status), requires_rx = VALUES(requires_rx),
               inventory_behavior = VALUES(inventory_behavior), stock_status = VALUES(stock_status),
               purchase_limit = VALUES(purchase_limit), supplier_ref = VALUES(supplier_ref),
               supplier_cost = VALUES(supplier_cost), seo_title = VALUES(seo_title),
               seo_description = VALUES(seo_description), canonical_policy = VALUES(canonical_policy),
               index_status = VALUES(index_status)"
        );
        $upsert->execute([
            $merged['slug'], $merged['name'], $merged['brand'], $merged['type'], $merged['price'],
            $merged['listPrice'], $merged['salePrice'], $merged['saleStartsAt'], $merged['saleEndsAt'],
            $merged['image'], json_encode($merged['gallery'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $merged['tagline'], $merged['short'], $merged['description'], $merged['weight'],
            $merged['settings'], $merged['maxSetting'], $merged['battery'], $merged['batteryHours'],
            $merged['warranty'], $merged['noise'], $merged['faa'] ? 1 : 0, $merged['sku'],
            $merged['gtin'], $merged['mpn'], $merged['delivery'], $merged['dimensions'],
            json_encode($merged['bestFor'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($merged['included'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $position, $merged['status'], $merged['requiresRx'] ? 1 : 0, $merged['inventoryBehavior'],
            $merged['stockStatus'], $merged['purchaseLimit'], $merged['supplierRef'], $merged['supplierCost'],
            $merged['seoTitle'], $merged['seoDescription'], $merged['canonicalPolicy'], $merged['indexStatus'],
        ]);
        $pdo->prepare('DELETE FROM product_variants WHERE product_slug = ?')->execute([$slug]);
        $variantStmt = $pdo->prepare(
            "INSERT INTO product_variants
               (product_slug, variant_code, label, price, sku, stock_status, is_active, position)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        foreach ($merged['batteryOptions'] as $index => $option) {
            $variantStmt->execute([
                $slug, $option['id'], $option['label'], $option['price'], $option['sku'] !== '' ? $option['sku'] : null,
                in_array($option['stockStatus'], ['in_stock', 'out_of_stock', 'backorder'], true) ? $option['stockStatus'] : 'in_stock',
                $option['isActive'] ? 1 : 0, $index,
            ]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if (is_duplicate_error($e)) {
            json_error('A product with that SKU already exists.', 400);
        }
        json_error('Could not save product.', 500);
    }
    return $merged;
}

function delete_product(string $slug): bool
{
    $stmt = db()->prepare('DELETE FROM products WHERE slug = ?');
    $stmt->execute([$slug]);
    return $stmt->rowCount() > 0;
}

/* -------------------------------- accessories ----------------------------- */

function list_accessories(): array
{
    $sql = "SELECT a.id, a.name, a.price, a.image, a.note, a.position,
                   GROUP_CONCAT(c.product_slug ORDER BY c.product_slug SEPARATOR ',') AS fits
            FROM accessories a
            LEFT JOIN accessory_compatibility c ON c.accessory_id = a.id
            GROUP BY a.id, a.name, a.price, a.image, a.note, a.position
            ORDER BY a.position, a.id";
    $rows = db()->query($sql)->fetchAll();
    $out = [];
    foreach ($rows as $row) {
        $fits = [];
        if (!empty($row['fits'])) {
            $fits = array_values(array_filter(explode(',', (string)$row['fits']), fn($s) => $s !== ''));
        }
        $out[] = [
            'id' => str_val($row['id'] ?? ''),
            'name' => str_val($row['name'] ?? ''),
            'price' => (float)($row['price'] ?? 0),
            'image' => str_val($row['image'] ?? ''),
            'note' => str_val($row['note'] ?? ''),
            'fits' => $fits,
        ];
    }
    return $out;
}

function save_accessory(array $input): array
{
    $id = trim(str_val($input['id'] ?? ''));
    if ($id === '') {
        json_error('Accessory id is required.', 400);
    }
    $existing = null;
    foreach (list_accessories() as $a) {
        if ($a['id'] === $id) {
            $existing = $a;
            break;
        }
    }
    $merged = [
        'id' => $id,
        'name' => field_str($input, 'name', $existing['name'] ?? $id),
        'price' => array_key_exists('price', $input) ? num_val($input['price'], 0.0) : (float)($existing['price'] ?? 0),
        'image' => field_str($input, 'image', $existing['image'] ?? ''),
        'note' => field_str($input, 'note', $existing['note'] ?? ''),
        'fits' => array_key_exists('fits', $input) && is_array($input['fits'])
            ? array_map('strval', $input['fits'])
            : ($existing['fits'] ?? []),
    ];

    $pdo = db();
    if ($existing) {
        $posStmt = $pdo->prepare('SELECT position FROM accessories WHERE id = ? LIMIT 1');
        $posStmt->execute([$id]);
        $position = (int)($posStmt->fetchColumn() ?? 0);
    } else {
        $next = $pdo->query('SELECT COALESCE(MAX(position), -1) + 1 FROM accessories')->fetchColumn();
        $position = (int)($next ?? 0);
    }

    try {
        $pdo->beginTransaction();
        $upsert = $pdo->prepare(
            "INSERT INTO accessories (id, name, price, image, note, position, is_published)
             VALUES (?, ?, ?, ?, ?, ?, 1)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name), price = VALUES(price), image = VALUES(image),
               note = VALUES(note), position = VALUES(position)"
        );
        $upsert->execute([$merged['id'], $merged['name'], $merged['price'], $merged['image'], $merged['note'], $position]);
        $pdo->prepare('DELETE FROM accessory_compatibility WHERE accessory_id = ?')->execute([$id]);
        $compat = $pdo->prepare('INSERT IGNORE INTO accessory_compatibility (accessory_id, product_slug) VALUES (?, ?)');
        foreach ($merged['fits'] as $slug) {
            $compat->execute([$id, $slug]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_error('Could not save accessory.', 500);
    }
    return $merged;
}

function delete_accessory(string $id): bool
{
    $stmt = db()->prepare('DELETE FROM accessories WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

/* ---------------------------------- users --------------------------------- */

function user_from_row(array $row): array
{
    return [
        'id' => (int)($row['id'] ?? 0),
        'name' => str_val($row['name'] ?? ''),
        'email' => str_val($row['email'] ?? ''),
        'phone' => str_val($row['phone'] ?? ''),
        'role' => str_val($row['role'] ?? 'customer'),
        'status' => str_val($row['status'] ?? 'active'),
        'createdAt' => str_val($row['created_at'] ?? ''),
    ];
}

function list_users(): array
{
    // Staff accounts live in `admins`; `users` is the customer table only.
    $rows = db()->query("SELECT * FROM users WHERE role = 'customer' ORDER BY id DESC")->fetchAll();
    return array_map('user_from_row', $rows);
}

function create_user(array $input): array
{
    $name = trim(str_val($input['name'] ?? ''));
    $email = strtolower(trim(str_val($input['email'] ?? '')));
    if ($name === '') {
        json_error('Name is required.', 400);
    }
    if ($email === '' || !preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $email)) {
        json_error('A valid email is required.', 400);
    }
    $phone = str_val($input['phone'] ?? '');
    $status = str_val($input['status'] ?? 'active') ?: 'active';
    $password = str_val($input['password'] ?? '');
    $hash = $password !== '' ? customer_password_hash($password) : null;
    try {
        $stmt = db()->prepare(
            "INSERT INTO users (name, email, phone, role, status, password_hash, email_verified_at) VALUES (?, ?, ?, 'customer', ?, ?, NOW())"
        );
        $stmt->execute([$name, $email, $phone, $status, $hash]);
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('A user with that email already exists.', 400);
        }
        json_error('Could not create user.', 500);
    }
    $id = (int)db()->lastInsertId();
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return user_from_row($row ?: []);
}

function update_user(int $id, array $input): ?array
{
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $existing = user_from_row($row);
    $email = array_key_exists('email', $input)
        ? strtolower(trim(str_val($input['email'])))
        : $existing['email'];
    $status = str_val($input['status'] ?? null, $existing['status']);
    $password = str_val($input['password'] ?? '');
    try {
        $sets = 'name = ?, email = ?, phone = ?, status = ?, updated_at = CURRENT_TIMESTAMP(3)';
        $params = [
            str_val($input['name'] ?? null, $existing['name']),
            $email,
            str_val($input['phone'] ?? null, $existing['phone']),
            $status,
        ];
        if ($password !== '') {
            if (strlen($password) < 6) {
                json_error('Password must be at least 6 characters.', 400);
            }
            $sets .= ', password_hash = ?';
            $params[] = customer_password_hash($password);
        }
        $params[] = $id;
        db()->prepare('UPDATE users SET ' . $sets . ' WHERE id = ?')->execute($params);
        if ($status !== 'active') {
            db()->prepare('DELETE FROM customer_sessions WHERE user_id = ?')->execute([$id]);
        }
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('A user with that email already exists.', 400);
        }
        json_error('Could not save user.', 500);
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $updated = $stmt->fetch();
    return $updated ? user_from_row($updated) : null;
}

function delete_user(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM users WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

/* ------------------------------ team (admins) ---------------------------- */

const ADMIN_ROLES = ['owner', 'admin', 'catalog', 'support', 'finance', 'rx_reviewer', 'fulfillment', 'analytics'];

function hash_admin_password(string $password): array
{
    // New credentials use bcrypt (salted SHA-256 is only kept for legacy rows).
    return ['hash' => password_hash_modern($password), 'salt' => ''];
}

function require_owner(string $username): void
{
    $stmt = db()->prepare('SELECT role FROM admins WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    $role = (string)($stmt->fetchColumn() ?: '');
    if ($role !== 'owner') {
        json_error('Only the owner can manage admin accounts.', 403);
    }
}

function list_admins(): array
{
    $rows = db()->query(
        'SELECT username, role, is_active, created_at, updated_at, last_login_at, failed_login_count, locked_until '
        . 'FROM admins ORDER BY FIELD(role, \'owner\'), username'
    )->fetchAll();
    $out = [];
    foreach ($rows as $row) {
        $out[] = [
            'username' => str_val($row['username'] ?? ''),
            'role' => str_val($row['role'] ?? 'admin'),
            'isActive' => ((int)($row['is_active'] ?? 0) === 1),
            'createdAt' => str_val($row['created_at'] ?? ''),
            'updatedAt' => str_val($row['updated_at'] ?? ''),
            'lastLoginAt' => $row['last_login_at'] ? str_val($row['last_login_at']) : null,
            'failedLoginCount' => (int)($row['failed_login_count'] ?? 0),
            'lockedUntil' => $row['locked_until'] ? str_val($row['locked_until']) : null,
        ];
    }
    return $out;
}

function get_admin_row(string $username): ?array
{
    $stmt = db()->prepare('SELECT * FROM admins WHERE username = ? LIMIT 1');
    $stmt->execute([$username]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function save_admin(array $input, string $actor): array
{
    $username = trim(str_val($input['username'] ?? ''));
    if (!preg_match('/^[a-zA-Z0-9._-]{3,60}$/', $username)) {
        json_error('Username must be 3–60 characters (letters, numbers, . _ -).', 400);
    }
    $existing = get_admin_row($username);
    $role = field_str($input, 'role', $existing['role'] ?? 'support');
    if (!in_array($role, ADMIN_ROLES, true)) {
        json_error('Invalid role.', 400);
    }
    $password = str_val($input['password'] ?? '');
    $isActive = array_key_exists('isActive', $input)
        ? ($input['isActive'] ? 1 : 0)
        : (int)($existing['is_active'] ?? 1);

    if (!$existing) {
        if (strlen($password) < 6) {
            json_error('Password must be at least 6 characters.', 400);
        }
        $hashed = hash_admin_password($password);
        $stmt = db()->prepare(
            'INSERT INTO admins (username, password_hash, salt, role, is_active) VALUES (?, ?, ?, ?, ?)'
        );
        try {
            $stmt->execute([$username, $hashed['hash'], $hashed['salt'], $role, $isActive]);
        } catch (Throwable $e) {
            if (is_duplicate_error($e)) {
                json_error('An admin with that username already exists.', 400);
            }
            json_error('Could not create admin.', 500);
        }
    } else {
        $sets = ['role = ?', 'is_active = ?'];
        $params = [$role, $isActive];
        if ($password !== '') {
            if (strlen($password) < 6) {
                json_error('Password must be at least 6 characters.', 400);
            }
            $hashed = hash_admin_password($password);
            $sets[] = 'password_hash = ?';
            $sets[] = 'salt = ?';
            $sets[] = 'failed_login_count = 0';
            $sets[] = 'locked_until = NULL';
            $params[] = $hashed['hash'];
            $params[] = $hashed['salt'];
        }
        $params[] = $username;
        db()->prepare('UPDATE admins SET ' . implode(', ', $sets) . ' WHERE username = ?')->execute($params);
        if ($isActive !== 1) {
            // Disabled accounts lose their sessions immediately.
            db()->prepare('DELETE FROM admin_sessions WHERE username = ?')->execute([$username]);
        }
    }
    return ['admin' => list_admins(), 'username' => $username];
}

function change_own_password(string $username, string $current, string $next): void
{
    if (strlen($next) < 6) {
        json_error('New password must be at least 6 characters.', 400);
    }
    if (!verify_admin($username, $current)) {
        json_error('Current password is incorrect.', 400);
    }
    $hashed = hash_admin_password($next);
    db()->prepare('UPDATE admins SET password_hash = ?, salt = ? WHERE username = ?')
        ->execute([$hashed['hash'], $hashed['salt'], $username]);
    // Keep the current session (it was just rotated); drop the account's other sessions.
    $currentJti = '';
    $claims = jwt_verify(token_from_request());
    if (is_array($claims) && isset($claims['jti'])) {
        $currentJti = (string)$claims['jti'];
    }
    if ($currentJti !== '') {
        db()->prepare('DELETE FROM admin_sessions WHERE username = ? AND token <> ?')->execute([$username, $currentJti]);
    }
}

/* -------------------------------- content -------------------------------- */

function list_posts(): array
{
    $rows = db()->query('SELECT * FROM posts ORDER BY COALESCE(published_at, updated_at) DESC, id DESC')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'slug' => str_val($r['slug'] ?? ''),
            'title' => str_val($r['title'] ?? ''),
            'category' => str_val($r['category'] ?? ''),
            'excerpt' => str_val($r['excerpt'] ?? ''),
            'body' => str_val($r['body'] ?? ''),
            'image' => str_val($r['image'] ?? ''),
            'readMinutes' => (int)($r['read_minutes'] ?? 5),
            'status' => str_val($r['status'] ?? 'draft'),
            'publishedAt' => $r['published_at'] ? str_val($r['published_at']) : null,
            'seoTitle' => str_val($r['seo_title'] ?? ''),
            'seoDescription' => str_val($r['seo_description'] ?? ''),
            'updatedAt' => str_val($r['updated_at'] ?? ''),
        ];
    }
    return $out;
}

function save_post(array $input): array
{
    $id = int_val($input['id'] ?? 0, 0);
    $existing = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM posts WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch() ?: null;
        if (!$existing) {
            json_error('Post not found.', 404);
        }
    }
    $slug = trim(field_str($input, 'slug', $existing['slug'] ?? ''));
    $title = trim(field_str($input, 'title', $existing['title'] ?? ''));
    if ($slug === '' || $title === '') {
        json_error('Slug and title are required.', 400);
    }
    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug)) {
        json_error('Slug must be lowercase words separated by hyphens.', 400);
    }
    $status = field_str($input, 'status', $existing['status'] ?? 'draft');
    if (!in_array($status, ['draft', 'published', 'archived'], true)) {
        json_error('Invalid post status.', 400);
    }
    $publishedAt = $existing['published_at'] ?? null;
    if ($status === 'published' && !$publishedAt) {
        $publishedAt = date('Y-m-d H:i:s');
    }
    $data = [
        'slug' => $slug,
        'title' => $title,
        'category' => field_str($input, 'category', $existing['category'] ?? ''),
        'excerpt' => field_str($input, 'excerpt', $existing['excerpt'] ?? ''),
        'body' => field_str($input, 'body', $existing['body'] ?? ''),
        'image' => field_str($input, 'image', $existing['image'] ?? ''),
        'read_minutes' => array_key_exists('readMinutes', $input) ? max(1, int_val($input['readMinutes'], 5)) : (int)($existing['read_minutes'] ?? 5),
        'status' => $status,
        'published_at' => $publishedAt,
        'seo_title' => field_str($input, 'seoTitle', $existing['seo_title'] ?? ''),
        'seo_description' => field_str($input, 'seoDescription', $existing['seo_description'] ?? ''),
    ];
    try {
        if ($existing) {
            db()->prepare(
                'UPDATE posts SET slug = ?, title = ?, category = ?, excerpt = ?, body = ?, image = ?, '
                . 'read_minutes = ?, status = ?, published_at = ?, seo_title = ?, seo_description = ? WHERE id = ?'
            )->execute([
                $data['slug'], $data['title'], $data['category'], $data['excerpt'], $data['body'],
                $data['image'], $data['read_minutes'], $data['status'], $data['published_at'],
                $data['seo_title'], $data['seo_description'], $id,
            ]);
        } else {
            db()->prepare(
                'INSERT INTO posts (slug, title, category, excerpt, body, image, read_minutes, status, published_at, seo_title, seo_description) '
                . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $data['slug'], $data['title'], $data['category'], $data['excerpt'], $data['body'],
                $data['image'], $data['read_minutes'], $data['status'], $data['published_at'],
                $data['seo_title'], $data['seo_description'],
            ]);
            $id = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('A post with that slug already exists.', 400);
        }
        json_error('Could not save post.', 500);
    }
    foreach (list_posts() as $p) {
        if ($p['id'] === $id) {
            return $p;
        }
    }
    json_error('Could not load saved post.', 500);
    return [];
}

function delete_post(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM posts WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

function list_faqs(): array
{
    $rows = db()->query('SELECT * FROM faqs ORDER BY position, id')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'productSlug' => $r['product_slug'] ? str_val($r['product_slug']) : null,
            'question' => str_val($r['question'] ?? ''),
            'answer' => str_val($r['answer'] ?? ''),
            'position' => (int)($r['position'] ?? 0),
            'isPublished' => ((int)($r['is_published'] ?? 1) === 1),
        ];
    }
    return $out;
}

function save_faq(array $input): array
{
    $id = int_val($input['id'] ?? 0, 0);
    $existing = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM faqs WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch() ?: null;
        if (!$existing) {
            json_error('FAQ not found.', 404);
        }
    }
    $question = trim(field_str($input, 'question', $existing['question'] ?? ''));
    $answer = trim(field_str($input, 'answer', $existing['answer'] ?? ''));
    if ($question === '' || $answer === '') {
        json_error('Question and answer are required.', 400);
    }
    $productSlug = array_key_exists('productSlug', $input)
        ? (str_val($input['productSlug']) !== '' ? str_val($input['productSlug']) : null)
        : ($existing['product_slug'] ?? null);
    if ($productSlug === '' || $productSlug === null) {
        $productSlug = null;
    }
    $position = array_key_exists('position', $input) ? int_val($input['position'], 0) : (int)($existing['position'] ?? 0);
    $published = array_key_exists('isPublished', $input) ? ($input['isPublished'] ? 1 : 0) : (int)($existing['is_published'] ?? 1);
    try {
        if ($existing) {
            db()->prepare('UPDATE faqs SET product_slug = ?, question = ?, answer = ?, position = ?, is_published = ? WHERE id = ?')
                ->execute([$productSlug, $question, $answer, $position, $published, $id]);
        } else {
            $next = db()->query('SELECT COALESCE(MAX(position), -1) + 1 FROM faqs')->fetchColumn();
            $position = $position ?: (int)$next;
            db()->prepare('INSERT INTO faqs (product_slug, question, answer, position, is_published) VALUES (?, ?, ?, ?, ?)')
                ->execute([$productSlug, $question, $answer, $position, $published]);
            $id = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        json_error('Could not save FAQ.', 500);
    }
    foreach (list_faqs() as $f) {
        if ($f['id'] === $id) {
            return $f;
        }
    }
    return ['id' => $id, 'question' => $question, 'answer' => $answer];
}

function delete_faq(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM faqs WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

function list_reviews_admin(): array
{
    $rows = db()->query('SELECT * FROM reviews ORDER BY created_at DESC, id DESC')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'productSlug' => $r['product_slug'] ? str_val($r['product_slug']) : null,
            'authorName' => str_val($r['author_name'] ?? ''),
            'city' => str_val($r['city'] ?? ''),
            'rating' => (int)($r['rating'] ?? 5),
            'title' => str_val($r['title'] ?? ''),
            'body' => str_val($r['body'] ?? ''),
            'status' => str_val($r['status'] ?? 'pending'),
            'isVerified' => ((int)($r['is_verified'] ?? 0) === 1),
            'createdAt' => str_val($r['created_at'] ?? ''),
        ];
    }
    return $out;
}

function save_review(array $input): array
{
    $id = int_val($input['id'] ?? 0, 0);
    $existing = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch() ?: null;
        if (!$existing) {
            json_error('Review not found.', 404);
        }
    }
    $author = trim(field_str($input, 'authorName', $existing['author_name'] ?? ''));
    $body = trim(field_str($input, 'body', $existing['body'] ?? ''));
    if ($author === '' || $body === '') {
        json_error('Author and review text are required.', 400);
    }
    $status = field_str($input, 'status', $existing['status'] ?? 'pending');
    if (!in_array($status, ['pending', 'published', 'hidden'], true)) {
        json_error('Invalid review status.', 400);
    }
    $data = [
        'product_slug' => array_key_exists('productSlug', $input)
            ? (str_val($input['productSlug']) !== '' ? str_val($input['productSlug']) : null)
            : ($existing['product_slug'] ?? null),
        'author_name' => $author,
        'city' => field_str($input, 'city', $existing['city'] ?? ''),
        'rating' => max(1, min(5, array_key_exists('rating', $input) ? int_val($input['rating'], 5) : (int)($existing['rating'] ?? 5))),
        'title' => field_str($input, 'title', $existing['title'] ?? ''),
        'body' => $body,
        'status' => $status,
        'is_verified' => array_key_exists('isVerified', $input) ? ($input['isVerified'] ? 1 : 0) : (int)($existing['is_verified'] ?? 0),
    ];
    $data['product_slug'] = $data['product_slug'] === '' ? null : $data['product_slug'];
    try {
        if ($existing) {
            db()->prepare(
                'UPDATE reviews SET product_slug = ?, author_name = ?, city = ?, rating = ?, title = ?, body = ?, status = ?, is_verified = ?, '
                . 'published_at = CASE WHEN ? = \'published\' AND published_at IS NULL THEN NOW() ELSE published_at END WHERE id = ?'
            )->execute([
                $data['product_slug'], $data['author_name'], $data['city'], $data['rating'], $data['title'],
                $data['body'], $data['status'], $data['is_verified'], $data['status'], $id,
            ]);
        } else {
            db()->prepare(
                'INSERT INTO reviews (product_slug, author_name, city, rating, title, body, status, is_verified, published_at) '
                . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, IF(? = \'published\', NOW(), NULL))'
            )->execute([
                $data['product_slug'], $data['author_name'], $data['city'], $data['rating'], $data['title'],
                $data['body'], $data['status'], $data['is_verified'], $data['status'],
            ]);
            $id = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        json_error('Could not save review.', 500);
    }
    foreach (list_reviews_admin() as $r) {
        if ($r['id'] === $id) {
            return $r;
        }
    }
    json_error('Could not load saved review.', 500);
    return [];
}

function delete_review(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM reviews WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

function list_brands_admin(): array
{
    $rows = db()->query('SELECT * FROM brands ORDER BY position, name')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'slug' => str_val($r['slug'] ?? ''),
            'name' => str_val($r['name'] ?? ''),
            'line' => str_val($r['line'] ?? ''),
            'about' => str_val($r['about'] ?? ''),
            'founded' => str_val($r['founded'] ?? ''),
            'flagship' => str_val($r['flagship'] ?? ''),
            'logo' => str_val($r['logo'] ?? ''),
            'position' => (int)($r['position'] ?? 0),
            'isPublished' => ((int)($r['is_published'] ?? 1) === 1),
        ];
    }
    return $out;
}

function delete_brand(string $slug): bool
{
    try {
        $stmt = db()->prepare('DELETE FROM brands WHERE slug = ?');
        $stmt->execute([$slug]);
        return $stmt->rowCount() > 0;
    } catch (Throwable $e) {
        json_error('Cannot delete a brand that still has products.', 409);
    }
    return false;
}

function list_coupons(): array
{
    $rows = db()->query('SELECT * FROM coupons ORDER BY created_at DESC, id DESC')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'code' => str_val($r['code'] ?? ''),
            'kind' => str_val($r['kind'] ?? 'percent'),
            'value' => (float)($r['value'] ?? 0),
            'minSubtotalCents' => (int)($r['min_subtotal_cents'] ?? 0),
            'maxDiscountCents' => $r['max_discount_cents'] === null ? null : (int)$r['max_discount_cents'],
            'startsAt' => $r['starts_at'] ? str_val($r['starts_at']) : null,
            'endsAt' => $r['ends_at'] ? str_val($r['ends_at']) : null,
            'usageLimit' => $r['usage_limit'] === null ? null : (int)$r['usage_limit'],
            'usedCount' => (int)($r['used_count'] ?? 0),
            'isActive' => ((int)($r['is_active'] ?? 1) === 1),
        ];
    }
    return $out;
}

function save_coupon(array $input): array
{
    $id = int_val($input['id'] ?? 0, 0);
    $existing = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM coupons WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $existing = $stmt->fetch() ?: null;
        if (!$existing) {
            json_error('Coupon not found.', 404);
        }
    }
    $code = strtoupper(trim(field_str($input, 'code', $existing['code'] ?? '')));
    if ($code === '') {
        json_error('Coupon code is required.', 400);
    }
    $kind = field_str($input, 'kind', $existing['kind'] ?? 'percent');
    if (!in_array($kind, ['percent', 'fixed'], true)) {
        json_error('Invalid coupon kind.', 400);
    }
    $data = [
        'code' => $code,
        'kind' => $kind,
        'value' => array_key_exists('value', $input) ? num_val($input['value'], 0.0) : (float)($existing['value'] ?? 0),
        'min_subtotal_cents' => array_key_exists('minSubtotalCents', $input) ? max(0, int_val($input['minSubtotalCents'], 0)) : (int)($existing['min_subtotal_cents'] ?? 0),
        'max_discount_cents' => array_key_exists('maxDiscountCents', $input)
            ? ($input['maxDiscountCents'] === null || $input['maxDiscountCents'] === '' ? null : max(0, int_val($input['maxDiscountCents'], 0)))
            : ($existing['max_discount_cents'] ?? null),
        'starts_at' => array_key_exists('startsAt', $input) && str_val($input['startsAt']) !== '' ? str_val($input['startsAt']) : ($existing['starts_at'] ?? null),
        'ends_at' => array_key_exists('endsAt', $input) && str_val($input['endsAt']) !== '' ? str_val($input['endsAt']) : ($existing['ends_at'] ?? null),
        'usage_limit' => array_key_exists('usageLimit', $input) && $input['usageLimit'] !== null && $input['usageLimit'] !== ''
            ? max(1, int_val($input['usageLimit'], 1))
            : ($existing['usage_limit'] ?? null),
        'is_active' => array_key_exists('isActive', $input) ? ($input['isActive'] ? 1 : 0) : (int)($existing['is_active'] ?? 1),
    ];
    try {
        if ($existing) {
            db()->prepare(
                'UPDATE coupons SET code = ?, kind = ?, value = ?, min_subtotal_cents = ?, max_discount_cents = ?, '
                . 'starts_at = ?, ends_at = ?, usage_limit = ?, is_active = ? WHERE id = ?'
            )->execute([
                $data['code'], $data['kind'], $data['value'], $data['min_subtotal_cents'], $data['max_discount_cents'],
                $data['starts_at'], $data['ends_at'], $data['usage_limit'], $data['is_active'], $id,
            ]);
        } else {
            db()->prepare(
                'INSERT INTO coupons (code, kind, value, min_subtotal_cents, max_discount_cents, starts_at, ends_at, usage_limit, is_active) '
                . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $data['code'], $data['kind'], $data['value'], $data['min_subtotal_cents'], $data['max_discount_cents'],
                $data['starts_at'], $data['ends_at'], $data['usage_limit'], $data['is_active'],
            ]);
            $id = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('A coupon with that code already exists.', 400);
        }
        json_error('Could not save coupon.', 500);
    }
    foreach (list_coupons() as $c) {
        if ($c['id'] === $id) {
            return $c;
        }
    }
    json_error('Could not load saved coupon.', 500);
    return [];
}

function delete_coupon(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM coupons WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

function list_leads(): array
{
    $rows = db()->query('SELECT * FROM leads ORDER BY created_at DESC, id DESC')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'name' => str_val($r['name'] ?? ''),
            'email' => str_val($r['email'] ?? ''),
            'phone' => str_val($r['phone'] ?? ''),
            'contactPreference' => str_val($r['contact_preference'] ?? ''),
            'topic' => str_val($r['topic'] ?? ''),
            'message' => str_val($r['message'] ?? ''),
            'productSlug' => $r['product_slug'] ? str_val($r['product_slug']) : null,
            'pagePath' => str_val($r['page_path'] ?? ''),
            'source' => str_val($r['source'] ?? ''),
            'status' => str_val($r['status'] ?? 'new'),
            'assignee' => str_val($r['assignee'] ?? ''),
            'nextFollowUpAt' => $r['next_follow_up_at'] ? str_val($r['next_follow_up_at']) : null,
            'linkedOrderReference' => str_val($r['linked_order_reference'] ?? ''),
            'createdAt' => str_val($r['created_at'] ?? ''),
        ];
    }
    return $out;
}

function update_lead(int $id, array $input): array
{
    $stmt = db()->prepare('SELECT * FROM leads WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $existing = $stmt->fetch();
    if (!$existing) {
        json_error('Lead not found.', 404);
    }
    $status = field_str($input, 'status', $existing['status']);
    if (!in_array($status, ['new', 'contacted', 'qualified', 'follow_up', 'won', 'lost'], true)) {
        json_error('Invalid lead status.', 400);
    }
    $assignee = array_key_exists('assignee', $input) ? str_val($input['assignee'], $existing['assignee']) : $existing['assignee'];
    $followUp = array_key_exists('nextFollowUpAt', $input)
        ? (str_val($input['nextFollowUpAt']) !== '' ? str_val($input['nextFollowUpAt']) : null)
        : $existing['next_follow_up_at'];
    db()->prepare('UPDATE leads SET status = ?, assignee = ?, next_follow_up_at = ? WHERE id = ?')
        ->execute([$status, $assignee, $followUp, $id]);
    foreach (list_leads() as $l) {
        if ($l['id'] === $id) {
            return $l;
        }
    }
    json_error('Could not load lead.', 500);
    return [];
}

function delete_lead(int $id): bool
{
    $stmt = db()->prepare('DELETE FROM leads WHERE id = ?');
    $stmt->execute([$id]);
    return $stmt->rowCount() > 0;
}

function list_settings_admin(): array
{
    $rows = db()->query('SELECT * FROM settings ORDER BY `key`')->fetchAll();
    $out = [];
    foreach ($rows as $r) {
        $val = json_decode((string)$r['value'], true);
        $out[] = [
            'key' => str_val($r['key'] ?? ''),
            'value' => $val,
            'raw' => str_val($r['value'] ?? ''),
            'updatedAt' => str_val($r['updated_at'] ?? ''),
        ];
    }
    return $out;
}

function save_settings(array $input, string $actor): array
{
    $items = isset($input['items']) && is_array($input['items']) ? $input['items'] : null;
    if ($items === null) {
        json_error('Provide items: [{key, value}].', 400);
    }
    $upsert = db()->prepare(
        'INSERT INTO settings (`key`, `value`, updated_by) VALUES (?, ?, ?) '
        . 'ON DUPLICATE KEY UPDATE `value` = VALUES(`value`), updated_by = VALUES(updated_by)'
    );
    try {
        db()->beginTransaction();
        foreach ($items as $item) {
            if (!is_array($item)) {
                continue;
            }
            $key = str_val($item['key'] ?? '');
            if ($key === '') {
                continue;
            }
            $value = array_key_exists('raw', $item)
                ? str_val($item['raw'])
                : json_encode($item['value'] ?? null, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $upsert->execute([$key, $value, $actor]);
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        json_error('Could not save settings.', 500);
    }
    return list_settings_admin();
}

/* ---------------------------- customer accounts --------------------------- */

const CUSTOMER_IDLE_SECONDS = 7 * 86400;
const CUSTOMER_MAX_SESSION_SECONDS = 30 * 86400;

function customer_token_from_request(): string
{
    $header = $_SERVER['HTTP_X_CUSTOMER_TOKEN'] ?? '';
    if (is_string($header) && $header !== '') {
        return trim($header);
    }
    $auth = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (is_string($auth) && stripos($auth, 'bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    $cookie = $_COOKIE['o2go_customer'] ?? '';
    return is_string($cookie) ? trim($cookie) : '';
}

function customer_from_row(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'name' => str_val($row['name'] ?? ''),
        'email' => str_val($row['email'] ?? ''),
        'phone' => str_val($row['phone'] ?? ''),
        'role' => str_val($row['role'] ?? 'customer'),
        'status' => str_val($row['status'] ?? 'active'),
        'createdAt' => str_val($row['created_at'] ?? ''),
        'lastLoginAt' => $row['last_login_at'] ? str_val($row['last_login_at']) : null,
    ];
}

function customer_token(int $userId, string $jti, int $exp): string
{
    return jwt_sign(['sub' => (string)$userId, 'jti' => $jti, 'role' => 'customer', 'iat' => time(), 'exp' => $exp]);
}

function create_customer_session(int $userId): array
{
    $nowMs = (int)round(microtime(true) * 1000);
    db()->prepare('DELETE FROM customer_sessions WHERE expires_at < ?')->execute([$nowMs]);
    $jti = bin2hex(random_bytes(16));
    $expiryMs = min($nowMs + CUSTOMER_IDLE_SECONDS * 1000, $nowMs + CUSTOMER_MAX_SESSION_SECONDS * 1000);
    db()->prepare(
        'INSERT INTO customer_sessions (token, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)'
    )->execute([
        $jti, $userId, $expiryMs,
        substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 64),
        substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
    ]);
    $token = customer_token($userId, $jti, (int)round($expiryMs / 1000));
    setcookie('o2go_customer', $token, [
        'expires' => (int)round($expiryMs / 1000),
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'),
    ]);
    return [
        'token' => $token,
        'session' => [
            'idleExpiresAt' => (int)round($expiryMs / 1000),
            'absoluteExpiresAt' => (int)round(($nowMs + CUSTOMER_MAX_SESSION_SECONDS * 1000) / 1000),
            'idleSeconds' => CUSTOMER_IDLE_SECONDS,
        ],
    ];
}

function customer_for_token(string $token): ?array
{
    if ($token === '') {
        return null;
    }
    $claims = jwt_verify($token);
    if ($claims === null || ($claims['role'] ?? '') !== 'customer') {
        return null;
    }
    $userId = (int)($claims['sub'] ?? 0);
    $jti = (string)($claims['jti'] ?? '');
    if ($userId <= 0 || $jti === '') {
        return null;
    }
    $stmt = db()->prepare(
        'SELECT token, user_id, expires_at, (UNIX_TIMESTAMP(created_at) * 1000) AS created_ms '
        . 'FROM customer_sessions WHERE token = ? LIMIT 1'
    );
    $stmt->execute([$jti]);
    $sess = $stmt->fetch();
    if (!$sess || (int)$sess['user_id'] !== $userId) {
        return null;
    }
    $nowMs = (int)round(microtime(true) * 1000);
    $createdMs = (int)$sess['created_ms'];
    if ($createdMs <= 0 || $createdMs > $nowMs) {
        $createdMs = $nowMs;
    }
    $absoluteMs = $createdMs + CUSTOMER_MAX_SESSION_SECONDS * 1000;
    if ($nowMs >= $absoluteMs || $nowMs >= (int)$sess['expires_at']) {
        db()->prepare('DELETE FROM customer_sessions WHERE token = ?')->execute([$jti]);
        return null;
    }
    $newExpiryMs = min($nowMs + CUSTOMER_IDLE_SECONDS * 1000, $absoluteMs);
    db()->prepare('UPDATE customer_sessions SET expires_at = ? WHERE token = ?')->execute([$newExpiryMs, $jti]);

    $userStmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $userStmt->execute([$userId]);
    $user = $userStmt->fetch();
    if (!$user || str_val($user['status'] ?? '') !== 'active') {
        db()->prepare('DELETE FROM customer_sessions WHERE token = ?')->execute([$jti]);
        return null;
    }
    $ghost = customer_token($userId, $jti, (int)round($newExpiryMs / 1000));
    $GLOBALS['o2go_customer_token'] = $ghost;
    setcookie('o2go_customer', $ghost, [
        'expires' => (int)round($newExpiryMs / 1000),
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https'),
    ]);
    return customer_from_row($user);
}

function require_customer(): array
{
    $user = customer_for_token(customer_token_from_request());
    if ($user === null) {
        json_error('Please sign in to continue.', 401);
    }
    return $user;
}

/** Customer id for an optional auth token; 0 when signed out or invalid. */
function optional_customer_id(): int
{
    $user = customer_for_token(customer_token_from_request());
    return $user === null ? 0 : (int)$user['id'];
}

function customer_password_hash(string $password): string
{
    $salt = bin2hex(random_bytes(16));
    return 'sha256:' . $salt . hash_password_sha256($password, $salt);
}

function customer_password_verify(string $password, string $stored): bool
{
    if (str_starts_with($stored, 'sha256:') && strlen($stored) === 7 + 32 + 64) {
        $salt = substr($stored, 7, 32);
        $expected = substr($stored, 39);
        return hash_equals($expected, hash_password_sha256($password, $salt));
    }
    if (str_starts_with($stored, '$2y$') || str_starts_with($stored, '$argon2')) {
        return password_verify($password, $stored);
    }
    return false;
}

function register_customer(array $input): array
{
    $name = trim(str_val($input['name'] ?? ''));
    $email = strtolower(trim(str_val($input['email'] ?? '')));
    $phone = trim(str_val($input['phone'] ?? ''));
    $password = str_val($input['password'] ?? '');
    if (strlen($name) < 2) {
        json_error('Please enter your full name.', 400, ['fields' => ['name' => 'Enter your name.']]);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_error('Please enter a valid email address.', 400, ['fields' => ['email' => 'Enter a valid email.']]);
    }
    if (strlen($password) < 6) {
        json_error('Password must be at least 6 characters.', 400, ['fields' => ['password' => 'Use at least 6 characters.']]);
    }
    if ($phone !== '' && strlen(preg_replace('/\D/', '', $phone) ?? '') < 7) {
        json_error('Please enter a valid phone number.', 400, ['fields' => ['phone' => 'Enter a valid phone.']]);
    }
    $hashed = customer_password_hash($password);
    try {
        $stmt = db()->prepare(
            'INSERT INTO users (name, email, phone, role, status, password_hash, email_verified_at) '
            . 'VALUES (?, ?, ?, \'customer\', \'active\', ?, NOW())'
        );
        $stmt->execute([$name, $email, $phone, $hashed]);
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('An account with that email already exists. Try signing in.', 400);
        }
        json_error('Could not create your account.', 500);
    }
    $id = (int)db()->lastInsertId();
    $stmt = db()->prepare('SELECT * FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    $session = create_customer_session($id);
    return ['user' => customer_from_row($row), 'token' => $session['token'], 'session' => $session['session']];
}

function login_customer(array $input): array
{
    $email = strtolower(trim(str_val($input['email'] ?? '')));
    $password = str_val($input['password'] ?? '');
    if ($email === '' || $password === '') {
        json_error('Enter your email and password.', 400);
    }
    $stmt = db()->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $row = $stmt->fetch();
    if (!$row) {
        json_error('Invalid email or password.', 401);
    }
    if (str_val($row['status'] ?? '') !== 'active') {
        json_error('This account is disabled. Please contact support.', 403);
    }
    $stored = (string)($row['password_hash'] ?? '');
    if (!customer_password_verify($password, $stored)) {
        db()->prepare('UPDATE users SET failed_login_count = failed_login_count + 1 WHERE id = ?')->execute([(int)$row['id']]);
        json_error('Invalid email or password.', 401);
    }
    db()->prepare('UPDATE users SET failed_login_count = 0, last_login_at = NOW() WHERE id = ?')->execute([(int)$row['id']]);
    $session = create_customer_session((int)$row['id']);
    return ['user' => customer_from_row($row), 'token' => $session['token'], 'session' => $session['session']];
}

function delete_customer_session(string $token): void
{
    if ($token === '') {
        return;
    }
    $claims = jwt_verify($token);
    $jti = is_array($claims) && isset($claims['jti']) ? (string)$claims['jti'] : '';
    if ($jti !== '') {
        db()->prepare('DELETE FROM customer_sessions WHERE token = ?')->execute([$jti]);
    }
    setcookie('o2go_customer', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => (($_SERVER['HTTPS'] ?? '') === 'on'),
    ]);
}

/* ------------------------- public catalog + checkout ---------------------- */

function catalog_payload(): array
{
    $products = [];
    $rows = db()->query("SELECT * FROM products WHERE status = 'published' ORDER BY position, slug")->fetchAll();
    $variants = db()->query('SELECT * FROM product_variants ORDER BY product_slug, position, variant_code')->fetchAll();
    $compat = db()->query('SELECT accessory_id, product_slug FROM accessory_compatibility')->fetchAll();
    foreach ($rows as $row) {
        $p = product_from_row($row, $variants);
        $fits = [];
        foreach ($compat as $c) {
            if (str_val($c['product_slug'] ?? '') === $p['slug']) {
                $fits[] = str_val($c['accessory_id'] ?? '');
            }
        }
        $p['accessoryIds'] = $fits;
        $products[] = $p;
    }
    $accessories = [];
    $accRows = db()->query('SELECT * FROM accessories WHERE is_published = 1 ORDER BY position, id')->fetchAll();
    foreach ($accRows as $row) {
        $fits = [];
        foreach ($compat as $c) {
            if (str_val($c['accessory_id'] ?? '') === str_val($row['id'] ?? '')) {
                $fits[] = str_val($c['product_slug'] ?? '');
            }
        }
        $accessories[] = [
            'id' => str_val($row['id'] ?? ''),
            'name' => str_val($row['name'] ?? ''),
            'price' => (float)($row['price'] ?? 0),
            'image' => str_val($row['image'] ?? ''),
            'note' => str_val($row['note'] ?? ''),
            'fits' => $fits,
            'included' => false,
        ];
    }
    $brands = [];
    foreach (db()->query('SELECT * FROM brands WHERE is_published = 1 ORDER BY position, name')->fetchAll() as $r) {
        $brands[] = [
            'slug' => str_val($r['slug'] ?? ''),
            'name' => str_val($r['name'] ?? ''),
            'line' => str_val($r['line'] ?? ''),
            'about' => str_val($r['about'] ?? ''),
            'founded' => str_val($r['founded'] ?? ''),
            'flagship' => str_val($r['flagship'] ?? ''),
        ];
    }
    $posts = [];
    foreach (db()->query("SELECT * FROM posts WHERE status = 'published' ORDER BY COALESCE(published_at, updated_at) DESC, id DESC")->fetchAll() as $r) {
        $published = str_val($r['published_at'] ?? '');
        $ts = $published ? strtotime($published) : false;
        $posts[] = [
            'slug' => str_val($r['slug'] ?? ''),
            'title' => str_val($r['title'] ?? ''),
            'category' => str_val($r['category'] ?? ''),
            'date' => $ts ? date('M j, Y', $ts) : '',
            'read' => max(1, (int)($r['read_minutes'] ?? 5)) . ' min read',
            'image' => str_val($r['image'] ?? ''),
            'excerpt' => str_val($r['excerpt'] ?? ''),
            'body' => str_val($r['body'] ?? ''),
            'seoTitle' => str_val($r['seo_title'] ?? ''),
            'seoDescription' => str_val($r['seo_description'] ?? ''),
        ];
    }
    $faqs = [];
    foreach (db()->query('SELECT * FROM faqs WHERE is_published = 1 ORDER BY position, id')->fetchAll() as $r) {
        $faqs[] = [
            'id' => (int)$r['id'],
            'productSlug' => $r['product_slug'] ? str_val($r['product_slug']) : null,
            'q' => str_val($r['question'] ?? ''),
            'a' => str_val($r['answer'] ?? ''),
        ];
    }
    $reviews = [];
    foreach (db()->query("SELECT * FROM reviews WHERE status = 'published' ORDER BY created_at DESC, id DESC")->fetchAll() as $r) {
        $reviews[] = [
            'productSlug' => $r['product_slug'] ? str_val($r['product_slug']) : null,
            'name' => str_val($r['author_name'] ?? ''),
            'city' => str_val($r['city'] ?? ''),
            'rating' => (int)($r['rating'] ?? 5),
            'title' => str_val($r['title'] ?? ''),
            'body' => str_val($r['body'] ?? ''),
            'date' => str_val($r['published_at'] ?? $r['created_at'] ?? ''),
            'verified' => ((int)($r['is_verified'] ?? 0) === 1),
        ];
    }
    $settings = [];
    foreach (db()->query('SELECT * FROM settings')->fetchAll() as $r) {
        $settings[str_val($r['key'] ?? '')] = json_decode((string)$r['value'], true);
    }
    return [
        'products' => $products,
        'accessories' => $accessories,
        'brands' => $brands,
        'posts' => $posts,
        'faqs' => $faqs,
        'reviews' => $reviews,
        'settings' => $settings,
        'generatedAt' => date(DATE_ATOM),
    ];
}

function create_lead(array $input): array
{
    $name = trim(str_val($input['name'] ?? ''));
    $email = trim(str_val($input['email'] ?? ''));
    $phone = trim(str_val($input['phone'] ?? ''));
    $message = trim(str_val($input['message'] ?? ''));
    $topic = trim(str_val($input['topic'] ?? 'General'));
    $pref = field_str($input, 'contactPreference', 'phone');
    if (strlen($name) < 2) {
        json_error('Please enter your name.', 400);
    }
    if ($email === '' && $phone === '') {
        json_error('Add an email or a phone number so we can reach you.', 400);
    }
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_error('That email address does not look right.', 400);
    }
    if ($message === '') {
        json_error('Please tell us how we can help.', 400);
    }
    $productSlug = str_val($input['productSlug'] ?? '');
    if ($productSlug !== '') {
        $exists = db()->prepare('SELECT 1 FROM products WHERE slug = ? LIMIT 1');
        $exists->execute([$productSlug]);
        if (!$exists->fetchColumn()) {
            $productSlug = '';
        }
    }
    try {
        db()->prepare(
            'INSERT INTO leads (name, email, phone, contact_preference, topic, message, product_slug, page_path, source, status, consent_version, consent_at) '
            . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, \'new\', ?, NOW())'
        )->execute([
            $name, $email, $phone, in_array($pref, ['phone', 'email', 'sms'], true) ? $pref : 'phone',
            $topic, $message, $productSlug !== '' ? $productSlug : null,
            str_val($input['pagePath'] ?? '/need-help'), str_val($input['source'] ?? 'need-help'), 'v1',
        ]);
    } catch (Throwable $e) {
        json_error('Could not send your message. Please try again.', 500);
    }
    return ['ok' => true, 'id' => (int)db()->lastInsertId()];
}

/* --------------------------------- paypal -------------------------------- */

/**
 * PayPal REST credentials live in the private config file (outside public_html).
 * PayPal stays in demo mode when the client id/secret are missing, or when
 * `paypal_env` is explicitly `demo`.
 */
function paypal_config(): array
{
    $cfg = load_config();
    $clientId = trim((string)($cfg['paypal_client_id'] ?? ''));
    $secret = trim((string)($cfg['paypal_client_secret'] ?? ''));
    $env = strtolower(trim((string)($cfg['paypal_env'] ?? 'sandbox')));
    if ($env === '') {
        $env = 'sandbox';
    }
    $configured = $clientId !== '' && $secret !== '' && $env !== 'demo';
    return [
        'configured' => $configured,
        'clientId' => $clientId,
        'secret' => $secret,
        'env' => $env,
        'base' => $env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
    ];
}

/** Minimal JSON HTTP client. Returns [status, decodedBody|null, error]. */
function o2go_http(string $method, string $url, array $headers, string $body = ''): array
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_CONNECTTIMEOUT => 15,
        ]);
        if ($body !== '') {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $raw = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = $raw === false ? curl_error($ch) : '';
        curl_close($ch);
    } else {
        $ctx = stream_context_create([
            'http' => [
                'method' => $method,
                'header' => implode("\r\n", $headers),
                'content' => $body,
                'timeout' => 30,
                'ignore_errors' => true,
            ],
        ]);
        $raw = @file_get_contents($url, false, $ctx);
        $status = 0;
        foreach ($http_response_header ?? [] as $h) {
            if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) {
                $status = (int)$m[1];
            }
        }
        $err = $raw === false ? 'request failed' : '';
    }
    if ($raw === false) {
        return [0, null, $err];
    }
    $data = json_decode((string)$raw, true);
    return [$status, is_array($data) ? $data : null, $err];
}

/** Exchange client credentials for a short-lived PayPal OAuth token. */
function paypal_access_token(): ?string
{
    static $token = null;
    static $expiresAt = 0;
    if ($token !== null && time() < $expiresAt - 60) {
        return $token;
    }
    $pp = paypal_config();
    if (!$pp['configured']) {
        return null;
    }
    [$status, $data] = o2go_http(
        'POST',
        $pp['base'] . '/v1/oauth2/token',
        [
            'Authorization: Basic ' . base64_encode($pp['clientId'] . ':' . $pp['secret']),
            'Content-Type: application/x-www-form-urlencoded',
        ],
        'grant_type=client_credentials'
    );
    if ($status < 200 || $status >= 300 || empty($data['access_token'])) {
        return null;
    }
    $token = (string)$data['access_token'];
    $expiresAt = time() + (int)($data['expires_in'] ?? 3600);
    return $token;
}

function checkout_config(): array
{
    $rows = db()->query("SELECT * FROM settings WHERE `key` IN ('store.bank', 'checkout.shipping')")->fetchAll();
    $settings = [];
    foreach ($rows as $r) {
        $settings[str_val($r['key'] ?? '')] = json_decode((string)$r['value'], true);
    }
    $bank = is_array($settings['store.bank'] ?? null) ? $settings['store.bank'] : [];
    $shipping = is_array($settings['checkout.shipping'] ?? null) ? $settings['checkout.shipping'] : [];
    $coupons = [];
    foreach (list_coupons() as $c) {
        if (empty($c['isActive'])) {
            continue;
        }
        $coupons[] = [
            'code' => $c['code'],
            'kind' => $c['kind'],
            'value' => $c['value'],
            'minSubtotalCents' => $c['minSubtotalCents'],
            'maxDiscountCents' => $c['maxDiscountCents'],
        ];
    }
    $pp = paypal_config();
    $demo = !$pp['configured'];
    return [
        'demo' => $demo,
        'clientId' => $demo ? null : $pp['clientId'],
        'bank' => $bank,
        'shipping' => $shipping,
        'coupons' => $coupons,
    ];
}

/** Price a checkout payload from the DB. Returns [lines, totals] or exits 400. */
function price_checkout(array $raw): array
{
    // Accept the client contract (`lines` with slug/accessoryId + optional
    // batteryOptionId) and the legacy `items` shape (ref) so either works.
    $items = isset($raw['lines']) && is_array($raw['lines']) ? $raw['lines'] : [];
    if (!$items && isset($raw['items']) && is_array($raw['items'])) {
        $items = $raw['items'];
    }
    if (!$items) {
        json_error('Your cart is empty.', 400);
    }
    $lines = [];
    $subtotal = 0;
    $pdo = db();
    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }
        $kind = str_val($item['kind'] ?? 'product') === 'accessory' ? 'accessory' : 'product';
        $qty = min(9, max(1, int_val($item['qty'] ?? 1, 1)));
        if ($kind === 'product') {
            $ref = str_val($item['slug'] ?? $item['ref'] ?? '');
            if ($ref === '') {
                continue;
            }
            $st = $pdo->prepare("SELECT * FROM products WHERE slug = ? AND status = 'published' LIMIT 1");
            $st->execute([$ref]);
            $row = $st->fetch();
            if (!$row) {
                json_error('One of the products in your cart is no longer available.', 400);
            }
            $unit = (float)$row['price'];
            $name = str_val($row['name']);
            $batteryOptionId = trim(str_val($item['batteryOptionId'] ?? ''));
            if ($batteryOptionId !== '') {
                $vst = $pdo->prepare('SELECT * FROM product_variants WHERE product_slug = ? AND variant_code = ? LIMIT 1');
                $vst->execute([$ref, $batteryOptionId]);
                $variant = $vst->fetch();
                if (!$variant) {
                    json_error('That battery option is no longer available for this product.', 400);
                }
                $unit = (float)$variant['price'];
                $name .= ' — ' . str_val($variant['label'] ?? $batteryOptionId);
            }
        } else {
            $ref = str_val($item['accessoryId'] ?? $item['ref'] ?? '');
            if ($ref === '') {
                continue;
            }
            $st = $pdo->prepare('SELECT * FROM accessories WHERE id = ? AND is_published = 1 LIMIT 1');
            $st->execute([$ref]);
            $row = $st->fetch();
            if (!$row) {
                json_error('One of the accessories in your cart is no longer available.', 400);
            }
            $unit = (float)$row['price'];
            $name = str_val($row['name']);
        }
        $lineTotal = (int)round($unit * 100) * $qty;
        $subtotal += $lineTotal;
        $lines[] = [
            'kind' => $kind,
            'ref' => $ref,
            'name' => $name,
            'qty' => $qty,
            'unitPriceCents' => (int)round($unit * 100),
            'lineTotalCents' => $lineTotal,
        ];
    }
    if (!$lines) {
        json_error('Your cart is empty.', 400);
    }

    $discount = 0;
    $couponRaw = $raw['coupon'] ?? $raw['couponCode'] ?? '';
    $couponCode = strtoupper(trim(str_val($couponRaw)));
    if ($couponCode !== '') {
        $cst = $pdo->prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1');
        $cst->execute([$couponCode]);
        $coupon = $cst->fetch();
        if ($coupon) {
            $now = date('Y-m-d H:i:s');
            $okStart = empty($coupon['starts_at']) || $coupon['starts_at'] <= $now;
            $okEnd = empty($coupon['ends_at']) || $coupon['ends_at'] >= $now;
            $okLimit = $coupon['usage_limit'] === null || (int)$coupon['used_count'] < (int)$coupon['usage_limit'];
            if ($okStart && $okEnd && $okLimit && $subtotal >= (int)$coupon['min_subtotal_cents']) {
                if ($coupon['kind'] === 'percent') {
                    $discount = (int)round($subtotal * ((float)$coupon['value'] / 100));
                } else {
                    $discount = (int)round((float)$coupon['value'] * 100);
                }
                if ($coupon['max_discount_cents'] !== null) {
                    $discount = min($discount, (int)$coupon['max_discount_cents']);
                }
                $discount = min($discount, $subtotal);
            }
        }
    }

    $deliveryRaw = isset($raw['delivery']) && is_array($raw['delivery']) ? $raw['delivery'] : [];
    $methodRaw = str_val($deliveryRaw['method'] ?? $raw['deliveryMethod'] ?? 'standard');
    $method = $methodRaw === 'expedited' ? 'expedited' : 'standard';
    $shipping = $method === 'expedited' ? 4900 : 0;
    $total = $subtotal - $discount + $shipping;
    return [
        'lines' => $lines,
        'coupon' => $couponCode,
        'subtotalCents' => $subtotal,
        'discountCents' => $discount,
        'shippingCents' => $shipping,
        'totalCents' => $total,
        'deliveryMethod' => $method,
    ];
}

function record_checkout_order(array $raw, array $priced, string $paymentMethod, string $paymentStatus, string $paymentOrderId = '', int $customerUserId = 0): array
{
    $reference = strtoupper(trim(str_val($raw['reference'] ?? '')));
    if (!preg_match('/^O2G-\d{4}-[A-Z0-9]{6}$/', $reference)) {
        $reference = 'O2G-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
    } else {
        $dup = db()->prepare('SELECT 1 FROM orders WHERE reference = ? LIMIT 1');
        $dup->execute([$reference]);
        if ($dup->fetchColumn()) {
            $reference = 'O2G-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
        }
    }
    // Accept both the client checkout payload (`contact` + `shipping`) and the
    // legacy server shape (`customer` + `shippingAddress`).
    $contact = isset($raw['contact']) && is_array($raw['contact']) ? $raw['contact'] : [];
    $customer = isset($raw['customer']) && is_array($raw['customer']) ? $raw['customer'] : [];
    $address = isset($raw['shipping']) && is_array($raw['shipping'])
        ? $raw['shipping']
        : (isset($raw['shippingAddress']) && is_array($raw['shippingAddress']) ? $raw['shippingAddress'] : []);
    $delivery = isset($raw['delivery']) && is_array($raw['delivery']) ? $raw['delivery'] : [];
    $rx = isset($raw['rx']) && is_array($raw['rx']) ? $raw['rx'] : [];
    $name = trim(str_val($address['fullName'] ?? $customer['name'] ?? ''));
    $email = trim(str_val($contact['email'] ?? $customer['email'] ?? ''));
    $phone = trim(str_val($contact['phone'] ?? $customer['phone'] ?? ''));
    $delivery['method'] = $priced['deliveryMethod'];
    $sessionId = isset($raw['sessionId']) ? str_val($raw['sessionId']) : '';
    $pdo = db();
    try {
        $pdo->beginTransaction();
        $pdo->prepare(
            'INSERT INTO orders (reference, user_id, session_id, status, payment_status, fulfillment_status, rx_status, payment_method, '
            . "payment_order_id, customer_name, customer_email, customer_phone, shipping_address, delivery, rx, "
            . "subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents, coupon_code, source, notes) "
            . "VALUES (?, ?, ?, 'pending', ?, 'unfulfilled', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'website', '')"
        )->execute([
            $reference, $customerUserId > 0 ? $customerUserId : null, $sessionId, $paymentStatus, $paymentMethod, $paymentOrderId, $name, $email, $phone,
            json_encode($address, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($delivery, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            json_encode($rx, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            $priced['subtotalCents'], $priced['discountCents'], $priced['shippingCents'], $priced['totalCents'], $priced['coupon'],
        ]);
        $orderId = (int)$pdo->lastInsertId();
        $requiresAnyRx = false;
        $itemStmt = $pdo->prepare(
            'INSERT INTO order_items (order_id, kind, ref, name, qty, unit_price_cents, line_total_cents, requires_rx) '
            . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $productRxStmt = $pdo->prepare('SELECT requires_rx FROM products WHERE slug = ? LIMIT 1');
        foreach ($priced['lines'] as $line) {
            $lineRequiresRx = 1;
            if ($line['kind'] === 'product') {
                $productRxStmt->execute([$line['ref']]);
                $flag = $productRxStmt->fetchColumn();
                $lineRequiresRx = ($flag === false || $flag === null) ? 1 : ((int)$flag === 1 ? 1 : 0);
            }
            if ($lineRequiresRx === 1) {
                $requiresAnyRx = true;
            }
            $itemStmt->execute([
                $orderId, $line['kind'], $line['ref'], $line['name'], $line['qty'],
                $line['unitPriceCents'], $line['lineTotalCents'], $lineRequiresRx,
            ]);
        }
        // Open an Rx review case for every prescription-only order.
        if ($requiresAnyRx) {
            $pdo->prepare("UPDATE orders SET rx_status = 'pending' WHERE id = ?")->execute([$orderId]);
            $pdo->prepare(
                "INSERT INTO rx_cases (order_id, order_item_id, status, submitted_at) VALUES (?, NULL, 'pending', NOW())"
            )->execute([$orderId]);
            $rxCaseId = (int)$pdo->lastInsertId();
            $rxFileName = trim(str_val($rx['fileName'] ?? ''));
            if ($rxFileName !== '') {
                $pdo->prepare(
                    "INSERT INTO rx_documents (rx_case_id, object_key, original_name, mime_type, size_bytes, scan_status) VALUES (?, ?, ?, ?, ?, 'pending')"
                )->execute([$rxCaseId, 'pending-upload/' . $rxCaseId . '-' . substr(preg_replace('/[^a-zA-Z0-9._-]/', '_', $rxFileName), 0, 120), substr($rxFileName, 0, 255), '', 0]);
            }
        } else {
            $pdo->prepare("UPDATE orders SET rx_status = 'not_required' WHERE id = ?")->execute([$orderId]);
        }
        if ($priced['coupon'] !== '' && (int)$priced['discountCents'] > 0) {
            $pdo->prepare('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?')->execute([$priced['coupon']]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_error('Could not place your order. Please try again.', 500);
    }
    return [
        'status' => $paymentStatus === 'paid' ? 'paid' : 'pending',
        'reference' => $reference,
        'orderId' => $reference,
        'amount' => ['currency' => 'USD', 'value' => number_format($priced['totalCents'] / 100, 2, '.', '')],
    ];
}

/* ------------------------- rx / fulfillment / finance --------------------- */

const RX_STATUSES = ['not_required', 'pending', 'approved', 'rejected', 'needs_clarification', 'expired', 'revoked'];
const FULFILLMENT_STATUSES = ['unfulfilled', 'processing', 'shipped', 'delivered', 'returned', 'cancelled'];

function rx_case_from_row(array $row, array $docs): array
{
    $out = [
        'id' => (int)$row['id'],
        'orderId' => (int)$row['order_id'],
        'orderItemId' => $row['order_item_id'] !== null ? (int)$row['order_item_id'] : null,
        'status' => str_val($row['status'] ?? 'pending', 'pending'),
        'reviewer' => str_val($row['reviewer'] ?? ''),
        'decisionReason' => str_val($row['decision_reason'] ?? ''),
        'submittedAt' => $row['submitted_at'] ? str_val($row['submitted_at']) : null,
        'decidedAt' => $row['decided_at'] ? str_val($row['decided_at']) : null,
        'expiresAt' => $row['expires_at'] ? str_val($row['expires_at']) : null,
        'createdAt' => str_val($row['created_at'] ?? ''),
        'updatedAt' => str_val($row['updated_at'] ?? ''),
        'documents' => [],
    ];
    foreach ($docs as $doc) {
        if ((int)$doc['rx_case_id'] !== $out['id']) {
            continue;
        }
        $out['documents'][] = [
            'id' => (int)$doc['id'],
            'originalName' => str_val($doc['original_name'] ?? ''),
            'mimeType' => str_val($doc['mime_type'] ?? ''),
            'sizeBytes' => (int)($doc['size_bytes'] ?? 0),
            'scanStatus' => str_val($doc['scan_status'] ?? 'pending', 'pending'),
            'uploadedAt' => str_val($doc['uploaded_at'] ?? ''),
        ];
    }
    return $out;
}

function list_rx_cases(?string $status = null): array
{
    $sql = 'SELECT c.*, o.reference AS order_reference, o.customer_name, o.customer_email, o.status AS order_status, o.rx_status AS order_rx_status '
        . 'FROM rx_cases c JOIN orders o ON o.id = c.order_id';
    $params = [];
    if ($status !== null && $status !== '' && $status !== 'all') {
        $sql .= ' WHERE c.status = ?';
        $params[] = $status;
    }
    $sql .= ' ORDER BY c.id DESC LIMIT 200';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $docs = db()->query('SELECT * FROM rx_documents ORDER BY id')->fetchAll();
    $out = [];
    foreach ($stmt->fetchAll() as $row) {
        $case = rx_case_from_row($row, $docs);
        $case['orderReference'] = str_val($row['order_reference'] ?? '');
        $case['customerName'] = str_val($row['customer_name'] ?? '');
        $case['customerEmail'] = str_val($row['customer_email'] ?? '');
        $case['orderStatus'] = str_val($row['order_status'] ?? '');
        $case['orderRxStatus'] = str_val($row['order_rx_status'] ?? '');
        $out[] = $case;
    }
    return $out;
}

function get_rx_case(int $id): ?array
{
    $stmt = db()->prepare(
        'SELECT c.*, o.reference AS order_reference, o.customer_name, o.customer_email, o.status AS order_status, o.rx_status AS order_rx_status '
        . 'FROM rx_cases c JOIN orders o ON o.id = c.order_id WHERE c.id = ? LIMIT 1'
    );
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $dstmt = db()->prepare('SELECT * FROM rx_documents WHERE rx_case_id = ? ORDER BY id');
    $dstmt->execute([$id]);
    $case = rx_case_from_row($row, $dstmt->fetchAll());
    $case['orderReference'] = str_val($row['order_reference'] ?? '');
    $case['customerName'] = str_val($row['customer_name'] ?? '');
    $case['customerEmail'] = str_val($row['customer_email'] ?? '');
    $case['orderStatus'] = str_val($row['order_status'] ?? '');
    $case['orderRxStatus'] = str_val($row['order_rx_status'] ?? '');
    return $case;
}

/**
 * Decide an Rx case. Approving/rejecting also updates the order's rx_status so
 * the fulfillment gate and the customer order-status page stay in sync.
 */
function decide_rx_case(int $id, string $status, string $reason, string $reviewer): array
{
    if (!in_array($status, RX_STATUSES, true)) {
        json_error('Invalid prescription status.', 400);
    }
    $before = get_rx_case($id);
    if (!$before) {
        json_error('Prescription case not found.', 404);
    }
    if ($status === 'pending' || $status === 'not_required') {
        json_error('Choose an approval decision.', 400);
    }
    db()->prepare(
        'UPDATE rx_cases SET status = ?, decision_reason = ?, reviewer = ?, decided_at = NOW(), updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?'
    )->execute([$status, substr($reason, 0, 500), $reviewer, $id]);
    db()->prepare('UPDATE orders SET rx_status = ? WHERE id = ?')->execute([$status, (int)$before['orderId']]);
    $after = get_rx_case($id);
    audit_log($reviewer, 'rx.decide', 'rx_case', (string)$id, $before, $after);
    return $after;
}

function list_shipments(int $orderId = 0): array
{
    $sql = 'SELECT s.*, o.reference AS order_reference FROM shipments s JOIN orders o ON o.id = s.order_id';
    $params = [];
    if ($orderId > 0) {
        $sql .= ' WHERE s.order_id = ?';
        $params[] = $orderId;
    }
    $sql .= ' ORDER BY s.id DESC LIMIT 200';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $out = [];
    foreach ($stmt->fetchAll() as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'orderId' => (int)$r['order_id'],
            'orderReference' => str_val($r['order_reference'] ?? ''),
            'carrier' => str_val($r['carrier'] ?? ''),
            'trackingNumber' => $r['tracking_number'] !== null ? str_val($r['tracking_number']) : '',
            'supplierRef' => str_val($r['supplier_ref'] ?? ''),
            'status' => str_val($r['status'] ?? 'pending', 'pending'),
            'shippedAt' => $r['shipped_at'] ? str_val($r['shipped_at']) : null,
            'deliveredAt' => $r['delivered_at'] ? str_val($r['delivered_at']) : null,
            'createdBy' => str_val($r['created_by'] ?? ''),
            'createdAt' => str_val($r['created_at'] ?? ''),
        ];
    }
    return $out;
}

function save_shipment(array $input, string $actor): array
{
    $order = find_order_row(trim(str_val($input['orderId'] ?? $input['reference'] ?? '')));
    $id = int_val($input['id'] ?? 0, 0);
    $before = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM shipments WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $before = $stmt->fetch() ?: null;
        if (!$before) {
            json_error('Shipment not found.', 404);
        }
        $order = find_order_row((string)(int)$before['order_id']);
    }
    if (!$order) {
        json_error('Order not found.', 404);
    }
    $carrier = trim(str_val($input['carrier'] ?? ($before['carrier'] ?? '')));
    $tracking = trim(str_val($input['trackingNumber'] ?? ($before['tracking_number'] ?? '')));
    $status = str_val($input['status'] ?? ($before['status'] ?? 'pending'));
    if (!in_array($status, ['pending', 'shipped', 'delivered', 'returned'], true)) {
        json_error('Invalid shipment status.', 400);
    }
    $shippedAt = str_val($input['shippedAt'] ?? '') !== '' ? str_val($input['shippedAt']) : null;
    $deliveredAt = str_val($input['deliveredAt'] ?? '') !== '' ? str_val($input['deliveredAt']) : null;
    if ($status === 'shipped' && $shippedAt === null) {
        $shippedAt = date('Y-m-d H:i:s');
    }
    if ($status === 'delivered' && $deliveredAt === null) {
        $deliveredAt = date('Y-m-d H:i:s');
    }
    try {
        if ($before) {
            db()->prepare(
                'UPDATE shipments SET carrier = ?, tracking_number = ?, supplier_ref = ?, status = ?, shipped_at = ?, delivered_at = ? WHERE id = ?'
            )->execute([
                substr($carrier, 0, 80), $tracking !== '' ? substr($tracking, 0, 120) : null,
                substr(str_val($input['supplierRef'] ?? ($before['supplier_ref'] ?? '')), 0, 120), $status,
                $shippedAt, $deliveredAt, $id,
            ]);
            $shipmentId = $id;
        } else {
            db()->prepare(
                'INSERT INTO shipments (order_id, carrier, tracking_number, supplier_ref, status, shipped_at, delivered_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                (int)$order['id'], substr($carrier, 0, 80), $tracking !== '' ? substr($tracking, 0, 120) : null,
                substr(str_val($input['supplierRef'] ?? ''), 0, 120), $status, $shippedAt, $deliveredAt, $actor,
            ]);
            $shipmentId = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('That tracking number is already assigned to another shipment.', 400);
        }
        json_error('Could not save shipment.', 500);
    }
    // Keep the order's fulfillment status aligned with the shipment movement.
    $fulfillment = $status === 'pending' ? 'processing' : $status;
    db()->prepare('UPDATE orders SET fulfillment_status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?')
        ->execute([$fulfillment, (int)$order['id']]);
    $after = null;
    foreach (list_shipments((int)$order['id']) as $s) {
        if ($s['id'] === $shipmentId) {
            $after = $s;
            break;
        }
    }
    audit_log($actor, $before ? 'shipment.update' : 'shipment.create', 'shipment', (string)$shipmentId, $before, $after);
    return $after ?? [];
}

function delete_shipment(int $id, string $actor): bool
{
    $stmt = db()->prepare('SELECT * FROM shipments WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $before = $stmt->fetch();
    if (!$before) {
        return false;
    }
    db()->prepare('DELETE FROM shipments WHERE id = ?')->execute([$id]);
    audit_log($actor, 'shipment.delete', 'shipment', (string)$id, $before, null);
    return true;
}

function list_refunds(int $orderId = 0): array
{
    $sql = 'SELECT r.*, o.reference AS order_reference, o.customer_email FROM refunds r JOIN orders o ON o.id = r.order_id';
    $params = [];
    if ($orderId > 0) {
        $sql .= ' WHERE r.order_id = ?';
        $params[] = $orderId;
    }
    $sql .= ' ORDER BY r.id DESC LIMIT 200';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    $out = [];
    foreach ($stmt->fetchAll() as $r) {
        $out[] = [
            'id' => (int)$r['id'],
            'orderId' => (int)$r['order_id'],
            'orderReference' => str_val($r['order_reference'] ?? ''),
            'customerEmail' => str_val($r['customer_email'] ?? ''),
            'amountCents' => (int)($r['amount_cents'] ?? 0),
            'reason' => str_val($r['reason'] ?? ''),
            'providerRefundId' => $r['provider_refund_id'] !== null ? str_val($r['provider_refund_id']) : '',
            'status' => str_val($r['status'] ?? 'pending', 'pending'),
            'createdBy' => str_val($r['created_by'] ?? ''),
            'createdAt' => str_val($r['created_at'] ?? ''),
            'completedAt' => $r['completed_at'] ? str_val($r['completed_at']) : null,
        ];
    }
    return $out;
}

function save_refund(array $input, string $actor): array
{
    $order = find_order_row(trim(str_val($input['orderId'] ?? $input['reference'] ?? '')));
    if (!$order) {
        json_error('Order not found.', 404);
    }
    $orderId = (int)$order['id'];
    $id = int_val($input['id'] ?? 0, 0);
    $before = null;
    if ($id > 0) {
        $stmt = db()->prepare('SELECT * FROM refunds WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $before = $stmt->fetch() ?: null;
        if (!$before) {
            json_error('Refund not found.', 404);
        }
        $orderId = (int)$before['order_id'];
        $order = find_order_row((string)$orderId);
    }
    $amountCents = array_key_exists('amountCents', $input)
        ? int_val($input['amountCents'], 0)
        : (int)($before['amount_cents'] ?? (int)($order['total_cents'] ?? 0));
    if ($amountCents <= 0) {
        json_error('Refund amount must be greater than zero.', 400);
    }
    $status = str_val($input['status'] ?? ($before['status'] ?? 'pending'));
    if (!in_array($status, ['pending', 'approved', 'completed', 'failed'], true)) {
        json_error('Invalid refund status.', 400);
    }
    $reason = substr(trim(str_val($input['reason'] ?? ($before['reason'] ?? ''))), 0, 500);
    $providerRef = trim(str_val($input['providerRefundId'] ?? ($before['provider_refund_id'] ?? '')));
    // Refunded total must never exceed what was paid on the order.
    $sumStmt = db()->prepare("SELECT COALESCE(SUM(amount_cents), 0) FROM refunds WHERE order_id = ? AND status = 'completed' AND id <> ?");
    $sumStmt->execute([$orderId, $id]);
    $alreadyRefunded = (int)$sumStmt->fetchColumn();
    if ($status === 'completed' && $alreadyRefunded + $amountCents > (int)$order['total_cents']) {
        json_error('Refund total would exceed the order total.', 400);
    }
    try {
        if ($before) {
            db()->prepare(
                'UPDATE refunds SET amount_cents = ?, reason = ?, provider_refund_id = ?, status = ?, completed_at = ? WHERE id = ?'
            )->execute([
                $amountCents, $reason, $providerRef !== '' ? substr($providerRef, 0, 120) : null, $status,
                $status === 'completed' ? ($before['completed_at'] ?: date('Y-m-d H:i:s')) : null, $id,
            ]);
            $refundId = $id;
        } else {
            db()->prepare(
                'INSERT INTO refunds (order_id, amount_cents, reason, provider_refund_id, status, created_by, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $orderId, $amountCents, $reason, $providerRef !== '' ? substr($providerRef, 0, 120) : null,
                $status, $actor, $status === 'completed' ? date('Y-m-d H:i:s') : null,
            ]);
            $refundId = (int)db()->lastInsertId();
        }
    } catch (Throwable $e) {
        if (is_duplicate_error($e)) {
            json_error('That provider refund id is already recorded.', 400);
        }
        json_error('Could not save refund.', 500);
    }
    // Reflect completed refunds on the order payment status.
    $sumStmt->execute([$orderId, 0]);
    $refundedTotal = (int)$sumStmt->fetchColumn();
    $orderTotal = (int)$order['total_cents'];
    if ($refundedTotal > 0) {
        $paymentStatus = $refundedTotal >= $orderTotal ? 'refunded' : 'partial_refund';
        db()->prepare('UPDATE orders SET payment_status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?')
            ->execute([$paymentStatus, $orderId]);
    }
    $after = null;
    foreach (list_refunds($orderId) as $r) {
        if ($r['id'] === $refundId) {
            $after = $r;
            break;
        }
    }
    audit_log($actor, $before ? 'refund.update' : 'refund.create', 'refund', (string)$refundId, $before, $after);
    return $after ?? [];
}

function record_reconciliation(array $input, string $actor): array
{
    $order = find_order_row(trim(str_val($input['orderId'] ?? $input['reference'] ?? '')));
    if (!$order) {
        json_error('Order not found.', 404);
    }
    $orderId = (int)$order['id'];
    $bankRef = trim(str_val($input['bankReference'] ?? ''));
    if ($bankRef === '') {
        json_error('Bank reference is required.', 400);
    }
    $amountCents = array_key_exists('amountCents', $input)
        ? int_val($input['amountCents'], 0)
        : (int)($order['total_cents'] ?? 0);
    if ($amountCents <= 0) {
        json_error('Amount must be greater than zero.', 400);
    }
    $currency = strtoupper(substr(trim(str_val($input['currency'] ?? (string)($order['currency'] ?? 'USD'))), 0, 3)) ?: 'USD';
    if ($currency !== strtoupper((string)($order['currency'] ?? 'USD'))) {
        json_error('Currency does not match the order.', 400);
    }
    $note = substr(trim(str_val($input['note'] ?? '')), 0, 500);
    try {
        db()->beginTransaction();
        db()->prepare(
            'INSERT INTO manual_reconciliations (order_id, bank_reference, amount_cents, currency, verified_by, note) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$orderId, substr($bankRef, 0, 120), $amountCents, $currency, $actor, $note]);
        $recId = (int)db()->lastInsertId();
        $paymentStatus = $amountCents >= (int)$order['total_cents'] ? 'paid' : 'partially_paid';
        db()->prepare("UPDATE orders SET payment_status = ?, status = 'confirmed', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?")
            ->execute([$paymentStatus, $orderId]);
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) {
            db()->rollBack();
        }
        if (is_duplicate_error($e)) {
            json_error('That bank reference has already been reconciled.', 400);
        }
        json_error('Could not record reconciliation.', 500);
    }
    $before = order_from_row($order, []);
    $after = get_order((string)$orderId);
    audit_log($actor, 'order.reconcile', 'order', (string)$orderId, [
        'paymentStatus' => $before['paymentStatus'], 'bankReference' => null, 'amountCents' => 0,
    ], [
        'paymentStatus' => $after['paymentStatus'] ?? $paymentStatus, 'bankReference' => $bankRef,
        'amountCents' => $amountCents, 'reconciliationId' => $recId,
    ]);
    return [
        'id' => $recId,
        'orderId' => $orderId,
        'bankReference' => $bankRef,
        'amountCents' => $amountCents,
        'currency' => $currency,
        'paymentStatus' => $paymentStatus,
        'order' => $after,
    ];
}

/**
 * Aggregated dashboard metrics computed from the database so the admin panel
 * gets one consistent snapshot regardless of which sections a role may view.
 */
function dashboard_metrics(): array
{
    $pdo = db();
    $orders = list_orders();
    $confirmedTones = ['confirmed', 'shipped', 'delivered'];
    $revenueCents = 0;
    $byStatus = [];
    $byFulfillment = [];
    $byRx = [];
    $byPayment = [];
    $last30 = [];
    $today = gmdate('Y-m-d');
    for ($i = 29; $i >= 0; $i--) {
        $last30[gmdate('Y-m-d', strtotime("-$i days", strtotime($today . ' 00:00:00 UTC')))] = ['orders' => 0, 'revenueCents' => 0];
    }
    foreach ($orders as $o) {
        $status = (string)$o['status'];
        $byStatus[$status] = ($byStatus[$status] ?? 0) + 1;
        $ful = (string)($o['fulfillmentStatus'] ?? 'unfulfilled');
        $byFulfillment[$ful] = ($byFulfillment[$ful] ?? 0) + 1;
        $rx = (string)($o['rxStatus'] ?? 'pending');
        $byRx[$rx] = ($byRx[$rx] ?? 0) + 1;
        $pay = (string)($o['paymentStatus'] ?? 'unpaid');
        $byPayment[$pay] = ($byPayment[$pay] ?? 0) + 1;
        if (in_array($status, $confirmedTones, true)) {
            $revenueCents += (int)$o['totalCents'];
        }
        $day = substr((string)$o['createdAt'], 0, 10);
        if (isset($last30[$day])) {
            $last30[$day]['orders']++;
            if (in_array($status, $confirmedTones, true)) {
                $last30[$day]['revenueCents'] += (int)$o['totalCents'];
            }
        }
    }
    $count = fn(string $table, string $where = '') => (int)$pdo->query("SELECT COUNT(*) FROM $table" . ($where !== '' ? " WHERE $where" : ''))->fetchColumn();
    return [
        'orders' => [
            'total' => count($orders),
            'confirmed' => $byStatus['confirmed'] ?? 0,
            'pending' => $byStatus['pending'] ?? 0,
            'cancelled' => $byStatus['cancelled'] ?? 0,
            'error' => $byStatus['error'] ?? 0,
            'shipped' => $byStatus['shipped'] ?? 0,
            'delivered' => $byStatus['delivered'] ?? 0,
            'revenueCents' => $revenueCents,
        ],
        'byStatus' => $byStatus,
        'byFulfillment' => $byFulfillment,
        'byRxStatus' => $byRx,
        'byPaymentStatus' => $byPayment,
        'daily' => array_map(fn($d, $v) => ['date' => $d, 'orders' => $v['orders'], 'revenueCents' => $v['revenueCents']], array_keys($last30), array_values($last30)),
        'counts' => [
            'products' => $count('products'),
            'publishedProducts' => $count('products', "status = 'published'"),
            'accessories' => $count('accessories'),
            'posts' => $count('posts'),
            'publishedPosts' => $count('posts', "status = 'published'"),
            'reviews' => $count('reviews'),
            'pendingReviews' => $count('reviews', "status = 'pending'"),
            'leads' => $count('leads'),
            'newLeads' => $count('leads', "status = 'new'"),
            'users' => $count('users'),
            'coupons' => $count('coupons'),
            'rxPending' => $count('rx_cases', "status = 'pending'"),
            'refundsPending' => $count('refunds', "status = 'pending'"),
        ],
    ];
}

/* ---------------------------------- router -------------------------------- */

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$segments = array_values(array_filter(explode('/', trim($path, '/')), fn($s) => $s !== ''));
if (isset($segments[0]) && $segments[0] === 'api') {
    array_shift($segments);
}

try {
    /* ------------------------------ admin auth ---------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'login') {
        if ($method === 'POST') {
            $body = read_body();
            $username = trim(str_val($body['username'] ?? ''));
            $password = str_val($body['password'] ?? '');
            if ($username === '' || $password === '') {
                json_error('Enter your username and password.', 400);
            }
            if (!verify_admin($username, $password)) {
                json_error('Invalid username or password.', 401);
            }
            $token = create_admin_session($username);
            setcookie('o2go_admin', $token, [
                'expires' => time() + ADMIN_IDLE_SECONDS,
                'path' => '/',
                'httponly' => true,
                'samesite' => 'Lax',
                'secure' => (($_SERVER['HTTPS'] ?? '') === 'on'),
            ]);
            json_out([
                'ok' => true,
                'username' => $username,
                'role' => admin_role($username),
                'permissions' => admin_permissions(admin_role($username)),
                'token' => $token,
                'session' => $GLOBALS['o2go_session_meta'] ?? null,
            ]);
        }
        if ($method === 'DELETE') {
            delete_admin_session(token_from_request());
            setcookie('o2go_admin', '', [
                'expires' => time() - 3600,
                'path' => '/',
                'httponly' => true,
                'samesite' => 'Lax',
                'secure' => (($_SERVER['HTTPS'] ?? '') === 'on'),
            ]);
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'me') {
        $username = require_admin();
        $role = admin_role($username);
        json_out([
            'ok' => true,
            'username' => $username,
            'role' => $role,
            'permissions' => admin_permissions($role),
            'session' => $GLOBALS['o2go_session_meta'] ?? null,
        ]);
    }

    // Cheap keep-alive the admin panel calls only while the operator is active.
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'heartbeat') {
        $username = require_admin();
        $role = admin_role($username);
        json_out([
            'ok' => true,
            'username' => $username,
            'role' => $role,
            'permissions' => admin_permissions($role),
            'session' => $GLOBALS['o2go_session_meta'] ?? null,
        ]);
    }

    /* --------------------------- admin dashboard ---------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'dashboard') {
        $username = require_admin();
        require_permission($username, 'dashboard.view');
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        // Only expose the sections the signed-in role may view.
        $metrics = dashboard_metrics();
        if (!admin_can($username, 'orders.view')) {
            $metrics['orders'] = null;
            $metrics['byStatus'] = [];
            $metrics['daily'] = [];
        }
        json_out(['metrics' => $metrics, 'generatedAt' => date('c')]);
    }

    /* ------------------------------ admin audit ----------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'audit') {
        $username = require_admin();
        require_permission($username, 'audit.view');
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        $limit = max(1, min(500, int_val($_GET['limit'] ?? 200, 200)));
        $entity = trim(str_val($_GET['entity'] ?? ''));
        json_out(['entries' => list_audit_log($limit, $entity)]);
    }

    /* ------------------------------ admin rx cases -------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'rx') {
        $username = require_admin();
        require_permission($username, 'rx.view');
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        $status = trim(str_val($_GET['status'] ?? 'all'));
        if ($status !== 'all' && !in_array($status, RX_STATUSES, true)) {
            json_error('Unknown prescription status filter.', 400);
        }
        $cases = list_rx_cases($status);
        json_out(['cases' => $cases, 'statuses' => RX_STATUSES]);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'rx') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($id <= 0) {
            json_error('Invalid prescription case id.', 400);
        }
        if ($method === 'GET') {
            require_permission($username, 'rx.view');
            $case = get_rx_case($id);
            if (!$case) {
                json_error('Prescription case not found.', 404);
            }
            json_out(['case' => $case]);
        }
        if ($method === 'POST' || $method === 'PATCH') {
            require_permission($username, 'rx.review');
            $body = read_body();
            $status = str_val($body['status'] ?? $body['decision'] ?? '');
            $reason = trim(str_val($body['reason'] ?? $body['decisionReason'] ?? ''));
            if ($status !== 'approved' && $status !== 'rejected' && $status !== 'needs_clarification') {
                json_error('Decision must be approved, rejected or needs_clarification.', 400);
            }
            if ($status !== 'approved' && $reason === '') {
                json_error('Add a reason for the decision.', 400);
            }
            $case = decide_rx_case($id, $status, $reason, $username);
            json_out(['ok' => true, 'case' => $case]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin shipments ------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'shipments') {
        $username = require_admin();
        require_permission($username, 'fulfillment.view');
        if ($method === 'GET') {
            $orderId = int_val($_GET['orderId'] ?? 0, 0);
            json_out(['shipments' => list_shipments($orderId)]);
        }
        if ($method === 'POST') {
            require_permission($username, 'fulfillment.edit');
            json_out(['ok' => true, 'shipment' => save_shipment(read_body(), $username)], 201);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'shipments') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($id <= 0) {
            json_error('Invalid shipment id.', 400);
        }
        if ($method === 'PATCH') {
            require_permission($username, 'fulfillment.edit');
            $body = read_body();
            $body['id'] = $id;
            json_out(['ok' => true, 'shipment' => save_shipment($body, $username)]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'fulfillment.delete');
            if (!delete_shipment($id, $username)) {
                json_error('Shipment not found.', 404);
            }
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin refunds --------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'refunds') {
        $username = require_admin();
        require_permission($username, 'finance.view');
        if ($method === 'GET') {
            $orderId = int_val($_GET['orderId'] ?? 0, 0);
            json_out(['refunds' => list_refunds($orderId)]);
        }
        if ($method === 'POST') {
            require_permission($username, 'finance.edit');
            json_out(['ok' => true, 'refund' => save_refund(read_body(), $username)], 201);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'refunds') {
        $username = require_admin();
        require_permission($username, 'finance.edit');
        $id = int_val($segments[2], 0);
        if ($id <= 0) {
            json_error('Invalid refund id.', 400);
        }
        if ($method === 'PATCH') {
            $body = read_body();
            $body['id'] = $id;
            json_out(['ok' => true, 'refund' => save_refund($body, $username)]);
        }
        json_error('Method not allowed.', 405);
    }

    /* --------------------------- admin reconciliation ----------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'reconciliations') {
        $username = require_admin();
        require_permission($username, 'finance.edit');
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        json_out(['ok' => true, 'reconciliation' => record_reconciliation(read_body(), $username)], 201);
    }

    /* ------------------------------ admin orders --------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'orders') {
        $username = require_admin();
        require_permission($username, 'orders.view');
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        $status = $_GET['status'] ?? 'all';
        if ($status !== 'all' && !is_order_status($status)) {
            json_error('Unknown status filter.', 400);
        }
        $all = list_orders();
        $counts = ['all' => count($all)];
        foreach (ORDER_STATUSES as $s) {
            $counts[$s] = 0;
        }
        foreach ($all as $order) {
            $key = (string)$order['status'];
            $counts[$key] = ($counts[$key] ?? 0) + 1;
        }
        $orders = $status === 'all' ? $all : array_values(array_filter($all, fn($o) => $o['status'] === $status));
        json_out(['orders' => $orders, 'counts' => $counts, 'statuses' => ORDER_STATUSES]);
    }

    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'orders') {
        $username = require_admin();
        $id = $segments[2];

        // CSV export for finance/analytics roles (orders.export).
        if ($id === 'export') {
            require_permission($username, 'orders.export');
            if ($method !== 'GET') {
                json_error('Method not allowed.', 405);
            }
            $csvEscape = static function ($value): string {
                $text = is_scalar($value) ? (string)$value : '';
                return '"' . str_replace('"', '""', $text) . '"';
            };
            $rows = ["Reference,Status,PaymentStatus,FulfillmentStatus,RxStatus,Customer,Email,TotalCents,Coupon,CreatedAt"];
            foreach (list_orders() as $o) {
                $rows[] = implode(',', [
                    $csvEscape($o['reference']),
                    $csvEscape($o['status']),
                    $csvEscape($o['paymentStatus']),
                    $csvEscape($o['fulfillmentStatus'] ?? ''),
                    $csvEscape($o['rxStatus'] ?? ''),
                    $csvEscape($o['customerName']),
                    $csvEscape($o['customerEmail']),
                    $csvEscape((int)$o['totalCents']),
                    $csvEscape($o['couponCode'] ?? ''),
                    $csvEscape($o['createdAt']),
                ]);
            }
            audit_log($username, 'orders.export', 'order', 'all', null, ['count' => count($rows) - 1]);
            header('Content-Type: text/csv; charset=utf-8');
            header('Content-Disposition: attachment; filename="o2go-orders-' . gmdate('Ymd-His') . '.csv"');
            echo implode("\n", $rows) . "\n";
            exit;
        }

        if ($method === 'GET') {
            require_permission($username, 'orders.view');
            $order = get_order($id);
            if (!$order) {
                json_error('Order not found.', 404);
            }
            json_out(['order' => $order]);
        }
        if ($method === 'PATCH') {
            require_permission($username, 'orders.edit');
            $before = get_order($id);
            if (!$before) {
                json_error('Order not found.', 404);
            }
            $order = update_order($id, read_body());
            if (!$order) {
                json_error('Order not found.', 404);
            }
            audit_log($username, 'order.update', 'order', (string)$order['id'], $before, $order);
            json_out(['order' => $order]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'orders.delete');
            $before = get_order($id);
            if (!$before || !delete_order($id)) {
                json_error('Order not found.', 404);
            }
            audit_log($username, 'order.delete', 'order', (string)$before['id'], $before, null);
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ----------------------------- admin products -------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'products') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'catalog.view');
            json_out(['products' => list_products()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'catalog.edit');
            $input = read_body();
            $slug = trim(str_val($input['slug'] ?? ''));
            $before = $slug !== '' ? get_product($slug) : null;
            $saved = save_product($input);
            audit_log($username, $before ? 'product.update' : 'product.create', 'product', (string)$saved['slug'], $before, $saved);
            json_out(['product' => $saved], 201);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'products.delete');
            $body = read_body();
            $slug = trim(str_val($body['slug'] ?? ''));
            $before = $slug !== '' ? get_product($slug) : null;
            if ($slug === '' || !$before) {
                json_error('Product not found.', 404);
            }
            delete_product($slug);
            audit_log($username, 'product.delete', 'product', $slug, $before, null);
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ---------------------------- admin accessories ------------------------ */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'accessories') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'accessories.view');
            json_out(['accessories' => list_accessories()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'accessories.edit');
            $input = read_body();
            $saved = save_accessory($input);
            audit_log($username, 'accessory.save', 'accessory', (string)($saved['id'] ?? ''), null, $saved);
            json_out(['accessory' => $saved], 201);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'accessories.edit');
            $body = read_body();
            $id = trim(str_val($body['id'] ?? ''));
            if ($id === '' || !delete_accessory($id)) {
                json_error('Accessory not found.', 404);
            }
            audit_log($username, 'accessory.delete', 'accessory', $id, null, null);
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin users ---------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'account') {
        $username = require_admin();
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        $body = read_body();
        change_own_password($username, str_val($body['currentPassword'] ?? ''), str_val($body['newPassword'] ?? ''));
        json_out(['ok' => true]);
    }

    /* ------------------------------ admin team ----------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'team') {
        $username = require_admin();
        if ($method === 'GET') {
            json_out(['admins' => list_admins(), 'roles' => ADMIN_ROLES, 'me' => $username, 'myRole' => admin_role($username)]);
        }
        if ($method === 'POST') {
            require_owner($username);
            $input = read_body();
            $created = get_admin_row(trim(str_val($input['username'] ?? '')));
            $result = save_admin($input, $username);
            $saved = get_admin_row($result['username']);
            audit_log($username, $created ? 'admin.update' : 'admin.create', 'admin', $result['username'], $created, $saved);
            json_out(['ok' => true, 'admins' => $result['admin'], 'username' => $result['username']]);
        }
        json_error('Method not allowed.', 405);
    }

    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'team') {
        $username = require_admin();
        require_owner($username);
        $target = rawurldecode($segments[2]);
        if ($method === 'PATCH') {
            $body = read_body();
            $body['username'] = $target;
            if ($target === $username && array_key_exists('isActive', $body) && !$body['isActive']) {
                json_error('You cannot disable your own account.', 400);
            }
            if ($target === $username && array_key_exists('role', $body) && str_val($body['role']) !== 'owner') {
                json_error('You cannot demote your own owner account.', 400);
            }
            $before = get_admin_row($target);
            if (!$before) {
                json_error('Admin not found.', 404);
            }
            $result = save_admin($body, $username);
            audit_log($username, 'admin.update', 'admin', $target, $before, get_admin_row($target));
            json_out(['ok' => true, 'admins' => $result['admin'], 'username' => $result['username']]);
        }
        if ($method === 'DELETE') {
            if ($target === $username) {
                json_error('You cannot delete your own account.', 400);
            }
            $before = get_admin_row($target);
            if (!$before) {
                json_error('Admin not found.', 404);
            }
            $stmt = db()->prepare('DELETE FROM admins WHERE username = ?');
            $stmt->execute([$target]);
            if ($stmt->rowCount() === 0) {
                json_error('Admin not found.', 404);
            }
            db()->prepare('DELETE FROM admin_sessions WHERE username = ?')->execute([$target]);
            audit_log($username, 'admin.delete', 'admin', $target, $before, null);
            json_out(['ok' => true, 'admins' => list_admins()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin posts ----------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'posts') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'content.view');
            json_out(['posts' => list_posts()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'content.edit');
            $saved = save_post(read_body());
            audit_log($username, 'post.create', 'post', (string)($saved['id'] ?? ''), null, $saved);
            json_out(['ok' => true, 'post' => $saved, 'posts' => list_posts()]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'posts') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($method === 'PATCH') {
            require_permission($username, 'content.edit');
            $body = read_body();
            $body['id'] = $id;
            $before = null;
            foreach (list_posts() as $p) {
                if ((int)$p['id'] === $id) {
                    $before = $p;
                    break;
                }
            }
            $saved = save_post($body);
            audit_log($username, 'post.update', 'post', (string)$id, $before, $saved);
            json_out(['ok' => true, 'post' => $saved, 'posts' => list_posts()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'content.delete');
            if (!delete_post($id)) {
                json_error('Post not found.', 404);
            }
            audit_log($username, 'post.delete', 'post', (string)$id, null, null);
            json_out(['ok' => true, 'posts' => list_posts()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------- admin faqs ----------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'faqs') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'content.view');
            json_out(['faqs' => list_faqs()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'content.edit');
            $saved = save_faq(read_body());
            audit_log($username, 'faq.save', 'faq', (string)($saved['id'] ?? ''), null, $saved);
            json_out(['ok' => true, 'faq' => $saved, 'faqs' => list_faqs()]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'faqs') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($method === 'PATCH') {
            require_permission($username, 'content.edit');
            $body = read_body();
            $body['id'] = $id;
            $before = null;
            foreach (list_faqs() as $f) {
                if ((int)$f['id'] === $id) {
                    $before = $f;
                    break;
                }
            }
            $saved = save_faq($body);
            audit_log($username, 'faq.update', 'faq', (string)$id, $before, $saved);
            json_out(['ok' => true, 'faq' => $saved, 'faqs' => list_faqs()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'content.delete');
            if (!delete_faq($id)) {
                json_error('FAQ not found.', 404);
            }
            audit_log($username, 'faq.delete', 'faq', (string)$id, null, null);
            json_out(['ok' => true, 'faqs' => list_faqs()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin reviews --------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'reviews') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'reviews.view');
            json_out(['reviews' => list_reviews_admin()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'reviews.edit');
            $saved = save_review(read_body());
            audit_log($username, 'review.save', 'review', (string)($saved['id'] ?? ''), null, $saved);
            json_out(['ok' => true, 'review' => $saved, 'reviews' => list_reviews_admin()]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'reviews') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($method === 'PATCH') {
            require_permission($username, 'reviews.edit');
            $body = read_body();
            $body['id'] = $id;
            $before = null;
            foreach (list_reviews_admin() as $r) {
                if ((int)$r['id'] === $id) {
                    $before = $r;
                    break;
                }
            }
            $saved = save_review($body);
            audit_log($username, 'review.update', 'review', (string)$id, $before, $saved);
            json_out(['ok' => true, 'review' => $saved, 'reviews' => list_reviews_admin()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'reviews.delete');
            if (!delete_review($id)) {
                json_error('Review not found.', 404);
            }
            audit_log($username, 'review.delete', 'review', (string)$id, null, null);
            json_out(['ok' => true, 'reviews' => list_reviews_admin()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------- admin brands --------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'brands') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'brands.view');
            json_out(['brands' => list_brands_admin()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'brands.edit');
            $body = read_body();
            $slug = trim(str_val($body['slug'] ?? ''));
            $name = trim(str_val($body['name'] ?? ''));
            if ($slug === '' || $name === '') {
                json_error('Slug and name are required.', 400);
            }
            $before = null;
            foreach (list_brands_admin() as $b) {
                if ($b['slug'] === $slug) {
                    $before = $b;
                    break;
                }
            }
            try {
                $stmt = db()->prepare(
                    'INSERT INTO brands (slug, name, line, about, founded, flagship, logo, position, is_published) '
                    . 'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) '
                    . 'ON DUPLICATE KEY UPDATE name = VALUES(name), line = VALUES(line), about = VALUES(about), '
                    . 'founded = VALUES(founded), flagship = VALUES(flagship), logo = VALUES(logo), '
                    . 'position = VALUES(position), is_published = VALUES(is_published)'
                );
                $stmt->execute([
                    $slug, $name, str_val($body['line'] ?? ''), str_val($body['about'] ?? ''),
                    str_val($body['founded'] ?? ''), str_val($body['flagship'] ?? ''), str_val($body['logo'] ?? ''),
                    int_val($body['position'] ?? 0), array_key_exists('isPublished', $body) ? ($body['isPublished'] ? 1 : 0) : 1,
                ]);
            } catch (Throwable $e) {
                json_error('Could not save brand.', 500);
            }
            $after = null;
            foreach (list_brands_admin() as $b) {
                if ($b['slug'] === $slug) {
                    $after = $b;
                    break;
                }
            }
            audit_log($username, $before ? 'brand.update' : 'brand.create', 'brand', $slug, $before, $after);
            json_out(['ok' => true, 'brands' => list_brands_admin()]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'brands') {
        $username = require_admin();
        $slug = rawurldecode($segments[2]);
        if ($method === 'PATCH') {
            require_permission($username, 'brands.edit');
            $body = read_body();
            $body['slug'] = $slug;
            $current = null;
            foreach (list_brands_admin() as $b) {
                if ($b['slug'] === $slug) {
                    $current = $b;
                    break;
                }
            }
            if (!$current) {
                json_error('Brand not found.', 404);
            }
            db()->prepare(
                'UPDATE brands SET name = ?, line = ?, about = ?, founded = ?, flagship = ?, logo = ?, position = ?, is_published = ? WHERE slug = ?'
            )->execute([
                str_val($body['name'] ?? '', $current['name']),
                str_val($body['line'] ?? '', $current['line']),
                str_val($body['about'] ?? '', $current['about']),
                str_val($body['founded'] ?? '', $current['founded']),
                str_val($body['flagship'] ?? '', $current['flagship']),
                str_val($body['logo'] ?? '', $current['logo']),
                array_key_exists('position', $body) ? int_val($body['position'], 0) : $current['position'],
                array_key_exists('isPublished', $body) ? ($body['isPublished'] ? 1 : 0) : ($current['isPublished'] ? 1 : 0),
                $slug,
            ]);
            $after = null;
            foreach (list_brands_admin() as $b) {
                if ($b['slug'] === $slug) {
                    $after = $b;
                    break;
                }
            }
            audit_log($username, 'brand.update', 'brand', $slug, $current, $after);
            json_out(['ok' => true, 'brands' => list_brands_admin()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'brands.delete');
            $before = null;
            foreach (list_brands_admin() as $b) {
                if ($b['slug'] === $slug) {
                    $before = $b;
                    break;
                }
            }
            if (!delete_brand($slug)) {
                json_error('Brand not found.', 404);
            }
            audit_log($username, 'brand.delete', 'brand', $slug, $before, null);
            json_out(['ok' => true, 'brands' => list_brands_admin()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin coupons --------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'coupons') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'coupons.view');
            json_out(['coupons' => list_coupons()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'coupons.edit');
            $saved = save_coupon(read_body());
            audit_log($username, 'coupon.save', 'coupon', (string)($saved['id'] ?? ''), null, $saved);
            json_out(['ok' => true, 'coupon' => $saved, 'coupons' => list_coupons()]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'coupons') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($method === 'PATCH') {
            require_permission($username, 'coupons.edit');
            $body = read_body();
            $body['id'] = $id;
            $before = null;
            foreach (list_coupons() as $c) {
                if ((int)$c['id'] === $id) {
                    $before = $c;
                    break;
                }
            }
            $saved = save_coupon($body);
            audit_log($username, 'coupon.update', 'coupon', (string)$id, $before, $saved);
            json_out(['ok' => true, 'coupon' => $saved, 'coupons' => list_coupons()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'coupons.delete');
            if (!delete_coupon($id)) {
                json_error('Coupon not found.', 404);
            }
            audit_log($username, 'coupon.delete', 'coupon', (string)$id, null, null);
            json_out(['ok' => true, 'coupons' => list_coupons()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------- admin leads ---------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'leads') {
        $username = require_admin();
        require_permission($username, 'leads.view');
        if ($method === 'GET') {
            $leads = list_leads();
            json_out(['leads' => $leads, 'counts' => ['total' => count($leads), 'new' => count(array_filter($leads, fn($l) => $l['status'] === 'new'))]]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'leads') {
        $username = require_admin();
        $id = int_val($segments[2], 0);
        if ($method === 'PATCH') {
            require_permission($username, 'leads.edit');
            $before = null;
            foreach (list_leads() as $l) {
                if ((int)$l['id'] === $id) {
                    $before = $l;
                    break;
                }
            }
            $lead = update_lead($id, read_body());
            audit_log($username, 'lead.update', 'lead', (string)$id, $before, $lead);
            json_out(['ok' => true, 'lead' => $lead, 'leads' => list_leads()]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'leads.delete');
            if (!delete_lead($id)) {
                json_error('Lead not found.', 404);
            }
            audit_log($username, 'lead.delete', 'lead', (string)$id, null, null);
            json_out(['ok' => true, 'leads' => list_leads()]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin settings -------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'settings') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'settings.view');
            json_out(['settings' => list_settings_admin()]);
        }
        if ($method === 'POST' || $method === 'PATCH') {
            require_permission($username, 'settings.edit');
            $before = list_settings_admin();
            $saved = save_settings(read_body(), $username);
            audit_log($username, 'settings.update', 'settings', 'all', $before, $saved);
            json_out(['ok' => true, 'settings' => $saved]);
        }
        json_error('Method not allowed.', 405);
    }

    /* ------------------------------ admin users ----------------------------- */
    if (count($segments) === 2 && $segments[0] === 'admin' && $segments[1] === 'users') {
        $username = require_admin();
        if ($method === 'GET') {
            require_permission($username, 'customers.view');
            json_out(['users' => list_users()]);
        }
        if ($method === 'POST') {
            require_permission($username, 'customers.edit');
            $user = create_user(read_body());
            audit_log($username, 'customer.create', 'user', (string)($user['id'] ?? ''), null, $user);
            json_out(['user' => $user], 201);
        }
        json_error('Method not allowed.', 405);
    }

    if (count($segments) === 3 && $segments[0] === 'admin' && $segments[1] === 'users') {
        $username = require_admin();
        if (!preg_match('/^\d+$/', $segments[2]) || (int)$segments[2] <= 0) {
            json_error('Invalid user id.', 400);
        }
        $id = (int)$segments[2];
        if ($method === 'PATCH') {
            require_permission($username, 'customers.edit');
            $before = null;
            foreach (list_users() as $u) {
                if ((int)$u['id'] === $id) {
                    $before = $u;
                    break;
                }
            }
            $user = update_user($id, read_body());
            if (!$user) {
                json_error('User not found.', 404);
            }
            audit_log($username, 'customer.update', 'user', (string)$id, $before, $user);
            json_out(['user' => $user]);
        }
        if ($method === 'DELETE') {
            require_permission($username, 'customers.delete');
            if (!delete_user($id)) {
                json_error('User not found.', 404);
            }
            audit_log($username, 'customer.delete', 'user', (string)$id, null, null);
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }

    /* --------------------------- public order status ------------------------ */
    if (count($segments) === 1 && $segments[0] === 'order-status') {
        if ($method !== 'GET' && $method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        $input = $method === 'GET' ? $_GET : read_body();
        $reference = strtoupper(trim(str_val($input['reference'] ?? '')));
        $email = trim(str_val($input['email'] ?? ''));
        if ($reference === '' || $email === '') {
            json_error('Enter your order number and email address.', 400);
        }
        $order = public_order_status($reference, $email);
        if ($order === null) {
            json_error('No order found for that order number and email.', 404);
        }
        json_out(['ok' => true, 'order' => $order]);
    }

    /* ------------------------------ public catalog -------------------------- */
    if (count($segments) === 1 && $segments[0] === 'catalog') {
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        json_out(catalog_payload());
    }

    /* -------------------------------- public leads -------------------------- */
    if (count($segments) === 1 && $segments[0] === 'leads') {
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        json_out(create_lead(read_body()));
    }

    /* ------------------------------- customer auth -------------------------- */
    if (count($segments) === 2 && $segments[0] === 'customer' && $segments[1] === 'register') {
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        json_out(register_customer(read_body()));
    }
    if (count($segments) === 2 && $segments[0] === 'customer' && $segments[1] === 'login') {
        if ($method === 'POST') {
            json_out(login_customer(read_body()));
        }
        if ($method === 'DELETE') {
            delete_customer_session(customer_token_from_request());
            json_out(['ok' => true]);
        }
        json_error('Method not allowed.', 405);
    }
    if (count($segments) === 2 && $segments[0] === 'customer' && $segments[1] === 'me') {
        $user = require_customer();
        json_out(['ok' => true, 'user' => $user]);
    }
    if (count($segments) === 2 && $segments[0] === 'customer' && $segments[1] === 'orders') {
        $user = require_customer();
        $stmt = db()->prepare('SELECT * FROM orders WHERE customer_email = ? ORDER BY created_at DESC, id DESC LIMIT 50');
        $stmt->execute([$user['email']]);
        $orders = [];
        foreach ($stmt->fetchAll() as $row) {
            $orders[] = [
                'reference' => str_val($row['reference'] ?? ''),
                'status' => str_val($row['status'] ?? 'pending'),
                'paymentStatus' => str_val($row['payment_status'] ?? 'unpaid'),
                'totalCents' => (int)($row['total_cents'] ?? 0),
                'createdAt' => str_val($row['created_at'] ?? ''),
            ];
        }
        json_out(['orders' => $orders]);
    }

    /* -------------------------------- checkout ------------------------------ */
    if (count($segments) === 2 && $segments[0] === 'checkout' && $segments[1] === 'config') {
        if ($method !== 'GET') {
            json_error('Method not allowed.', 405);
        }
        json_out(checkout_config());
    }
    if (count($segments) === 2 && $segments[0] === 'checkout' && $segments[1] === 'bank-transfer') {
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        $raw = read_body();
        $priced = price_checkout($raw);
        $recorded = record_checkout_order($raw, $priced, 'bank-transfer', 'pending', '', optional_customer_id());
        json_out([
            'ok' => true,
            'reference' => $recorded['reference'],
            'orderId' => $recorded['reference'],
            'amount' => $recorded['amount'],
            'status' => 'pending',
        ]);
    }
    if (count($segments) === 3 && $segments[0] === 'checkout' && $segments[1] === 'paypal' && $segments[2] === 'create') {
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        $raw = read_body();
        $priced = price_checkout($raw);
        $amountValue = number_format($priced['totalCents'] / 100, 2, '.', '');
        $pp = paypal_config();
        if (!$pp['configured']) {
            // Demo: return a synthetic PayPal order id. The order row is only
            // written on capture so a created-but-abandoned payment never leaves a
            // duplicate/ghost order behind.
            $orderId = 'DEMO-ORD-' . strtoupper(bin2hex(random_bytes(5)));
            json_out([
                'demo' => true,
                'orderId' => $orderId,
                'amount' => ['currency' => 'USD', 'value' => $amountValue],
                'status' => 'CREATED',
                'lines' => $priced['lines'],
            ]);
        }
        $token = paypal_access_token();
        if (!$token) {
            json_error('Could not create order.', 500);
        }
        $reference = strtoupper(trim(str_val($raw['reference'] ?? '')));
        if (!preg_match('/^O2G-\d{4}-[A-Z0-9]{6}$/', $reference)) {
            $reference = 'O2G-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(3)));
        }
        $items = [];
        foreach ($priced['lines'] as $line) {
            $items[] = [
                'name' => mb_substr((string)$line['name'], 0, 127),
                'quantity' => (string)$line['qty'],
                'unit_amount' => ['currency_code' => 'USD', 'value' => number_format($line['unitPriceCents'] / 100, 2, '.', '')],
                'category' => 'PHYSICAL_GOODS',
            ];
        }
        $breakdown = [
            'item_total' => ['currency_code' => 'USD', 'value' => number_format($priced['subtotalCents'] / 100, 2, '.', '')],
            'shipping' => ['currency_code' => 'USD', 'value' => number_format($priced['shippingCents'] / 100, 2, '.', '')],
        ];
        if ($priced['discountCents'] > 0) {
            $breakdown['discount'] = ['currency_code' => 'USD', 'value' => number_format($priced['discountCents'] / 100, 2, '.', '')];
        }
        [$status, $data] = o2go_http(
            'POST',
            $pp['base'] . '/v2/checkout/orders',
            [
                'Authorization: Bearer ' . $token,
                'Content-Type: application/json',
            ],
            json_encode([
                'intent' => 'AUTHORIZE',
                'purchase_units' => [[
                    'custom_id' => $reference,
                    'amount' => [
                        'currency_code' => 'USD',
                        'value' => $amountValue,
                        'breakdown' => $breakdown,
                    ],
                    'items' => $items,
                ]],
            ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)
        );
        if ($status < 200 || $status >= 300 || empty($data['id'])) {
            json_error('Could not create order.', 500);
        }
        json_out([
            'demo' => false,
            'orderId' => (string)$data['id'],
            'amount' => ['currency' => 'USD', 'value' => $amountValue],
            'status' => str_val($data['status'] ?? 'CREATED'),
            'reference' => $reference,
            'lines' => $priced['lines'],
        ]);
    }
    if (count($segments) === 3 && $segments[0] === 'checkout' && $segments[1] === 'paypal' && $segments[2] === 'capture') {
        if ($method !== 'POST') {
            json_error('Method not allowed.', 405);
        }
        $body = read_body();
        $orderId = trim(str_val($body['orderId'] ?? ''));
        $payload = isset($body['payload']) && is_array($body['payload']) ? $body['payload'] : [];
        $pp = paypal_config();
        if (!$pp['configured']) {
            if ($orderId === '' || strpos($orderId, 'DEMO-ORD-') !== 0) {
                json_error('Unknown order id.', 400, ['fields' => ['orderId' => 'Unknown order id.']]);
            }
            $captureId = 'DEMO-CAP-' . strtoupper(bin2hex(random_bytes(5)));
            $priced = price_checkout($payload);
            $recorded = record_checkout_order($payload, $priced, str_val($payload['paymentMethod'] ?? 'card-credit'), 'paid', $captureId, optional_customer_id());
            json_out([
                'demo' => true,
                'status' => 'COMPLETED',
                'orderId' => $orderId,
                'reference' => $recorded['reference'],
                'captureId' => $captureId,
                'amount' => $recorded['amount'],
            ]);
        }
        if ($orderId === '') {
            json_error('Unknown order id.', 400, ['fields' => ['orderId' => 'Unknown order id.']]);
        }
        $priced = price_checkout($payload);
        $paymentMethod = str_val($payload['paymentMethod'] ?? 'card-credit');
        $token = paypal_access_token();
        if (!$token) {
            record_checkout_order($payload, $priced, $paymentMethod, 'failed', $orderId, optional_customer_id());
            json_error('Could not capture order.', 500);
        }
        [$status, $data] = o2go_http(
            'POST',
            $pp['base'] . '/v2/checkout/orders/' . rawurlencode($orderId) . '/authorize',
            [
                'Authorization: Bearer ' . $token,
                'Content-Type: application/json',
            ],
            '{}'
        );
        $authId = str_val($data['purchase_units'][0]['payments']['authorizations'][0]['id'] ?? '');
        $orderStatus = str_val($data['status'] ?? '');
        if ($status < 200 || $status >= 300 || ($authId === '' && $orderStatus !== 'COMPLETED')) {
            record_checkout_order($payload, $priced, $paymentMethod, 'failed', $orderId, optional_customer_id());
            json_error('Could not capture order.', 500);
        }
        $recorded = record_checkout_order($payload, $priced, $paymentMethod, 'paid', $orderId, optional_customer_id());
        json_out([
            'demo' => false,
            'status' => 'COMPLETED',
            'orderId' => $orderId,
            'reference' => $recorded['reference'],
            'captureId' => $authId,
            'amount' => $recorded['amount'],
        ]);
    }

    json_error('Not found.', 404);
} catch (Throwable $e) {
    json_error('Server error.', 500);
}
