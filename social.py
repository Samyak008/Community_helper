import studio,json,concurrent.futures,hashlib,io
from pathlib import Path
from PIL import Image,ImageDraw,ImageOps
base=Path('media/social')
base.mkdir(exist_ok=True)
from discovery import discover
import argparse
def save(item):
 key,url,link=item
 try:
  kind,data=studio.fetch(link,False)
  ext=kind.split('/')[1]
  (base/(key+'.'+ext)).write_bytes(data)
  return dict(file=key+'.'+ext,post=url,sha256=hashlib.sha256(data).hexdigest(),permission='unverified')
 except Exception as e:print(key,e)
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('--community',default='Codex')
 parser.add_argument('--city',default='Bengaluru')
 parser.add_argument('--saved-only',action='store_true')
 parser.add_argument('--posts',type=Path)
 parser.add_argument('--output',default='media/discovered',type=Path)
 args=parser.parse_args()
 base=args.output
 base.mkdir(exist_ok=True,parents=True)
 result=discover(args.community,args.city,args.posts.read_text() if args.posts else "",not args.saved_only)
 print(result['provider'],len(result['posts']),'posts',result['errors'])
 items=[(f"{i}-{j}",post["post"],link) for i,post in enumerate(result['posts']) for j,link in enumerate(post["media"])]
 if not items:raise SystemExit("No public attachments found.")
 with concurrent.futures.ThreadPoolExecutor(4) as pool:
  results=[x for x in pool.map(save,items[:50]) if x]
 if not results:raise SystemExit("No accessible files.")
 (base/'credits.json').write_text(json.dumps(results,indent=2))
 out=Image.new('RGB',(800,165*((len(results)+3)//4)))
 for i,row in enumerate(results):
  x,y=i%4*200,i//4*165
  if not row['file'].endswith('mp4'):
   im=Image.open(base/row['file'])
   out.paste(ImageOps.contain(im,(198,140)),(x,y))
  ImageDraw.Draw(out).text((x,y+140),row['file'])
 out.save(base/'contact.jpg',quality=92)
 print(len(results))
