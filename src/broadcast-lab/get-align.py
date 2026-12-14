import sys, os, hashlib, json, urllib.parse, urllib.request, pathlib, time
from pathlib import Path
f,url,digest,total=["align.onnx","https://huggingface.co/Xenova/wav2vec2-base-960h/resolve/a19f851b3d42865797e410752b4c570c871e4825/onnx/model_quantized.onnx","cd5040c147381580ed73258143dd8e0c28e800a09e74ee42ee2b3e8cb4d760a3",95286046]
final=Path(f)
temp=Path(f+".part")
def fetch(start,last):
    h={"Range":f"bytes={start}-{last}","User-Agent":"CiyuPractice/2.0 (personal study)"}
    with urllib.request.urlopen(urllib.request.Request(url,headers=h),timeout=45) as r:
        if r.status==200 and start==0:last=total-1
        elif r.status!=206 or r.headers.get("Content-Range")!=f"bytes {start}-{last}/{total}":
            raise ValueError("Could not confirm byte offset")
        n=last-start+1
        with open(temp,"ab") as fp:
            while n>0:
                b=r.read(min(n,128*1024))
                if not b:raise ValueError("Partial transfer")
                fp.write(b)
                n-=len(b)
def download():
    if final.exists():
        assert hashlib.sha256(final.read_bytes()).hexdigest()==digest
        return
    attempts=0
    while True:
        start=temp.stat().st_size if temp.exists() else 0
        if start==total:break
        if start>total:raise ValueError("Unexpected size")
        print(start,total,flush=True)
        try:
            fetch(start,min(start+(8 if attempts<2 else 2)*1024*1024,total)-1)
            attempts=0;time.sleep(.7)
        except Exception as e:
            code=getattr(e,'code',0)
            print(type(e).__name__,code,str(e).split("https:")[0][:110],flush=True)
            if code in (401,403,404,429): raise SystemExit(1)
            attempts+=1
            if attempts>8:raise SystemExit(1)
            time.sleep(1+attempts)
    if hashlib.sha256(temp.read_bytes()).hexdigest()!=digest:raise ValueError("Model hash mismatch")
    temp.replace(final)
    print("Verified",digest,flush=True)
if __name__=="__main__":download()
