cd /home/u666556624/domains/o2gohub.com && php -r '
$cfg = include "o2go-api-config.php";
$pdo = new PDO("mysql:host=".$cfg["db_host"].";port=".($cfg["db_port"]??3306).";dbname=".$cfg["db_name"].";charset=utf8mb4", $cfg["db_user"], $cfg["db_pass"], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$rows = $pdo->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
echo "TABLE_COUNT=" . count($rows) . "\n";
echo "TABLES=" . implode(",", $rows) . "\n";
foreach ($rows as $t) {
  $c = $pdo->query("SELECT COUNT(*) FROM `$t`")->fetchColumn();
  echo "CNT $t=$c\n";
}
echo "MYSQL=" . $pdo->query("SELECT VERSION()")->fetchColumn() . "\n";
' 2>&1