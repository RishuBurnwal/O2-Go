"""List PayPal sandbox accounts via the sandbox broker API using the configured sandbox client credentials."""
import json, sys, urllib.request, urllib.error, base64

sys.path.insert(0, "scripts")
from _add_paypal_cfg import *  # noqa  (not present; fallback below)
