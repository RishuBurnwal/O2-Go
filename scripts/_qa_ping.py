import urllib.request, time
for attempt in range(3):
    try:
        t=time.time()
        r=urllib.request.urlopen("https://o2gohub.com/", timeout=25)
        print("UP", r.status, len(r.read()), round(time.time()-t,2),"s")
        break
    except Exception as e:
        print("ERR", attempt, str(e)[:120])
        time.sleep(3)
