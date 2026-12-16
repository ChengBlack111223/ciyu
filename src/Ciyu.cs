using System;
using System.Reflection;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Drawing;
using System.Threading;
using System.Diagnostics;
using System.Globalization;
using System.Speech.Synthesis;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
[assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly:AssemblyTitle("词屿 · 英语单词")]
[assembly:AssemblyProduct("词屿")]
[assembly:AssemblyDescription("词书学习与个性化间隔复习")]
[assembly:AssemblyVersion("2.4.0.0")]
namespace Ciyu {
 static class Launcher {
#if CHECK
  public static readonly string Folder=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"hostqa");
#else
  public static readonly string Folder=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Ciyu");
#endif
  public static readonly string Bin=Path.Combine(Folder,"app-v2");
  public static readonly string Assets=Path.Combine(Bin,"web");
  public static readonly string[] ManagedSpeech={"Microsoft.ML.OnnxRuntime","System.Buffers","System.Memory","System.Numerics.Vectors","System.Runtime.CompilerServices.Unsafe"};
  static readonly object logLock=new object();
  public static void Log(string s) {
#if CHECK
   lock(logLock) File.AppendAllText(Path.Combine(Folder,"qa.log"),DateTime.Now.ToString("HH:mm:ss.fff")+" "+s+Environment.NewLine);
#endif
  }
  static bool Extract(string file,string name) {
   var assembly=Assembly.GetExecutingAssembly();
   using(var data=assembly.GetManifestResourceStream(name))
   using(var sha=SHA256.Create()) {
    if(File.Exists(file)) {
     using(var current=File.OpenRead(file)){
      if(Convert.ToBase64String(sha.ComputeHash(data))==Convert.ToBase64String(sha.ComputeHash(current)))return false;
     }
     data.Position=0;
    }
    string tmp=file+".tmp";
    using(var output=File.Create(tmp))data.CopyTo(output);
    if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
   }
   return true;
  }
  public static void Fail(Exception ex) {
   Log(ex.ToString());
#if !CHECK
   MessageBox.Show("无法打开词屿。请确认已安装 Microsoft Edge WebView2 运行时。也可以打开随附的网页版。"+Environment.NewLine+ex.Message,"词屿",MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
  }
  [STAThread] public static void Main() {
   bool first;
   using(var mutex=new Mutex(true,
#if CHECK
    @"Local\Ciyu-InternalQA",
#else
    @"Local\Ciyu-Study-1",
#endif
    out first)){
    if(!first)return;
    try {
     Directory.CreateDirectory(Assets);
     foreach(string file in new[]{"Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll"})
      Extract(Path.Combine(Bin,file),file);
     foreach(string lib in ManagedSpeech)Extract(Path.Combine(Bin,lib+".dll"),lib+".dll");
     foreach(string file in new[]{"onnxruntime.dll","onnxruntime_providers_shared.dll","kokoro.onnx","af_heart.bin","am_michael.bin","bf_emma.bin","bm_george.bin"})
      Extract(Path.Combine(Bin,file),file);
     foreach(string file in new[]{"voice-us.gz","voice-uk.gz"})Extract(Path.Combine(Assets,file),file);
     foreach(string file in Assembly.GetExecutingAssembly().GetManifestResourceNames())
      if(file.StartsWith("radio-",StringComparison.Ordinal)&&file.EndsWith(".mp3",StringComparison.Ordinal)&&Path.GetFileName(file)==file)Extract(Path.Combine(Assets,file),file);
     Extract(Path.Combine(Assets,"index.html"),"web");
     Extract(Path.Combine(Assets,"speech-worker.gz"),"speechWorker");
     Extract(Path.Combine(Assets,"english-v015.tar.gz"),"speechModel");
     Extract(Path.Combine(Bin,"Notices.txt"),"notices");
     AppDomain.CurrentDomain.AssemblyResolve+=(sender,e)=>{
      string n=new AssemblyName(e.Name).Name;
      if(n=="Microsoft.Web.WebView2.Core"||n=="Microsoft.Web.WebView2.WinForms"||Array.IndexOf(ManagedSpeech,n)>=0)return Assembly.LoadFrom(Path.Combine(Bin,n+".dll"));
      return null;
     };
     Application.EnableVisualStyles();
     Application.SetCompatibleTextRenderingDefault(false);
     RunApp();
    }catch(Exception e){Fail(e);}
   }
  }
  [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
  static void RunApp(){
   CoreWebView2Environment.SetLoaderDllFolderPath(Bin);
   Application.Run(new Island());
  }
 }
 sealed class Island:Form {
  const string Origin="https://ciyu.local/";
  const string Page=Origin+"index.html";
  VoiceBridge narrator;
  OnlineServices online;
  void VoiceResult(string result){
   if(IsDisposed||Disposing||!IsHandleCreated)return;
   try{
    BeginInvoke((MethodInvoker)delegate{
     if(web.IsDisposed||web.CoreWebView2==null||web.CoreWebView2.Source.Split('#')[0]!=Page)return;
     try{web.CoreWebView2.PostWebMessageAsString(result);}catch(InvalidOperationException){}
    });
   }catch(InvalidOperationException){}
  }
  DateTime micUntil=DateTime.MinValue;
  readonly WebView2 web=new WebView2();
  readonly string savePath=Path.Combine(Launcher.Folder,"progress.json");
  SpeechSynthesizer speaker;bool english;
  bool SafeExternal(string s){
   Uri u;
   if(!Uri.TryCreate(s,UriKind.Absolute,out u)||u.Scheme!="https"||!u.IsDefaultPort)return false;
   if(!String.IsNullOrEmpty(u.UserInfo))return false;
   return OnlineServices.ArticleHost(u.Host)||u.Host=="learningenglish.voanews.com"||u.Host=="en.wiktionary.org"||u.Host=="simple.wiktionary.org"||u.Host=="commons.wikimedia.org"||u.Host=="creativecommons.org"||u.Host=="dictionaryapi.dev"||
    u.Host=="simple.wikipedia.org"||u.Host=="en.wikipedia.org"||u.Host=="dictionary.cambridge.org"||
    u.Host=="www.oxfordlearnersdictionaries.com"||u.Host=="tatoeba.org"||u.Host=="www.manythings.org"||
    UserReadingLink(u,s);
  }
  // Only evaluated for an actual click in the bundled document. No web search
  // result is fetched with user credentials or opened inside this application.
  static bool UserReadingLink(Uri u,string href){
   string host=u.IdnHost.ToLowerInvariant();
   if(href.Length>1800||u.IsLoopback||u.HostNameType!=UriHostNameType.Dns ||
      !host.Contains(".")||host.EndsWith(".")||host.Length>253)return false;
   foreach(string tail in new[]{".local",".localhost",".home",".lan",".internal",".corp",".test",".invalid",".onion",".arpa"})
    if(host.EndsWith(tail,StringComparison.Ordinal))return false;
   return System.Text.RegularExpressions.Regex.IsMatch(host,@"\A[a-z0-9.-]+\.[a-z][a-z0-9-]+\z");
  }
  public Island(){
   Text="词屿 · 英语单词";
   Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
   BackColor=Color.FromArgb(246,248,247);
   StartPosition=FormStartPosition.CenterScreen;
   AutoScaleMode=AutoScaleMode.None;
   var screen=Screen.PrimaryScreen.WorkingArea;
   float dpi;using(var g=CreateGraphics())dpi=g.DpiX/96f;
   Size=new Size(Math.Min(screen.Width-32,(int)(1360*dpi)),Math.Min(screen.Height-25,(int)(982*dpi)));
   MinimumSize=new Size(Math.Min(640,screen.Width-40),Math.Min(520,screen.Height-50));
   if(screen.Width/dpi<1200||screen.Height/dpi<820)WindowState=FormWindowState.Maximized;
   web.Dock=DockStyle.Fill;web.DefaultBackgroundColor=BackColor;
   Controls.Add(web);
#if CHECK
   WindowState=FormWindowState.Normal;Opacity=0;ShowInTaskbar=false;
   StartPosition=FormStartPosition.Manual;Location=new Point(-28000,-28000);
   Launcher.Log("Begin "+Size.ToString()+" DPI="+dpi+" Screen="+screen);
#endif
   Shown+=Setup;
  }
  async void Setup(object sender,EventArgs args) {
   try{
    var options=new CoreWebView2EnvironmentOptions();
    options.Language="zh-CN";
#if CHECK
    options.AdditionalBrowserArguments="--mute-audio --use-fake-device-for-media-stream";
#endif
    var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Launcher.Folder,"Profile"),options);
    await web.EnsureCoreWebView2Async(env);
    var core=web.CoreWebView2;
    core.Settings.AreDevToolsEnabled=false;
    core.Settings.AreHostObjectsAllowed=false;
    core.Settings.IsStatusBarEnabled=false;
    core.Settings.AreDefaultContextMenusEnabled=false;
    core.Settings.IsPinchZoomEnabled=true;
    core.Settings.IsZoomControlEnabled=true;
    core.SetVirtualHostNameToFolderMapping("ciyu.local",Launcher.Assets,CoreWebView2HostResourceAccessKind.DenyCors);
    core.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri.Split('#')[0]!=Page;};
    core.NewWindowRequested+=(s,e)=>{
     e.Handled=true;
     if(e.IsUserInitiated&&core.Source.Split('#')[0]==Page&&SafeExternal(e.Uri)){
#if !CHECK
      try{Process.Start(new ProcessStartInfo(e.Uri){UseShellExecute=true});}catch{}
#endif
     }
    };
    core.PermissionRequested+=(s,e)=>{
     bool requested=e.PermissionKind==CoreWebView2PermissionKind.Microphone&&
      DateTime.UtcNow<micUntil&&e.Uri!=null&&e.Uri.StartsWith(Origin,StringComparison.Ordinal)&&
      core.Source!=null&&core.Source.Split('#')[0]==Page;
     // Require an explicit in-page Record action. Do not persist an allow decision.
     try{e.SavesInProfile=false;}catch{}
     e.State=requested?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
     if(requested)micUntil=DateTime.MinValue;
     Launcher.Log("Permission "+e.PermissionKind+": "+(requested?"allowed for this recording":"denied"));
    };
    core.WebMessageReceived+=MessageFromApp;
    core.DownloadStarting+=SaveDownload;
    string script="if (location.origin==='https://ciyu.local'){window.ciyuHost=true;";
    if(File.Exists(savePath)&&new FileInfo(savePath).Length<=24*1024*1024){
     string encoded=Convert.ToBase64String(File.ReadAllBytes(savePath));
     script+="window.ciyuData=new TextDecoder().decode(Uint8Array.from(atob('"+encoded+"'),c=>c.charCodeAt(0)));";
    }
    await core.AddScriptToExecuteOnDocumentCreatedAsync(script+"}");
#if CHECK
    core.NavigationCompleted+=Verify;
    core.IsMuted=true;
#endif
    core.Navigate(Page);
    web.Focus();
   }catch(Exception e){Launcher.Fail(e);Close();}
  }
  void Store(string raw) {
   if(raw.Length>24000000||!raw.StartsWith("{\"schema\":1,")||!raw.EndsWith("}"))throw new InvalidDataException();
   var directory=Path.Combine(Launcher.Folder,"Backups");
   Directory.CreateDirectory(directory);
   string file=savePath+".new";
   File.WriteAllText(file,raw,new UTF8Encoding(false));
   if(File.Exists(savePath)){
    string key=File.GetLastWriteTime(savePath).ToString("yyyy-MM-dd");
    string dest=Path.Combine(directory,"progress-"+key+".json");
    string backup=null;
    if(key!=DateTime.Now.ToString("yyyy-MM-dd")&&!File.Exists(dest))backup=dest;
    File.Replace(file,savePath,backup);
    if(backup!=null){
     var files=Directory.GetFiles(directory,"progress-????-??-??.json");
     Array.Sort(files,StringComparer.Ordinal);
     for(int i=0;i<files.Length-7;i++)File.Delete(files[i]);
    }
   }else File.Move(file,savePath);
   Launcher.Log("Saved progress "+raw.Length);
  }
  SpeechSynthesizer playlist;
  void StopPlaylist(){
   SpeechSynthesizer previous=playlist;
   playlist=null;
   if(previous!=null){previous.SpeakAsyncCancelAll();previous.Dispose();}
  }
  void PlayPart(string s){
   StopPlaylist();
   string[] pieces=s.Split(new char[]{' '},4);
   if(pieces.Length!=4)return;
   int id;if(!int.TryParse(pieces[0],out id))return;
   string result="partDone "+id.ToString()+" ";
   try {
    var synth=new SpeechSynthesizer();playlist=synth;
    string selected=null;
    string language=pieces[1].Split('-')[0];
    foreach(var installed in synth.GetInstalledVoices()){
     if(!installed.Enabled)continue;
     var voice=installed.VoiceInfo;
     if(voice.Culture.Name.Equals(pieces[1],StringComparison.OrdinalIgnoreCase)){
      selected=voice.Name;break;
     }
     if(selected==null&&voice.Culture.TwoLetterISOLanguageName==language)selected=voice.Name;
    }
    if(selected==null||pieces[3].Length>1200)throw new InvalidOperationException();
    synth.SelectVoice(selected);
    synth.Rate=(int)Math.Round(Math.Min(4,Math.Max(-4,(double.Parse(pieces[2],CultureInfo.InvariantCulture)-1)*9)));
#if CHECK
    synth.SetOutputToNull();
#endif
    synth.SpeakCompleted+=(snd,ev)=>{
     if(IsDisposed||Disposing||!IsHandleCreated)return;
     try{
      BeginInvoke((MethodInvoker)delegate{
       if(playlist!=synth||web.IsDisposed)return;
       string outcome=ev.Error==null&&!ev.Cancelled?"ok":"error";
       Launcher.Log("Playlist "+pieces[1]+" "+synth.Voice.Name+" "+outcome);
       web.CoreWebView2.PostWebMessageAsString(result+outcome);
      });
     }catch(InvalidOperationException){}
    };
    synth.SpeakAsync(pieces[3]);
   }catch{web.CoreWebView2.PostWebMessageAsString(result+"error");}
  }
  void SaveDownload(object sender,CoreWebView2DownloadStartingEventArgs e){
   e.Handled=true;
   string name=Path.GetFileName(e.ResultFilePath);
   if(!name.EndsWith(".png",StringComparison.OrdinalIgnoreCase)&&!name.EndsWith(".csv",StringComparison.OrdinalIgnoreCase)&&!name.EndsWith(".json",StringComparison.OrdinalIgnoreCase)){
    e.Cancel=true;return;
   }
#if CHECK
   e.ResultFilePath=Path.Combine(Launcher.Folder,"download-"+name);
   Launcher.Log("Download "+e.ResultFilePath);
#else
   var wait=e.GetDeferral();
   BeginInvoke((MethodInvoker)delegate{
    try {
     using(var dlg=new SaveFileDialog()){
      dlg.FileName=name;
      dlg.Filter=name.EndsWith(".png")?"纪念明信片 (*.png)|*.png":name.EndsWith(".csv")?"单词表 (*.csv)|*.csv":"学习备份 (*.json)|*.json";
      dlg.AddExtension=true;dlg.Title="导出到文件";
      if(dlg.ShowDialog(this)==DialogResult.OK)e.ResultFilePath=dlg.FileName;
      else e.Cancel=true;
     }
    }finally{wait.Complete();}
   });
#endif
  }
  void Say(string s){
   if(s.Length>1600)return;
   int i=s.IndexOf(' ');if(i<1)return;
   double rate=double.Parse(s.Substring(0,i),CultureInfo.InvariantCulture);
   if(speaker==null){
    speaker=new SpeechSynthesizer();
    foreach(var installed in speaker.GetInstalledVoices()){
     if(installed.Enabled&&installed.VoiceInfo.Culture.TwoLetterISOLanguageName=="en"){
      speaker.SelectVoice(installed.VoiceInfo.Name);english=true;break;
     }
    }
   }
   if(!english)throw new Exception("No English voice installed");
   speaker.SpeakAsyncCancelAll();
   speaker.Rate=(int)Math.Round(Math.Min(4,Math.Max(-4,(rate-1)*9)));
#if CHECK
   using(var audio=new MemoryStream()){
    speaker.SetOutputToWaveStream(audio);speaker.Speak(s.Substring(i+1));
    speaker.SetOutputToNull();
    Launcher.Log("Offline voice "+speaker.Voice.Name+" wave bytes "+audio.Length);
   }
#else
   speaker.SpeakAsync(s.Substring(i+1));
#endif
  }
  void MessageFromApp(object sender,CoreWebView2WebMessageReceivedEventArgs e){
   if(e.Source.Split('#')[0]!=Page)return;
   string msg=e.TryGetWebMessageAsString();
   if(msg!=null&&msg.StartsWith("service ",StringComparison.Ordinal)){
    if(online==null)online=new OnlineServices(VoiceResult);
    online.Receive(msg.Substring(8));
    return;
   }
   try{
    if(msg=="micRequest")micUntil=DateTime.UtcNow.AddSeconds(10);
    if(msg=="micClosed")micUntil=DateTime.MinValue;
    if(msg.StartsWith("save "))Store(msg.Substring(5));
    if(msg.StartsWith("part "))PlayPart(msg.Substring(5));
    if(msg=="partStop")StopPlaylist();
    if(msg.StartsWith("neural ")){
     if(narrator==null)narrator=new VoiceBridge(VoiceResult);
     narrator.Start(msg.Substring(7));
    }
    if(msg=="cancelNeural"&&narrator!=null)narrator.Stop();
    if(msg.StartsWith("say "))Say(msg.Substring(4));
    if(msg=="quiet"&&speaker!=null)speaker.SpeakAsyncCancelAll();
   }catch(Exception ex){
    Launcher.Log(ex.ToString());
    web.CoreWebView2.PostWebMessageAsString(msg.StartsWith("save ")?"diskFail":"voiceFail");
   }
  }
  protected override void OnFormClosed(FormClosedEventArgs e){
   if(speaker!=null){speaker.SpeakAsyncCancelAll();speaker.Dispose();}
   if(narrator!=null)narrator.Dispose();
   if(online!=null)online.Dispose();
   StopPlaylist();web.Dispose();base.OnFormClosed(e);
  }
#if CHECK
  async Task WaitForCondition(string condition,int count){
   for(int n=0;n<count;n++){
    if(await web.ExecuteScriptAsync("Boolean("+condition+")")=="true")return;
    await Task.Delay(120);
   }
   throw new InvalidDataException("Timeout at "+condition);
  }
  async Task VerifyOnline(){
   string file=Path.Combine(Launcher.Folder,"ai-credential.bin");
   if(File.Exists(file)){
    await web.ExecuteScriptAsync("document.querySelector('[data-act=settings]').click()");
    await WaitForCondition("document.querySelector('.aiSettingEntry').textContent.includes('自定义')",25);
    await web.ExecuteScriptAsync("document.querySelector('.aiSettingEntry').click()");
    await WaitForCondition("document.querySelector('#aiToken')?.value===''&&document.querySelector('#aiRemember').checked",15);
    await web.ExecuteScriptAsync("document.querySelector('[data-act=aiForget]').click();document.querySelector('[data-act=confirm]').click()");
    await WaitForCondition("document.querySelector('#aiToken')&&!document.querySelector('[data-act=aiForget]')",20);
    if(File.Exists(file))throw new InvalidDataException("Credential did not clear.");
    Launcher.Log("Encryption restore and removal verified");return;
   }
   try {await WaitForCondition("document.querySelector('.newsCap')",200);}catch(InvalidDataException){
     Launcher.Log("No reachable news in this run");
   }
   Launcher.Log("News "+await web.ExecuteScriptAsync(@"(()=>{
     const items=JSON.parse(localStorage.getItem('Ciyu.news.v1'))?.items||[];
     return [items.length,Array.from(new Set(items.map(v=>v.publisher))),document.querySelector('.newsCap')?.textContent];
   })()"));
   await web.ExecuteScriptAsync(@"(()=>{
    const q=s=>document.querySelector(s),click=s=>q(s).click();
    click('[data-act=settings]');click('.aiSettingEntry');
    q('#aiProvider').value='custom';q('#aiProvider').dispatchEvent(new Event('change',{bubbles:true}));
    q('#aiModel').value='check';q('#aiBase').value='https://exercise.invalid/v1';
    q('#aiToken').value='test-credential-for-check';q('#aiRemember').checked=true;
    click('[data-act=aiSave]');
   })()");
   await WaitForCondition("document.querySelector('.aiSettingEntry')?.textContent.includes('自定义')",25);
   if(!File.Exists(file)||Encoding.UTF8.GetString(File.ReadAllBytes(file)).Contains("test-credential-for-check"))
    throw new InvalidDataException("Credential encryption missing");
   await web.ExecuteScriptAsync(@"(()=>{
     const q=s=>document.querySelector(s),click=s=>q(s).click();
     click('#pop [data-act=close]');click('[data-act=plan]');
     q('#goal').value='1';click('[data-act=savePlan]');click('.primary.start');
   })()");
   try{await WaitForCondition("document.querySelector('.audioSource')?.textContent.includes('有道词典 ·')",42);}catch(InvalidDataException){}
   Launcher.Log("Dictionary "+await web.ExecuteScriptAsync("document.querySelector('.audioSource')?.textContent"));
   await web.ExecuteScriptAsync(@"(()=>{
     const q=s=>document.querySelector(s),click=s=>q(s).click();
     click('.revealbtn');click('.rate.green');click('.resultCreate');
     click('#pop [data-act=aiGenerate][data-v=all]');
   })()");
   await WaitForCondition("document.querySelectorAll('.createTabs i').length===3",30);
   string result=await web.ExecuteScriptAsync(@"(()=>{
    const state=JSON.parse(localStorage.getItem('Ciyu.v1'));
    const entry=Object.values(state.creations)[0];
    return entry.article.keys[0]==='explore'&&!!entry.writing&&!!entry.speaking&&
      !JSON.stringify(state).includes('test-credential-for-check')&&!JSON.stringify(state).includes('exercise.invalid');
   })()");
   if(result!="true")throw new InvalidDataException("Incorrect selected words or saved credentials");
   Launcher.Log("Generated all 3 exercises with test-only endpoint. No secret in progress.");
  }
  // Dedicated, isolated WebView2 test. Only the public topic index goes
  // online; the CHECK-only handler supplies all model responses.
  async Task VerifyStudio(){
   await VerifyOnline();
   await web.ExecuteScriptAsync(@"(()=>{
    window.qaClick=s=>document.querySelector(s).click();
    window.qaSet=(s,v,e='input')=>{const q=document.querySelector(s);q.value=v;q.dispatchEvent(new Event(e,{bubbles:true}));};
    qaClick('[data-act=aiMode][data-v=writing]');
    qaSet('#aiDraft','I wants to explore the park with my best friend this week.');
    qaClick('[data-act=coachGrade]');
   })()");
   await WaitForCondition("document.querySelector('.markHead')?.innerText.includes('82')&&document.querySelector('.markEdit')&&document.querySelector('.markUse')",40);
   await web.ExecuteScriptAsync("qaClick('[data-act=coachModel]')");
   await WaitForCondition("document.querySelector('.coachExample')?.textContent.includes('The Park')",30);
   await web.ExecuteScriptAsync(@"(()=>{
    qaClick('[data-act=aiMode][data-v=speaking]');qaSet('#talkDraft','I like to explore new places on holiday.');
    qaClick('[data-act=coachGrade]');
   })()");
   await WaitForCondition("document.querySelector('.markHead')?.textContent.includes('口语反馈')",30);
   await web.ExecuteScriptAsync(@"(()=>{
    qaClick('#pop [data-act=close]');qaClick('.results [data-act=nav]');qaClick('[data-act=nav][data-v=lab]');
    qaClick('.labSkills [data-act=read]');
    qaSet('#article','We explored the park with a friend and found a lovely place for a picnic.');
    qaClick('[data-act=mineRun]');
   })()");
   await WaitForCondition("document.querySelector('[data-pick=explore]')&&document.querySelector('.mineItem mark')?.textContent==='explored'",40);
   Launcher.Log("Native composition, spoken grading, sample and contextual extraction verified.");
   await web.ExecuteScriptAsync(@"(()=>{
     qaClick('#pop [data-act=close]');qaClick('.labSkills [data-act=seekOpen]');
     qaSet('#seekChannel','free','change');qaSet('#seekQuery','人工智能');qaClick('[data-act=seekRun]');
   })()");
   await WaitForCondition("!document.querySelector('.seekLoading')",145);
   Launcher.Log("Public index "+await web.ExecuteScriptAsync("JSON.stringify(Array.from(document.querySelectorAll('.seekCard .seekSource a'),a=>a.host))"));
   if(await web.ExecuteScriptAsync("document.querySelectorAll('.seekCard').length>0")!="true")
     Launcher.Log("Public sources unavailable");
   foreach(string provider in new[]{"openai","qwen"}){
    await web.ExecuteScriptAsync("qaClick('#pop [data-act=aiSettings]');qaSet('#aiProvider','"+provider+"','change');qaSet('#aiToken','test-web-credential-for-check');qaClick('#pop [data-act=aiSave]')");
    await WaitForCondition("document.querySelector('#seekChannel option[value=hosted]')",30);
    await web.ExecuteScriptAsync("qaSet('#seekChannel','hosted','change');qaSet('#seekQuery','astronomy');qaClick('[data-act=seekRun]')");
    await WaitForCondition("document.querySelector('.seekCard .seekSource a')?.host==='www.nasa.gov'&&document.querySelector('.seekCard')?.textContent.includes('AI 导读')",45);
    Launcher.Log("Native hosted source projection verified for "+provider);
   }
   await web.ExecuteScriptAsync("qaClick('[data-act=seekRead]');qaClick('.readSource [data-act=readingPin]');qaClick('[data-act=markRead]');");
   await WaitForCondition("Object.keys(JSON.parse(localStorage.getItem('Ciyu.v1')).webArticles).some(id=>id.startsWith('web-'))",25);
   if(await web.ExecuteScriptAsync("JSON.stringify(localStorage).includes('credential-for-check')")!="false")throw new InvalidDataException("Unexpected credential");
   Launcher.Log("Saved reading and profile boundary verified.");
  }
  async Task VerifyRadio(){
   var start=@"(()=>{
     document.querySelector('[data-act=radioList]').click();
     const t=document.querySelector('#readingSearch');
     t.value='Watching Grass Grow';t.dispatchEvent(new Event('input',{bubbles:true}));
     document.querySelector('#pop [data-act=openArticle]').click();
     document.querySelector('[data-act=radioText][data-v=both]').click();
     document.querySelector('[data-act=radioToggle]').click();
     return document.querySelectorAll('.airRow').length
   })()";
   string count=await web.ExecuteScriptAsync(start),audio="";
   for(int n=0;n<65;n++){
     await Task.Delay(130);
     audio=await web.ExecuteScriptAsync("Number(document.querySelector('#airSeek')?.value)>600&&document.querySelector('.spokenWord')?.textContent");
     if(audio.StartsWith("\""))break;
   }
   Launcher.Log("Programme "+count+" captions, active token "+audio+" "+await web.ExecuteScriptAsync("document.querySelector('#airSeek')?.value"));
   using(var output=File.Create(Path.Combine(Launcher.Folder,"reading.png")))
     await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
   string answer=await web.ExecuteScriptAsync(@"(()=>{
     document.querySelector('.airWrite').click();
     const field=document.querySelector('#heardText');
     field.value='Some flowers bloom in a very noticeable way but that is not the case with grass.';
     document.querySelector('[data-act=dictateSubmit]').click();
     const feedback=document.querySelector('.dictateFeedback b')?.textContent;
     document.querySelector('[data-act=dictateReturn]').click();
     document.querySelector('[data-act=nav][data-v=home]').click();
     return feedback;
   })()");
   Launcher.Log("Dictation "+answer);
   if(count!="15"||!audio.StartsWith("\"")||!answer.Contains("听写正确"))throw new InvalidDataException("Reading check failed.");
  }
  async Task VerifyVoices(){
   await web.ExecuteScriptAsync("document.querySelector('[data-act=settings]').click();");
   int i=0;
   foreach(string name in new[]{"Heart","Michael","Emma","George","Heart"}){
    string accent=i==2||i==3?"uk":"us",gender=i%2==0?"female":"male";
    string script="(()=>{const q=s=>document.querySelector('#pop '+s);q('[data-act=accent][data-v="+accent+"]').click();const t=q('#narrator');t.value='"+gender+"';t.dispatchEvent(new Event('change',{bubbles:true}));q('[data-act=hearNarrator]').click();return t.value})()";
    var clock=Stopwatch.StartNew();
    string selected=await web.ExecuteScriptAsync(script);
    if(selected=="null")throw new InvalidDataException("Narrator settings unavailable");
    string label="";
    for(int n=0;n<95;n++){
     await Task.Delay(110);
     label=await web.ExecuteScriptAsync("document.querySelector('#pop .audioSource')?.textContent");
     if(label.Contains(name)||label.Contains("Google")||label.Contains("Windows"))break;
    }
    Launcher.Log("Voice UI "+name+" "+selected+" "+label+" ms="+clock.ElapsedMilliseconds);
    if(!label.Contains(name))throw new InvalidDataException("Incorrect voice output "+name);
    if(i==0){
     using(var output=File.Create(Path.Combine(Launcher.Folder,"voices.png")))
      await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
    }
    i++;
   }
   await web.ExecuteScriptAsync("document.querySelector('#pop [data-act=close]').click();");
  }
  async void Verify(object sender,CoreWebView2NavigationCompletedEventArgs e){
   try{
    Launcher.Log("Navigation "+e.IsSuccess+" "+e.WebErrorStatus+" runtime "+web.CoreWebView2.Environment.BrowserVersionString);
    string ready="";for(int i=0;i<60;i++){
     await Task.Delay(160);ready=await web.ExecuteScriptAsync("document.documentElement.dataset.ready");if(ready=="\"yes\"")break;
    }
    Launcher.Log("Ready "+ready+" "+await web.ExecuteScriptAsync("JSON.stringify([innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight,document.body.innerText.slice(0,170),window.ciyuHost])"));
    await Task.Delay(550);
    using(var output=File.Create(Path.Combine(Launcher.Folder,"host.png"))){
      await web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
    }
    if(File.Exists(Path.Combine(Launcher.Folder,"studio-only"))){
     await VerifyStudio();
     Launcher.Log("Finished");Close();return;
    }
    if(File.Exists(Path.Combine(Launcher.Folder,"service-only"))){
     await VerifyOnline();
     Launcher.Log("Finished");Close();return;
    }
    if(File.Exists(Path.Combine(Launcher.Folder,"checkin-only"))){
     string result=await web.ExecuteScriptAsync(@"(()=>{
       const q=s=>document.querySelector(s), click=s=>q(s).click();
       const day=q('.checkEntry').dataset.v;
       if (!q('#warning').hidden) return false;
       const done=()=>q('.checkEntry.signed') && !!q('.calday.now.done') &&
         !!JSON.parse(localStorage.getItem('Ciyu.v1')).days[day].checkIn;
       if (done()) return 'restored';
       if (!q('.checkEntry.locked') || q('[data-act=checkIn]')) return false;
       click('[data-act=plan]'); q('#goal').value='1'; click('[data-act=savePlan]');
       click('.primary.start'); click('.revealbtn'); click('.rate.amber');
       click('.revealbtn'); click('.rate.green'); click('[data-act=leave]');
       if (!q('.checkEntry.locked') || !q('.resumeReview')) return false;
       click('.primary.start'); click('.revealbtn'); click('.rate.green');
       click('.results [data-act=checkIn]');
       if (q('#dlgtitle').textContent!=='签到成功') return false;
       click('#pop [data-act=close]'); click('.results [data-act=nav]');
       return done() ? 'signed' : false;
     })()");
     await Task.Delay(650);
     Launcher.Log("CheckIn "+result);
     if(result!="\"signed\""&&result!="\"restored\"")throw new InvalidDataException("Invalid check-in.");
     Launcher.Log("Finished");
     Close();return;
    }
    if(File.Exists(Path.Combine(Launcher.Folder,"migration-only"))){
     string upgrade=await web.ExecuteScriptAsync(@"(()=>{
       const q=s=>document.querySelector(s);
       if(!document.body.innerText.includes('旧版测试词书')||!q('#warning').hidden)return false;
       q('[data-act=profile]').click();q('[data-act=saveProfile]').click();
       const s=JSON.parse(localStorage.getItem('Ciyu.v1'));
       return s.prefs.name==='旧版测试'&&s.prefs.radioDaily&&s.cards.explore.relearn&&s.cards.approach.relearn
        &&s.cards.curious.retired===false&&s.notes.explore.includes('保留注释')&&s.custom[0].words.length===3;
     })()");
     await Task.Delay(900);
     Launcher.Log("Migration "+upgrade);
     if(upgrade!="true")throw new InvalidDataException("Invalid migration.");
     Launcher.Log("Finished");
     Close();return;
    }
    await VerifyRadio();
    // Use local narration in the playback test. Dictionary access is tested separately.
    await web.ExecuteScriptAsync("(()=>{const q=s=>document.querySelector(s);q('[data-act=settings]').click();const t=q('#audioSource');t.value='device';t.dispatchEvent(new Event('change',{bubbles:true}));q('#pop [data-act=close]').click();})()");
    await VerifyVoices();
    await web.ExecuteScriptAsync("document.querySelector('.primary.start').click();document.querySelector('.revealbtn').click();document.querySelector('[data-act=rate][data-v=\"2\"]').click();document.querySelector('[data-act=speak]').click()");
    await Task.Delay(2900);
    Launcher.Log("Pronunciation "+await web.ExecuteScriptAsync("document.querySelector('[data-audio-source]')?.textContent"));
    Launcher.Log("Card transition "+await web.ExecuteScriptAsync("document.body.innerText.slice(0,140)"));
    await web.ExecuteScriptAsync("document.querySelector('[data-act=leave]').click();document.querySelector('[data-act=search]').click();let q=document.querySelector('#q');q.value='island';q.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#searchresults [data-act=online]').click()");
    for(int i=0;i<30;i++){await Task.Delay(400);if(await web.ExecuteScriptAsync("!!document.querySelector('#clips button')")=="true")break;}
    Launcher.Log("Online "+await web.ExecuteScriptAsync("document.querySelector('#onlineBody')?.innerText.slice(0,130)"));
    await web.ExecuteScriptAsync("document.querySelector('[data-act=close]').click();document.querySelector('[data-act=settings]').click();document.querySelector('[data-act=backup]').click();document.querySelector('[data-act=close]').click();document.querySelector('[data-act=nav][data-v=lab]').click();document.querySelector('[data-act=listenSetup]').click();document.querySelector('#readParts').value='all';document.querySelector('[data-act=listenNow]').click()");
    await Task.Delay(3650);
    Launcher.Log("Listening "+await web.ExecuteScriptAsync("document.querySelector('.trackbody')?.innerText.slice(0,170)"));
    await web.ExecuteScriptAsync("document.querySelector('[data-act=playpause]').click()");
    await web.ExecuteScriptAsync("document.querySelector('[data-act=exitlisten]').click();document.querySelector('[data-act=nav][data-v=home]').click();");
    Launcher.Log("Reader home "+await web.ExecuteScriptAsync("document.querySelector('#readingShelf')?.innerText.slice(0,150)"));
    await web.ExecuteScriptAsync("document.querySelector('[data-act=openArticle]').click();document.querySelector('.wordToken').click()");
    Launcher.Log("Reader "+await web.ExecuteScriptAsync("JSON.stringify([document.querySelectorAll('.wordToken').length,document.querySelector('#wordLookup')?.innerText.slice(0,130),isSecureContext,!!navigator.mediaDevices?.getUserMedia,!!window.MediaRecorder])"));
    // No device query in the verifier. Capture only an in-memory synthetic English fixture.
    string sample="";
    using(var fixture=new SpeechSynthesizer())
    using(var buffer=new MemoryStream()){
     foreach(var voice in fixture.GetInstalledVoices()){
      if(!voice.Enabled||voice.VoiceInfo.Culture.TwoLetterISOLanguageName!="en")continue;
      fixture.SelectVoice(voice.VoiceInfo.Name);
      fixture.SetOutputToWaveStream(buffer);fixture.Speak("explore");fixture.SetOutputToNull();
      sample=Convert.ToBase64String(buffer.ToArray());break;
     }
    }
    await web.ExecuteScriptAsync("window.qaAudio='"+sample+"'");
    string fake=await web.ExecuteScriptAsync(@"(()=>{
      if(!navigator.mediaDevices||!self.MediaRecorder||!self.AudioContext)return false;
      const fn=async()=>{const ac=new AudioContext(),dst=ac.createMediaStreamDestination();
      const wave=window.qaAudio;
      const o=wave?ac.createBufferSource():ac.createOscillator();
      if(wave)o.buffer=await ac.decodeAudioData(Uint8Array.from(atob(wave),x=>x.charCodeAt(0)).buffer);
      o.connect(dst);window.qaContext=ac;await ac.resume();o.start(ac.currentTime+.15);return dst.stream;};
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:fn});
      return navigator.mediaDevices.getUserMedia===fn;
    })()");
    Launcher.Log("Synthetic source "+fake);
    if(fake=="true"){
      await web.ExecuteScriptAsync("document.querySelector('[data-act=nav][data-v=home]').click();document.querySelector('[data-act=mode][data-v=\"5\"]').click();document.querySelector('[data-act=play]').click();document.querySelector('[data-act=oralStart]').click()");
      await Task.Delay(1850);
      Launcher.Log("Recording "+await web.ExecuteScriptAsync("document.querySelector('#oralPanel')?.innerText"));
      await web.ExecuteScriptAsync("document.querySelector('[data-act=oralEnd]')?.click()");
      await Task.Delay(300);
      Launcher.Log("Replay "+await web.ExecuteScriptAsync("document.querySelector('#oralPanel')?.innerText"));
      await web.ExecuteScriptAsync("document.querySelector('[data-act=oralCheck]')?.click()");
      for(int q=0;q<70;q++){await Task.Delay(350);if(await web.ExecuteScriptAsync("!!document.querySelector('.saidBack')")=="true")break;}
      Launcher.Log("Local recognition "+await web.ExecuteScriptAsync("document.querySelector('#speechFeedback')?.innerText"));
      await web.ExecuteScriptAsync("document.querySelector('[data-act=oralReplay]')?.click()");
      await Task.Delay(200);
      Launcher.Log("Playback "+await web.ExecuteScriptAsync("document.querySelector('[data-audio-source]')?.textContent"));
      await web.ExecuteScriptAsync("document.querySelector('[data-act=oralJudge][data-v=\"1\"]')?.click();window.qaContext?.close()");
    }
    Launcher.Log("Finished");
   }catch(Exception ex){Launcher.Log(ex.ToString());}
   Close();
  }
#endif
 }
}
