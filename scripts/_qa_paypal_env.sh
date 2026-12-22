cd /home/u666556624/domains/o2gohub.com && ls -la *.php 2>/dev/null; echo ---; php -r '
$f = "/home/u666556624/domains/o2gohub.com/o2go-api-config.php";
if (!file_exists($f)) { echo "NO_CONFIG_UP\n"; exit(0); }
$cfg = include $f;
echo "paypal_env=" . (($cfg["paypal_env"] ?? "") === "" ? "(empty)" : $cfg["paypal_env"]) . "\n";
$id = (string)($cfg["paypal_client_id"] ?? "");
echo "paypal_client_id=" . (strlen($id) ? substr($id, 0, 8) . "...(len " . strlen($id) . ")" : "(empty)") . "\n";
echo "paypal_secret=" . (strlen((string)($cfg["paypal_client_secret"] ?? "")) ? "SET" : "(empty)") . "\n";
'
