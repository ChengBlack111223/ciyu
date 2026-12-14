using System;
using System.Threading;
using System.IO;

namespace Ciyu {
 // Generate short examples with the exact Windows synthesis path, without any audio playback.
 static class Launcher {
  public static string Bin;
  public static void Log(string message){File.AppendAllText("preview-log.txt",message+Environment.NewLine);}
  [STAThread] static int Main(string[] args){
   try{
    Bin=args[0];
    using(var ready=new AutoResetEvent(false)){
     string packet=null;
     using(var voice=new VoiceBridge(s=>{packet=s;ready.Set();})){
      int id=0;
      foreach(var row in File.ReadAllLines("script.txt")){
       var name=row.Split(' ')[0];
       packet=null;
       voice.Start((++id)+" "+row);
       if(!ready.WaitOne(50000)||packet==null)throw new TimeoutException();
       string[] f=packet.Split(' ');
       if(f.Length!=3||f[1]!=id.ToString()||f[2]=="error")throw new InvalidDataException("Missing speech.");
       File.WriteAllBytes(name+".wav",Convert.FromBase64String(f[2]));
      }
     }
    }
    return 0;
   }catch(Exception e){Log(e.ToString());return 1;}
  }
 }
}
