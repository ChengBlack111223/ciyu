from pathlib import Path
import urllib.request as u, json, tarfile, zipfile, os, hashlib, time, sys, io, gzip
# Optional repackage of Alpha Cephei's Apache-2.0 US English acoustic model.
url='https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip'
name='vosk-model-small-en-us-0.15.zip'
f=Path(name)
def digest(fn):return hashlib.sha256(Path(fn).read_bytes()).hexdigest()
def obtain():
    print('Downloading from '+url,flush=True)
    rq=u.Request(url,headers={'User-Agent':'Ciyu-English/2.0 personal Vosk download','Origin':'null'})
    with u.urlopen(rq,timeout=45) as r, open(name+'.tmp','wb') as fp:
        print(r.status,r.headers.get('Content-Length'),r.headers.get('access-control-allow-origin'),flush=True)
        if r.status!=200:raise ValueError('incomplete')
        count=0
        while True:
            a=r.read(1048576)
            if not a:break
            fp.write(a);count+=len(a)
            if count%4194304==0:print(count,flush=True)
            if count>64000000:raise ValueError('size')
    os.replace(name+'.tmp',name)
if not f.exists():
    for n in range(3):
        try:
            obtain()
            break
        except Exception as e:
            print(e,flush=True)
            if n==2:raise
            if isinstance(e,u.HTTPError) and e.code in (403,404,429):raise
            time.sleep(10)
if digest(name)!='30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498':raise ValueError('Review any model change before repackaging')
print('zip',f.stat().st_size,digest(name))
with zipfile.ZipFile(f) as z,open('english-v015.tar.gz','wb') as out,gzip.GzipFile(filename='',fileobj=out,mode='wb',mtime=0,compresslevel=6) as gz,tarfile.open(fileobj=gz,mode='w|',format=tarfile.USTAR_FORMAT) as dest:
    for i in sorted(z.infolist(),key=lambda i:i.filename):
        assert i.filename.startswith('vosk-model-small-en-us-0.15/') and '..' not in i.filename
        if i.is_dir():continue
        assert 1<i.file_size<50000000
        content=z.read(i)
        t=tarfile.TarInfo('model/'+i.filename.split('/',1)[1])
        t.size=len(content)
        dest.addfile(t,io.BytesIO(content))
        print(t.name,len(content))
print('tar',Path('english-v015.tar.gz').stat().st_size,digest('english-v015.tar.gz'))
