import socket, sys
from _db_env import db_config

DB = db_config()
s = socket.create_connection((DB["host"], DB["port"]), timeout=15)
data = s.recv(64)
print("connected, banner bytes:", len(data), data[:16])
s.close()
