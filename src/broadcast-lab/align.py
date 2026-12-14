# Use the known transcript to estimate phone boundaries; the transcript remains the original.
from pathlib import Path
import sys,itertools,math,json,re,unicodedata,time,difflib
import numpy as np
from ctc import VOCAB,LETTERS
def latin(s):
    return re.sub('[^A-Z]','',unicodedata.normalize('NFKD',s.upper()))
def align(y,chars):
    # State j has consumed j transcript characters. A state can take another
    # frame of the same sound or blank, or move on to the next new character.
    # Non-transcript intros, interjections and credit lines are allowed skips.
    n,m=len(y),len(chars)
    if m>6000 or n>51000 or m>n or n*m>260_000_000 or m<30:raise ValueError((n,m))
    code=np.array([0]+[VOCAB[c] for c in chars],np.int32)
    score=y-np.max(y,axis=1,keepdims=True)
    # Cap cost of an ambiguous character to handle hesitations and spelling differences.
    logp=score-np.log(np.exp(score).sum(1,keepdims=True))
    prob=np.exp(logp)
    keep=np.maximum(np.maximum(score[:,0],score[:,4]),-3.25)
    penalties=np.maximum(score,-8.5)
    moves=np.zeros((n,m+1),np.bool_)
    a=np.full(m+1,-1.e8,dtype=np.float32);a[0]=0
    final=np.empty(n,dtype=np.float32)
    for t in range(n):
        x=penalties[t,code]
        stay=a+np.maximum(keep[t],x-0.35)
        take=a[:-1]+x[1:]
        moves[t,1:]=take>stay[1:]
        a[0]=0
        np.maximum(stay[1:],take,out=a[1:])
        final[t]=a[m]
    j=m;frames=[];best=int(final.argmax())
    for t in range(best,-1,-1):
        if moves[t,j]:
            frames.append((int(t),round(float(prob[t,code[j]]),3)))
            j-=1
            if not j:break
    if j:raise ValueError("Alignment too short")
    frames.reverse()
    return frames
def score_utterance(line):
    spans=[w[0] for w in line['ts'] if w[0]>=0]
    return len(spans)
def process(f,lines):
    y=np.load(f)
    greedy=np.argmax(y,axis=1)
    timeline=[]
    for line in lines:
        line['chunks']=[latin(w) for w in line['words']]
        line['norm']=''.join(line['chunks'])
        line['first']=len(timeline)
        timeline.extend(line['norm'])
    frames=align(y,timeline)
    for s in lines:
        pos=s['first']
        ts=[]
        for w in s['chunks']:
            if w:
                section=frames[pos:pos+len(w)]
                c=np.mean([q for k,q in section])
                ts.append([section[0][0],section[-1][0],round(float(c),2)])
                pos+=len(w)
            else:ts.append([-1,-1,0])
        s['ts']=ts
        if pos>s['first']:
            a=frames[s['first']][0]
            b=frames[pos-1][0]
            tokens=''.join(LETTERS[t] for t,g in itertools.groupby(greedy[max(0,a-2):b+3]) if t>=4).replace('|',' ').strip()
            s['conf']=round(float(np.mean([q for k,q in frames[s['first']:pos]])),3)
            s['match']=round(difflib.SequenceMatcher(None,s['norm'],latin(tokens),autojunk=False).ratio(),3)
            s['greedy']=tokens
            s['a']=a;s['b']=b
        else:
            s.update(a=0,b=0,conf=0,match=0,greedy='')
    f.with_suffix('.align.json').write_text(json.dumps(lines,ensure_ascii=False),encoding='utf8')
    print(f.stem,len(lines),round(float(np.median([s['match'] for s in lines])),3),len([s for s in lines if s['match']>=.78 and s['conf']>=.62]),flush=True)
if __name__=='__main__':
    sets=json.loads(Path('scripts.json').read_text(encoding='utf8'))
    subset=set(sys.argv[1:])
    for f in sorted(Path('.').glob('*.npy')):
        if f.stem not in sets or (subset and f.stem not in subset) or (not subset and f.with_suffix('.align.json').exists()):continue
        try:process(f,sets[f.stem])
        except Exception as e:print("Failed",f,e,flush=True)
