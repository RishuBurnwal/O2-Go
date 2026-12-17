<?php
declare(strict_types=1);

// Password-gated rebuild endpoint for the O2 Go static site.
// On a correct password it runs the server-side build+publish script.

$cfg = require '/home/u666556624/o2go-deploy/config.php';

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');

function esc(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
}

function grab(string $out, string $key): string
{
    return preg_match('/^' . preg_quote($key, '/') . '=(.*)$/m', $out, $m) ? trim($m[1]) : '';
}

$message = '';
$output = '';
$ok = null;
$info = [];
$deployDir = $cfg['deploy_dir'];
$stampFile = $deployDir . '/last_deploy.txt';
$stateFile = $deployDir . '/state.json';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    $password = (string)($_POST['password'] ?? '');
    $clearCache = !empty($_POST['clear_cache']);

    if (!password_verify($password, $cfg['password_hash'])) {
        http_response_code(401);
        $message = 'Wrong password.';
    } else {
        $now = time();
        $last = (int)@file_get_contents($stampFile);
        $wait = 20 - ($now - $last);
        if ($last > 0 && $wait > 0) {
            $message = 'Please wait ' . $wait . 's before rebuilding again.';
        } else {
            @file_put_contents($stampFile, (string)$now, LOCK_EX);
            set_time_limit(900);

            $env = getenv();
            $env['CLEAR_CACHE'] = $clearCache ? '1' : '0';

            $desc = [1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
            $proc = @proc_open(
                ['/bin/bash', $cfg['deploy_script']],
                $desc,
                $pipes,
                $cfg['public_html'],
                $env
            );
            if (is_resource($proc)) {
                $out = stream_get_contents($pipes[1]);
                fclose($pipes[1]);
                $err = stream_get_contents($pipes[2]);
                fclose($pipes[2]);
                $code = proc_close($proc);
                $output = trim($out . ($err !== '' ? "\n--- stderr ---\n" . $err : ''));

                $info = [
                    'commit_short'   => grab($out, 'commit_short'),
                    'commit_subject' => grab($out, 'commit_subject'),
                    'commit_date'    => grab($out, 'commit_date'),
                    'remote_latest'  => grab($out, 'remote_latest'),
                    'matches_remote' => grab($out, 'matches_remote'),
                    'cache_cleared'  => grab($out, 'cache_cleared'),
                    'fetch_failed'   => grab($out, 'FETCH_FAILED'),
                ];
                $ok = ($code === 0 && str_contains($out, 'DEPLOY_OK'));
                $message = $ok
                    ? 'Build complete — website is live.'
                    : 'Deploy finished with errors (see log below).';

                @file_put_contents(
                    $stateFile,
                    json_encode([
                        'time' => $now,
                        'ok' => $ok,
                        'code' => $code,
                        'clear_cache' => $clearCache,
                        'commit' => $info['commit_short'],
                        'matches_remote' => $info['matches_remote'],
                    ], JSON_PRETTY_PRINT),
                    LOCK_EX
                );
            } else {
                $message = 'Could not start the deploy process on the server.';
            }
        }
    }
}

$lastState = [];
if (is_file($stateFile)) {
    $decoded = json_decode((string)@file_get_contents($stateFile), true);
    if (is_array($decoded)) {
        $lastState = $decoded;
    }
}
?>
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>O2 Go · Rebuild</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
         font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
         background: #f4f7fb; color: #14283f; padding: 24px; }
  .card { width: 100%; max-width: 620px; background: #fff; border-radius: 16px;
          box-shadow: 0 10px 40px rgba(16, 32, 56, .12); padding: 28px; }
  h1 { margin: 0 0 4px; font-size: 1.4rem; }
  p.sub { margin: 0 0 20px; color: #5a6b82; font-size: .92rem; }
  label.lbl { display: block; font-weight: 600; font-size: .85rem; margin-bottom: 6px; }
  input[type=password] { width: 100%; padding: 12px 14px; font-size: 1rem;
          border: 1px solid #cfd9e6; border-radius: 10px; outline: none; }
  input[type=password]:focus { border-color: #1f7ae0; box-shadow: 0 0 0 3px rgba(31,122,224,.15); }
  .check { display: flex; gap: 10px; align-items: flex-start; margin-top: 14px;
           font-size: .88rem; color: #33465e; cursor: pointer; }
  .check input { margin-top: 3px; }
  button { margin-top: 18px; width: 100%; padding: 13px 16px; font-size: 1rem;
           font-weight: 700; color: #fff; background: #0e5fd8; border: 0;
           border-radius: 10px; cursor: pointer; }
  button:hover { background: #0b4fac; }
  .msg { margin-top: 18px; padding: 12px 14px; border-radius: 10px; font-weight: 600; font-size: .92rem; }
  .ok { background: #e7f7ed; color: #10733a; }
  .err { background: #fdecec; color: #a11b1b; }
  .info { background: #eef3fb; color: #20456f; }
  .facts { margin-top: 16px; border: 1px solid #e2e9f2; border-radius: 10px; overflow: hidden; }
  .facts div { display: flex; gap: 10px; padding: 9px 12px; font-size: .84rem; border-bottom: 1px solid #eef2f7; }
  .facts div:last-child { border-bottom: 0; }
  .facts b { min-width: 130px; color: #566a85; font-weight: 600; }
  .facts code { font-family: ui-monospace, Menlo, Consolas, monospace; }
  .pill { display: inline-block; padding: 1px 8px; border-radius: 999px; font-weight: 700; font-size: .78rem; }
  .pill.yes { background: #e7f7ed; color: #10733a; }
  .pill.no { background: #fdecec; color: #a11b1b; }
  pre { margin-top: 14px; background: #0f1b2a; color: #d7e3f1; padding: 14px;
        border-radius: 10px; font-size: .78rem; line-height: 1.5; overflow: auto;
        max-height: 320px; white-space: pre-wrap; word-break: break-word; }
  details summary { cursor: pointer; margin-top: 10px; font-size: .82rem; color: #566a85; }
  .meta { margin-top: 16px; font-size: .78rem; color: #6b7c93; }
</style>
</head>
<body>
  <main class="card">
    <h1>O2 Go · Site Rebuild</h1>
    <p class="sub">Pulls the latest GitHub <code>main</code>, builds it, and publishes the live site.</p>
    <form method="post" autocomplete="off">
      <label class="lbl" for="password">Password</label>
      <input id="password" name="password" type="password" required autofocus>

      <label class="check">
        <input type="checkbox" name="clear_cache" value="1">
        <span>Clear cache before build <small>(removes build caches: <code>dist</code>, <code>.tanstack</code>, <code>node_modules/.vite</code>)</small></span>
      </label>

      <button type="submit">Rebuild &amp; Go Live</button>
    </form>

    <?php if ($message !== ''): ?>
      <div class="msg <?= $ok === true ? 'ok' : ($ok === false ? 'err' : 'info') ?>">
        <?= esc($message) ?>
      </div>
    <?php endif; ?>

    <?php if (!empty($info['commit_short'])): ?>
      <div class="facts">
        <div><b>Commit</b> <code><?= esc($info['commit_short']) ?></code>&nbsp; <?= esc($info['commit_subject']) ?></div>
        <div><b>Commit date</b> <?= esc($info['commit_date']) ?></div>
        <div><b>Latest on GitHub</b> <?= esc($info['remote_latest']) ?></div>
        <div><b>Matches GitHub?</b>
          <?php if ($info['matches_remote'] === 'yes'): ?>
            <span class="pill yes">YES</span>
          <?php else: ?>
            <span class="pill no">NO</span>
          <?php endif; ?>
        </div>
        <?php if ($info['cache_cleared'] === 'yes'): ?>
          <div><b>Cache</b> cleared</div>
        <?php endif; ?>
        <?php if ($info['fetch_failed'] !== ''): ?>
          <div><b>Fetch note</b> <?= esc($info['fetch_failed']) ?></div>
        <?php endif; ?>
      </div>
    <?php endif; ?>

    <?php if ($output !== ''): ?>
      <details open>
        <summary>Build log</summary>
        <pre><?= esc($output) ?></pre>
      </details>
    <?php endif; ?>

    <?php if (!empty($lastState['time'])): ?>
      <p class="meta">
        Last run: <?= esc(date('Y-m-d H:i:s', (int)$lastState['time'])) ?>
        · <?= !empty($lastState['ok']) ? 'success' : 'failed' ?>
        <?= !empty($lastState['commit']) ? ' · commit ' . esc((string)$lastState['commit']) : '' ?>
        <?= !empty($lastState['clear_cache']) ? ' · cache cleared' : '' ?>
      </p>
    <?php endif; ?>
  </main>
</body>
</html>