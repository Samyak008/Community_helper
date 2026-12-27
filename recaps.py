from studio import fetch
import json,concurrent.futures
from pathlib import Path
links="""yashrajnayak_codex-openai-bengaluru-activity-7468884850310275072-Xghh
yashrajnayak_codex-openai-community-activity-7445105578420596736-s9zU
arnav-choudhary07_codexblr-codex-openai-activity-7501475021261832192-bGrY
vijaykumargowdakk_codexblr-openai-buildweek-activity-7485323854412767232-s7k_
akash-hg-3b3379330_openai-codex-bengalurutechweek-activity-7501349110742999041-FuC9""".splitlines()
def scan(slug):
 url='https://www.linkedin.com/posts/'+slug
 try:
  result=json.loads(fetch(url,True)[1])
  print(slug[:12],len(result),[x.split('?')[0][:64] for x in result[:3]])
  return dict(source=url,links=[x for x in result if 'feedshare' in x or 'image-shrink' in x])
 except Exception as e: print(str(e));return dict(source=url,links=[])
with concurrent.futures.ThreadPoolExecutor(2) as pool:
 Path('bengaluru/recaps.json').write_text(json.dumps(list(pool.map(scan,links)),indent=2))
