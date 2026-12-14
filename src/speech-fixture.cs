// Silent, repeatable English audio fixtures for desktop/browser tests only.
using System;
using System.IO;
using System.Text;
using System.Speech.Synthesis;
using System.Speech.AudioFormat;
using System.Globalization;
class EnglishSamples {
 static void Main(string[] args){
  string dir=args[0]; Directory.CreateDirectory(dir);
  var sb=new StringBuilder();
  using(var s=new SpeechSynthesizer()){
   int n=0;
   foreach(var v in s.GetInstalledVoices()){
    if(!v.Enabled||v.VoiceInfo.Culture.TwoLetterISOLanguageName!="en")continue;
    s.SelectVoice(v.VoiceInfo.Name);
    for(int k=1;k<args.Length;k++){
     string dest="fixture"+n+".wav";
     s.SetOutputToWaveFile(Path.Combine(dir,dest),new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
     s.Speak(args[k]);
     s.SetOutputToNull();
     sb.AppendLine(dest+"|"+args[k]+"|"+s.Voice.Name);
     n++;
    }
   }
  }
  File.WriteAllText(Path.Combine(dir,"samples.txt"),sb.ToString(),new UTF8Encoding(false));
 }
}
