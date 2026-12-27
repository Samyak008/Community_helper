import json,subprocess,sys
from pathlib import Path
root=Path(sys.argv[2] if len(sys.argv)>2 else 'media/social')
campaign=Path(sys.argv[1])
settings=json.loads((campaign/'social.json').read_text(encoding='utf-8-sig'))
cuts=json.loads((campaign/'cut.json').read_text(encoding='utf-8-sig'))
sources=json.loads((root/'credits.json').read_text())
out=campaign/'social-review.mp4'
cmd=['ffmpeg','-y','-loglevel','error','-filter_complex_threads','3']
filters=[]
used=[]
def label(text,y,size,color='white',face='arialbd'):
    return f"drawtext=fontfile='C\\:/Windows/Fonts/{face}.ttf':text='{text}':fontsize={size}:fontcolor={color}:x=66:y={y}"
for i,(sec,key,offset,first,second) in enumerate(cuts):
    entry=next(o for o in sources if o['file'].split('.')[0]==key)
    used.append(dict(start=sum(c[0] for c in cuts[:i]),**entry))
    path=root/entry['file']
    if path.suffix=='.mp4':
        cmd+=['-ss',str(offset),'-t',str(sec),'-i',str(path)]
        motion='fps=30,scale=1080:1180:force_original_aspect_ratio=increase,crop=1080:1180'
    else:
        cmd+=['-i',str(path)]
        motion=f"scale=2160:2360:force_original_aspect_ratio=increase,crop=2160:2360,zoompan=z='1+0.07*on/{sec*30}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d={sec*30}:s=1080x1180:fps=30"
    line=[motion,'setsar=1','format=yuv420p',f'trim=end_frame={sec*30}','setpts=PTS-STARTPTS','pad=1080:1920:0:0:color=0x090b11','drawbox=x=0:y=1170:w=1080:h=10:color=0xcaff42:t=fill','drawbox=x=62:y=173:w=450:h=68:color=black@0.8:t=fill',label(settings['archive'],188,35,'0xcaff42','consolab'),label(first,1240,min(118,int(1420/len(first)))),label(second,1385,min(110,int(1510/len(second))),'0xcaff42'),label(settings['community'],1620,44,'white','arial')]
    filters.append(f'[{i}:v]'+','.join(line)+f'[s{i}]')
n=len(cuts)
duration=sum(c[0] for c in cuts)
filters.append(''.join(f'[s{i}]' for i in range(n))+f'concat=n={n}:v=1:a=0[v]')
script=campaign/'timeline.ffscript'
script.write_text(';\n'.join(filters))
(campaign/'credits.json').write_text(json.dumps(used,indent=2))
audio=Path(settings.get('soundtrack',''))
if audio.is_file():
    cmd+=['-i',str(audio)]
cmd+=['-/filter_complex',str(script),'-map','[v]']
if audio.is_file():
    cmd+=['-map',f'{n}:a','-af',f'afade=t=out:st={duration-1}:d=1']
cmd+=['-c:v','libx264','-threads','5','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart','-t',str(duration),str(out)]
subprocess.run(cmd,check=True)

