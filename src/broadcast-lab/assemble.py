"""Generate self-contained clips for the curated first-party VOA Learning English extracts.
The full audio, alignment model and upstream web page are build inputs, never product assets.
"""
import hashlib,sys,subprocess,re,os,json,datetime,math
from pathlib import Path
import numpy as np
from ctc import decode
DEST=Path('../broadcast')
DEST.mkdir(exist_ok=True)
def bj(f):
 return json.loads(Path(f).read_text(encoding='utf8'))
def write(f,item):
 Path(f).write_text(json.dumps(item,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
def digest(f):
 return hashlib.sha256(Path(f).read_bytes()).hexdigest()
def cut(audio,start,end,output):
 # Keep the original MPEG frames. No synthesis, equalization or speed adjustments.
 cmd=['ffmpeg.exe','-loglevel','error','-nostdin','-y','-i',str(audio),'-ss',f'{start:.3f}','-t',f'{end-start:.3f}','-map','0:a:0','-c:a','copy','-map_metadata','-1','-vn',str(output)]
 subprocess.run(cmd,capture_output=True,timeout=60,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
def offset(source,clip,start):
 # The frame boundary and MP3 encoder delay move the decoded waveform by up to ~50ms.
 # Calculate the real offset on a speech window so that word seeking is consistent.
 base=max(0,int(start*16000)-8400)
 sample=clip[14400:14400+32000]
 sec=source[base+14400:base+14400+54000]
 corr=np.fft.irfft(np.fft.rfft(sec,131072)*np.conj(np.fft.rfft(sample,131072)),131072)[:21800]
 at=int(np.argmax(corr))
 quality=np.sum(sample*sec[at:at+len(sample)])/(np.linalg.norm(sample)*np.linalg.norm(sec[at:at+len(sample)])+1e-10)
 if quality<.85:raise ValueError(('weak correlation',quality))
 return (base+at)/16000
def select():
 data={}
 for text in Path('../broadcast-selections.txt').read_text(encoding='utf8').splitlines():
  if not text.strip() or text.startswith('#'):continue
  if text.startswith('@'):
   fid,art,en,zh,q,right,altA,altB,index,why=text[1:].split('|')
   if fid in data:raise ValueError('duplicate '+fid)
   data[fid]=cur={'cover':int(art),'title':en,'zh':zh,'quiz':[q,right,altA,altB,int(index),why],'lines':[]}
  else:
   n,cn=text.strip().split(' ',1)
   cur['lines'].append((int(n),cn))
 return data
def finalize(fid,s,src):
 lines=bj(fid+'.align.json')
 # This page credits the producers separately. The instructional narration
 # ends well before the third-party closing song. Never include that song.
 if fid=='5118778':
  assert src['authors'].startswith('Ibrahim Onefeko wrote this story.') and max(dict(s['lines']))<=20
  src={**src,'authors':'VOA Learning English. '+src['authors'].split(' The song at the end')[0]}
 if not src['authors'] or not re.search(r'VOA|Learning English|Voice of America',src['authors'],re.I):raise ValueError('Missing editorial source for '+fid)
 choices=dict(s['lines'])
 order=list(choices.keys())
 assert order==sorted(order) and len(order)==len(s['lines']) and len(order)>=3
 a,b=order[0],order[-1]
 assert b<len(lines)
 check=[]
 for j in order:
  r=lines[j]
  if r['match']<.79 or r['conf']<.59 or any(x[2]<.26 for x in r['ts']) or r['p'] in src['other']:check.append(j)
 def before(j):
  if j>0 and lines[j-1]['match']>.60:
   return min(.46,max(.035,(lines[j]['a']-lines[j-1]['b'])/112.0))
  return .41
 def after(j):
  if j+1<len(lines) and lines[j+1]['match']>.60:
   return min(.55,max(.055,(lines[j+1]['a']-lines[j]['b'])/104.0))
  return .48
 audio=Path(fid+'.mp3')
 first=max(0,lines[a]['a']/50-before(a)-.035)
 last=lines[b]['b']/50+after(b)+.025
 out=DEST/(fid+'.mp3')
 cache=Path(fid+'.cut.json')
 signature=[digest(audio),first,last]
 if cache.exists() and (existing:=bj(cache))['signature']==signature and out.exists() and digest(out)==existing['sha256']:
  zero,duration=existing['start'],existing['duration']
 else:
  cut(audio,first,last,out)
  sound=decode(out)
  original=decode(audio)
  zero=offset(original,sound,first)
  duration=int(len(sound)/16)
  assert abs(zero-first)<0.16
  if abs(len(sound)/16000-(last-first))>.18:raise ValueError('unusual timing '+fid)
  write(cache,dict(signature=signature,start=zero,duration=duration,sha256=digest(out)))
 def ms(n):
  return max(0,min(duration-1,round((n-zero)*1000)))
 tags=[];texts=[];captions=[];count=0;req=[]
 for i,j in enumerate(order):
  r=lines[j]
  begin=r['a']/50-min(.24,before(j))
  end=r['b']/50+min(.34,after(j))
  if i+1<len(order):
   nextStart=lines[order[i+1]]['a']/50
   nextTime=nextStart-min(.24,before(order[i+1]))
   end=min(end,nextTime)
   if nextStart-r['b']/50>3.55:req.append((j,round(nextStart-r['b']/50,1)))
  if (fid,j)==('7938144',13): end=106.72
  if (fid,j)==('6705484',36):begin=189.0;end=189.94
  w=[ms(t/50-.052) for t,_,_ in r['ts']]
  # A spoken IPA symbol may not correspond to an English word for the
  # acoustic aligner. Use audited onsets of the actual sounds instead.
  if (fid,j)==('7534132',20):w[10]=ms(113.69)
  if (fid,j)==('7534132',17):w[12]=ms(96.94)
  if (fid,j)==('6705484',36):w=[ms(189.08),ms(189.4)]
  if (fid,j)==('6705484',32):w[2:]=[ms(169.66),ms(169.9)]
  if (fid,j)==('6705484',34):w[6]=ms(178.03)
  if (fid,j)==('6705484',37):w[2]=ms(192.4)
  if (fid,j)==('6705484',39):w[2]=ms(202.65)
  if (fid,j)==('7897823',13):w[8:11]=[ms(t) for t in [65.25,66.32,67.26]]
  if not w or end-begin<.18:raise ValueError((fid,j,'short',end-begin,w))
  w=[max(ms(begin),min(ms(end)-2,x)) for x in w]
  if w!=sorted(w):raise ValueError((fid,j,'word-order',w))
  count+=len(w)
  line=r['s']
  if (fid,j)==('7938144',13):line='hit, heat'
  # The presenter clearly says the plural "chickens"; fix the page typo.
  if (fid,j)==('5118778',16):line=line.replace('your chicken before','your chickens before')+'”'
  joinPrev={'6705484':{32,37},'6904240':{30},'5226829':{30},'7553685':{16,21},'7902900':{27},'7652826':{13,18},'7980779':{9,17},'7710978':{18},'3769262':{3}}.get(fid,set())
  if j in joinPrev:
   texts[-1]+=' '+line
   captions[-1]+=choices[j]
   tags[-1][1]=ms(end);tags[-1].extend(w)
  else:
   texts.append(line);captions.append(choices[j]);tags.append([ms(begin),ms(end),*w])
  if j==s['quiz'][4]:answer=len(tags)-1
 if req:print('Gap audit',fid,req)
 q=list(s['quiz']);q[4]=answer
 meta=dict(story=src['title'],url=src['link'],media=src['audio'],date=src['date'],series=src['name'],by=src['authors'],start=round(zero,4),
  duration=duration,sha256=digest(out),bytes=out.stat().st_size,times=tags,cn=captions,quiz=q)
 result=dict(id='voa-'+fid,rev=1,theme=9,title=s['title'],zh=s['zh'],art=s['cover'],text='\n'.join(texts),radio=meta)
 print(fid,len(order),count,'words',round(duration/1000,2),'s',check,flush=True)
 return result
if __name__=='__main__':
 index={s['id']:s for s in bj('raw.json')}
 output=[]
 for fid,s in select().items():output.append(finalize(fid,s,index[fid]))
 write(DEST/'episodes.json',output)
 print('Total',len(output),sum(t['radio']['bytes'] for t in output),sum(len(t['radio']['times']) for t in output))
