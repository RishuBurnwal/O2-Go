<?php
$f = '/home/u666556624/domains/o2gohub.com/public_html/api/o2go-api-config.php';
if (!file_exists($f)) { echo "NO_CONFIG\n"; exit(0); }
$cfg = include $f;
if (!is_array($cfg)) { echo "CONFIG_NOT_ARRAY\n"; exit(0); }
foreach (['paypal_env', 'paypal_client_id'] as $k) {
  $v = (string)($cfg[$k] ?? '');
  if ($k === 'paypal_client_id') { echo $k . '=' . (strlen($v) ? substr($v, 0, 8) . '...(len ' . strlen($v) . ')' : '(empty)') . "\n"; }
  else { echo $k . '=' . ($v === '' ? '(empty)' : $v) . "\n"; }
}
echo 'paypal_secret=' . (strlen((string)($cfg['paypal_client_secret'] ?? '')) ? 'SET' : '(empty)') . "\n";
