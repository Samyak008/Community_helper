import json,sys,concurrent.futures,io
from pathlib import Path
from studio import fetch
from PIL import Image, ImageOps, ImageDraw
dest=Path("media")
dest.mkdir(exist_ok=True)
rows=json.loads(Path("bengaluru/sources.inventory.json").read_text())
rows+=json.loads(Path("bengaluru/recaps.json").read_text())
urls=list(dict.fromkeys(link for row in rows for link in row['links'] if 'width=32,' not in link and 'discovery/' not in link))
def get(item):
 i,url=item
 try:
  prior=next(dest.glob(f"{i}.*"),None)
  data=prior.read_bytes() if prior else fetch(url,False)[1]
  im=Image.open(io.BytesIO(data))
  print(i,im.size)
  (dest/f'{i}.{im.format.lower()}').write_bytes(data)
  return ImageOps.contain(im.convert('RGB'),(240,150))
 except Exception as e:print(i,str(e));return None
out=Image.new('RGB',(720,180*((len(urls)+2)//3)))
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 for i,im in enumerate(pool.map(get,enumerate(urls))):
  x,y=i%3*240,i//3*180
  if im:out.paste(im,(x,y))
  ImageDraw.Draw(out).text((x,y+150),str(i))
out.save(dest/'contact.jpg')
(dest/'sources.json').write_text(json.dumps(urls,indent=2))

