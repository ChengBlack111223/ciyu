"""Offline alignment helper for VOA excerpts. No microphone or network calls.
Use the Xenova/wav2vec2-base-960h quantized model from the pinned audit manifest.
"""
from pathlib import Path
import os,sys,re,json,itertools,hashlib,subprocess,time
import numpy as np
import onnxruntime as ort
VOCAB=json.loads(Path("vocab.json").read_text(encoding='utf8'))
LETTERS={i:k for k,i in VOCAB.items()}
def decode(path):
    cmd=['ffmpeg.exe','-nostdin','-hide_banner','-loglevel','error','-i',str(path),'-ac','1','-ar','16000','-vn','-f','f32le','pipe:1']
    buf=subprocess.run(cmd,stdin=subprocess.DEVNULL,capture_output=True,timeout=60,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)).stdout
    return np.frombuffer(buf,dtype='<f4').copy()
def session():
    assert hashlib.sha256(Path('align.onnx').read_bytes()).hexdigest()=='cd5040c147381580ed73258143dd8e0c28e800a09e74ee42ee2b3e8cb4d760a3'
    opt=ort.SessionOptions();opt.intra_op_num_threads=4;opt.inter_op_num_threads=1;opt.enable_mem_pattern=False
    opt.add_session_config_entry("session.intra_op.allow_spinning","0")
    return ort.InferenceSession('align.onnx',opt,providers=['CPUExecutionProvider'])
def forward(m,b):
    rate=16000
    logits=[]
    step=16*rate
    for base in range(0,len(b),step):
        left=max(0,base-2*rate)
        right=min(len(b),base+step+2*rate)
        x=b[left:right]
        if len(x)<640:break
        x=(x-x.mean())/np.sqrt(x.var()+1e-7)
        y=m.run(None,{'input_values':x[None,:]})[0][0]
        offset=(base-left)//320
        logits.append(y[offset:offset+step//320])
    return np.concatenate(logits)
def make(m,clip):
    out=clip.with_suffix('.npy')
    if out.exists():return
    now=time.time()
    y=forward(m,decode(clip))
    assert y.shape[1]==32 and np.isfinite(y).all()
    phrase=''.join(LETTERS[i] for i,g in itertools.groupby(np.argmax(y,1)) if i>=4).replace('|',' ')
    clip.with_suffix('.txt').write_text(phrase,encoding='utf8')
    np.save(out,y)
    print(clip.name,round(len(y)/50,1),'s',round(time.time()-now,2),'process',phrase[:26],flush=True)
if __name__=='__main__':
    speaker=session()
    for item in (map(Path,sys.argv[1:]) if len(sys.argv)>1 else sorted(Path('.').glob("*.mp3"))):
        if item.stat().st_size>13000000:continue
        try:make(speaker,item)
        except Exception as e:print("Failed",item,e,flush=True)
