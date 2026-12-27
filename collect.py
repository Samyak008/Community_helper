import json, concurrent.futures, pathlib, sys
from studio import fetch

def scan(event):
    date, name, link = event
    record = dict(date=date, name=name, source=link, reuse="unverified")
    try:
        gallery = fetch(link,True,metadata=True)
        record["links"] = list(gallery.links)
        record["start"] = gallery.start
        print(name,gallery.start)
    except Exception as e:
        record["error"] = str(e)
    print(name, date, len(record.get("links", [])), record.get("error",""))
    return record

if __name__=="__main__":
    path=pathlib.Path(sys.argv[1])
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        results=list(pool.map(scan,json.loads(path.read_text(encoding="utf-8-sig"))))
    path.with_suffix(".inventory.json").write_text(json.dumps(results,indent=2),encoding="utf8")
