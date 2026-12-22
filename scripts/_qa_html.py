import urllib.request, re
html = urllib.request.urlopen("https://o2gohub.com/need-help", timeout=30).read().decode("utf-8", "replace")
print("LEN", len(html))
for m in re.findall(r'src="([^"]+\.js)"', html):
    print("SRC", m)
for m in re.findall(r'href="([^"]+\.css)"', html):
    print("CSS", m)
idx = html.find("need-help-")
print("HAS_FORM_MARKUP", idx >= 0)
