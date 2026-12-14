// The Windows app keeps the acoustic model private to the isolated WebView host.
// Only validated token numbers, a fixed voice name and a numeric request id cross
// the bridge. There is no service listening on a port or upload of training data.
using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Runtime.CompilerServices;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace Ciyu {
 sealed class VoiceBridge:IDisposable {
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
  static extern IntPtr LoadLibraryEx(string file,IntPtr hFile,uint flags);
  static IntPtr native;
  readonly object workerLock=new object();
  readonly Action<string> send;
  CancellationTokenSource current;
  NaturalVoice speaker;
  volatile bool disposed;
  int activity;

  public VoiceBridge(Action<string> sendToPage){send=sendToPage;}
  public void Stop(){
   var item=current;current=null;
   if(item!=null){item.Cancel();item.Dispose();}
  }
  static bool VoiceAllowed(string name){
   return name=="af_heart"||name=="am_michael"||name=="bf_emma"||name=="bm_george";
  }
  public void Start(string message){
   if(disposed||message.Length>800)return;
   string[] f=message.Split(' ');
   int id;
   if(f.Length!=3||!int.TryParse(f[0],out id)||id<1||!VoiceAllowed(f[1]))return;
   string request="neural "+id+" ";
   byte[] data;
   try{data=Convert.FromBase64String(f[2]);}
   catch(FormatException){send(request+"error");return;}
   if(data.Length<1||data.Length>495||data.Any(b=>b==0||b>177)){
     send(request+"error");return;
   }
   Stop();
   current=new CancellationTokenSource();
   var token=current.Token;
   int ticket=Interlocked.Increment(ref activity);
   Task.Run(()=>{
    try{
     string result;
     lock(workerLock){
      if(disposed||token.IsCancellationRequested)return;
      if(native==IntPtr.Zero){
       // Limit dependencies to this application directory and the system directory.
       native=LoadLibraryEx(Path.Combine(Launcher.Bin,"onnxruntime.dll"),IntPtr.Zero,0x100|0x800);
       if(native==IntPtr.Zero)throw new DllNotFoundException("ONNX runtime is unavailable");
      }
      var timer=Stopwatch.StartNew();
      result=Generate(f[1],data,token);
      Launcher.Log("Narration "+f[1]+" id="+id+" tokens="+data.Length+" ms="+timer.ElapsedMilliseconds+" bytes64="+result.Length);
     }
     if(!disposed&&!token.IsCancellationRequested)send(request+result);
    }catch(Exception e){
     if(!disposed&&!token.IsCancellationRequested){Launcher.Log("Narration error "+e.ToString());send(request+"error");}
    }finally{
     // Release the arena in the background after 90 seconds of inactivity.
     Task.Delay(90000).ContinueWith(_=>{
      if(ticket!=Volatile.Read(ref activity))return;
      lock(workerLock){if(ticket==activity)Release();}
     });
    }
   });
  }
  [MethodImpl(MethodImplOptions.NoInlining)]
  string Generate(string voice,byte[] data,CancellationToken token){
   if(speaker==null)speaker=new NaturalVoice();
   token.ThrowIfCancellationRequested();
   return speaker.Synthesize(voice,data,token);
  }
  void Release(){
   if(speaker!=null){speaker.Dispose();speaker=null;Launcher.Log("Narration released");}
  }
  public void Dispose(){
   disposed=true;Stop();
   Task.Run(()=>{lock(workerLock){Release();}});
  }
 }

 sealed class NaturalVoice:IDisposable {
  readonly InferenceSession session;
  public NaturalVoice(){
   OrtEnv.Instance().DisableTelemetryEvents();
   using(var opt=new SessionOptions()){
    opt.IntraOpNumThreads=Math.Min(6,Math.Max(1,Environment.ProcessorCount/2));
    opt.InterOpNumThreads=1;
    opt.AddSessionConfigEntry("session.intra_op.allow_spinning","0");
    opt.EnableMemoryPattern=false;
    opt.GraphOptimizationLevel=GraphOptimizationLevel.ORT_ENABLE_ALL;
    opt.LogSeverityLevel=OrtLoggingLevel.ORT_LOGGING_LEVEL_ERROR;
    session=new InferenceSession(Path.Combine(Launcher.Bin,"kokoro.onnx"),opt);
   }
  }
  public string Synthesize(string voice,byte[] data,CancellationToken cancel){
   var ids=new long[data.Length+2];
   for(int n=0;n<data.Length;n++)ids[n+1]=data[n];
   var style=new float[256];
   using(var file=File.OpenRead(Path.Combine(Launcher.Bin,voice+".bin")))
   using(var reader=new BinaryReader(file)){
    file.Position=data.Length*1024L;
    for(int i=0;i<256;i++)style[i]=reader.ReadSingle();
   }
   var inputs=new []{
    NamedOnnxValue.CreateFromTensor("input_ids",new DenseTensor<long>(ids,new []{1,ids.Length})),
    NamedOnnxValue.CreateFromTensor("style",new DenseTensor<float>(style,new []{1,256})),
    NamedOnnxValue.CreateFromTensor("speed",new DenseTensor<float>(new float[]{1},new []{1}))};
   using(var opt=new RunOptions())
   using(cancel.Register(()=>{try{opt.Terminate=true;}catch(Exception){}})){
    cancel.ThrowIfCancellationRequested();
    using(var results=session.Run(inputs,new []{"waveform"},opt)){
     cancel.ThrowIfCancellationRequested();
     var wave=results.First().AsTensor<float>();
     if(wave.Length<1200||wave.Length>24000*60)throw new InvalidDataException();
     return Wav(wave);
    }
   }
  }
  static string Wav(Tensor<float> audio){
   // 24 kHz, mono PCM. Leave headroom and use gentle gain for soft voices.
   int len=checked((int)audio.Length);
   double peak=0,rms=0;
   foreach(float sample in audio){peak=Math.Max(peak,Math.Abs(sample));rms+=sample*sample;}
   rms=Math.Sqrt(rms/len);
   if(double.IsNaN(rms)||double.IsInfinity(rms)||rms<0.0003)throw new InvalidDataException();
   double gain=Math.Min(0.98/peak,Math.Min(2.3,0.102/rms));
   using(var mem=new MemoryStream(44+len*2))
   using(var file=new BinaryWriter(mem)){
    file.Write(0x46464952);file.Write(36+len*2);file.Write(0x45564157);
    file.Write(0x20746d66);file.Write(16);file.Write((short)1);file.Write((short)1);
    file.Write(24000);file.Write(48000);file.Write((short)2);file.Write((short)16);
    file.Write(0x61746164);file.Write(len*2);
    foreach(float value in audio)file.Write((short)(value*gain*32767.0));
    file.Flush();return Convert.ToBase64String(mem.GetBuffer(),0,(int)mem.Length);
   }
  }
  public void Dispose(){session.Dispose();}
 }
}
