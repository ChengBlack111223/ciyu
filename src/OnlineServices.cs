using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace Ciyu {
 // Only the bundled top-level document can reach this bridge. RSS and generation
 // have separate request paths. Neither cookies nor redirects are accepted.
 sealed class OnlineServices : IDisposable {
  readonly Action<string> reply;
  readonly HttpClient client;
  readonly Dictionary<string,CancellationTokenSource> jobs=new Dictionary<string,CancellationTokenSource>();
  readonly string file=Path.Combine(Launcher.Folder,"ai-credential.bin");
  static readonly Dictionary<string,string> sources=new Dictionary<string,string> {
   {"guardian","https://www.theguardian.com/world/rss"},
   {"france24","https://www.france24.com/en/rss"},
   {"science","https://www.sciencedaily.com/rss/top/science.xml"},
   {"mit","https://news.mit.edu/rss/feed"},
   {"nasa","https://www.nasa.gov/feed/"},
   {"dw","https://rss.dw.com/rdf/rss-en-all"},
   {"nyt","https://rss.nytimes.com/services/xml/rss/nyt/World.xml"}
  };
  public static bool ArticleHost(string host) {
   return host=="www.theguardian.com"||host=="www.france24.com"||host=="www.sciencedaily.com"||
    host=="news.mit.edu"||host=="www.nasa.gov"||host=="science.nasa.gov"||host=="www.dw.com"||host=="www.nytimes.com";
  }
#if CHECK
  // Test binary only. This reserved .invalid address never leaves the host.
  sealed class Fixture : DelegatingHandler {
   public Fixture(HttpMessageHandler inner):base(inner){}
   protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage msg,CancellationToken token){
    if(msg.Headers.Authorization!=null&&msg.Headers.Authorization.Parameter=="test-web-credential-for-check"){
     string payload=await msg.Content.ReadAsStringAsync();
     string url="https://www.nasa.gov/education/learning-with-a-telescope/";
     var item=new {source=1,url=url,title="An Astronomy Class",body="A group of students learned to explore the sky through a small telescope. They began by studying the moon and drawing what they saw. They returned the next evening to compare their drawings.",level="六级",reason="介绍天文观测与课堂活动。"};
     string answer=Json().Serialize(new {articles=new[]{item}});
     object data;
     if(msg.RequestUri.AbsoluteUri=="https://api.openai.com/v1/responses"&&payload.Contains("web_search_call.action.sources")&&payload.Contains("required")){
      data=new {output=new object[]{
       new {type="web_search_call",action=new {sources=new[]{new {url=url}}}},
       new {type="message",content=new[]{new {type="output_text",text=answer,annotations=new[]{new {type="url_citation",url=url,title=item.title}}}}}
      }};
     }else if(msg.RequestUri.AbsoluteUri=="https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation"&&payload.Contains("forced_search")&&payload.Contains("enable_source")){
      data=new {output=new {choices=new[]{new {message=new {content=answer}}},search_info=new {search_results=new[]{new {url=url,title=item.title,index=1}}}}};
     }else return new HttpResponseMessage(HttpStatusCode.BadRequest);
     return JsonResponse(data);
    }
    if(msg.RequestUri.Host!="exercise.invalid")return await base.SendAsync(msg,token);
    string body=await msg.Content.ReadAsStringAsync();
    if(msg.Method!=HttpMethod.Post||msg.RequestUri.AbsolutePath!="/v1/chat/completions"||
       msg.Headers.Authorization==null||msg.Headers.Authorization.Scheme!="Bearer"||
       msg.Headers.Authorization.Parameter!="test-credential-for-check"||
       body.Contains("test-credential-for-check")||!body.Contains("explore")||body.Contains("approach"))
     return new HttpResponseMessage(HttpStatusCode.BadRequest);
    if(body.Contains("Assess the response")){
     return Chat(new {scores=new[]{19,20,21,22},strength="要点清晰。",next="补充一个细节。",
      edits=new[]{new {before="I wants",after="I want",why="主谓一致。"}},
      uses=new[]{new {word="explore",example="We can explore the park.",tip="动词后直接接地点。"}}});
    }
    if(body.Contains("Answer the given English task"))return Chat(new {title="The Park",body="Let us explore the park together on Sunday afternoon. I have heard about a trail that leads to a lake and a quiet village on the hill."});
    if(body.Contains("vocabulary coach"))return Chat(new {words=new[]{new {word="explore",meaning="探索",tip="后接地点名词。"}}});
    var reply=new {
     article=new {title="Learning on an island",body="We explore a small island near our home every summer. The island has a park and two lovely beaches. My best friend and I often meet there after school to watch the ships."},
     writing=new {title="Invite a friend",body="Write an invitation to explore the island together and give two reasons to visit."},
     speaking=new {title="An island visit",body="What new places would you explore with a friend and why?"}
    };
    return Chat(reply);
   }
   static HttpResponseMessage Chat(object content){
    return JsonResponse(new {choices=new[]{new {finish_reason="stop",message=new {content=Json().Serialize(content)}}}});
   }
   static HttpResponseMessage JsonResponse(object response){
    return new HttpResponseMessage(HttpStatusCode.OK){Content=new StringContent(Json().Serialize(response),Encoding.UTF8,"application/json")};
   }
  }
#endif
  static JavaScriptSerializer Json(){
   return new JavaScriptSerializer { MaxJsonLength=4200000,RecursionLimit=16 };
  }
  public OnlineServices(Action<string> send){
   reply=send;
   // The application targets .NET Framework 4.8. Use Windows TLS negotiation
   // and its trust store, including on machines with legacy CLR defaults.
   ServicePointManager.SecurityProtocol=SecurityProtocolType.SystemDefault;
   var handler=new HttpClientHandler { AllowAutoRedirect=false,UseCookies=false,
      AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate };
   HttpMessageHandler transport=handler;
#if CHECK
   transport=new Fixture(handler);
#endif
   client=new HttpClient(transport){ Timeout=TimeSpan.FromSeconds(86),MaxResponseContentBufferSize=1800000 };
  }
  class Account {
   public string provider {get;set;}
   public string endpoint {get;set;}
   public string model {get;set;}
   public string token {get;set;}
   public bool remember {get;set;}
  }
  Account account;
  bool loaded;
  static bool Valid(Account a){
   Uri u;
   return a!=null && Regex.IsMatch(a.provider??"",@"\A(?:deepseek|openai|qwen|custom)\z") &&
    Regex.IsMatch(a.model??"",@"\A[A-Za-z0-9._/:-]{1,120}\z") &&
    Regex.IsMatch(a.token??"",@"\A[!-~]{6,2048}\z") &&
    a.endpoint!=null && a.endpoint.Length<400 && Uri.TryCreate(a.endpoint,UriKind.Absolute,out u)
    && u.Scheme=="https" && String.IsNullOrEmpty(u.UserInfo) && String.IsNullOrEmpty(u.Fragment) &&
    String.IsNullOrEmpty(u.Query) && !u.IsLoopback && u.HostNameType==UriHostNameType.Dns &&
    u.AbsolutePath.EndsWith("/chat/completions",StringComparison.Ordinal);
  }
  // Each persisted credential includes its immutable endpoint. Neither the
  // endpoint nor the secret is ever taken from an imported progress file.
  void Load(){
   if(loaded)return;
   loaded=true;
   if(!File.Exists(file))return;
   if(new FileInfo(file).Length>24576)throw new InvalidDataException();
   byte[] plain=ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser);
   try{
    var item=Json().Deserialize<Account>(Encoding.UTF8.GetString(plain));
    if(!Valid(item)||!item.remember)throw new InvalidDataException();
    account=item;
   }finally{Array.Clear(plain,0,plain.Length);}
  }
  void Store(Account a){
   if(a!=null&&!Valid(a))throw new InvalidDataException();
   if(a==null||!a.remember){
    File.Delete(file);
   }else{
    byte[] plain=Encoding.UTF8.GetBytes(Json().Serialize(a));
    string tmp=file+".new";
    try{
     byte[] cipher=ProtectedData.Protect(plain,null,DataProtectionScope.CurrentUser);
     File.WriteAllBytes(tmp,cipher);
     if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
    }finally{
     Array.Clear(plain,0,plain.Length);
     if(File.Exists(tmp))File.Delete(tmp);
    }
   }
   loaded=true;
   account=a;
  }
  object Settings(){
   if(account==null)return new { ready=false };
   return new {ready=true,provider=account.provider,endpoint=account.endpoint,model=account.model,remember=account.remember};
  }
  static string Field(Dictionary<string,object> data,string key){
   object value;
   return data.TryGetValue(key,out value)?value as string??"":"";
  }
  static object Part(object data,string name) {
   var map=data as Dictionary<string,object>;object item;
   return map!=null && map.TryGetValue(name,out item)?item:null;
  }
  static string TextPart(object data,string name) {return Part(data,name) as string??"";}
  static System.Collections.IList Parts(object data,string name) {
   return Part(data,name) as System.Collections.IList ?? new object[0];
  }
  static void AddSources(List<object> found,System.Collections.IList entries,bool annotations) {
   foreach(var s in entries) {
    if(found.Count>=150)break;
    if(annotations && TextPart(s,"type")!="url_citation")continue;
    var link=TextPart(s,"url");
    if(link.Length<9||link.Length>1800)continue;
    int i;
    Int32.TryParse(Convert.ToString(Part(s,"index")),out i);
    found.Add(new {url=link,title=TextPart(s,"title"),index=i});
   }
  }
  // Drop provider traces and identifiers before the app receives any result.
  static object ProjectSearch(object data,string provider,string token) {
   var sources=new List<object>();var text=new StringBuilder();
   if(provider=="openai"){
    foreach(var part in Parts(data,"output")){
     if(TextPart(part,"type")=="message")foreach(var group in Parts(part,"content")){
      if(TextPart(group,"type")!="output_text")continue;
      text.AppendLine(TextPart(group,"text"));
      AddSources(sources,Parts(group,"annotations"),true);
     }
     if(TextPart(part,"type")=="web_search_call")
      AddSources(sources,Parts(Part(part,"action"),"sources"),false);
    }
   }else{
    object output=Part(data,"output");
    AddSources(sources,Parts(Part(output,"search_info"),"search_results"),false);
    var choices=Parts(output,"choices");
    if(choices.Count>0) {
     var message=Part(choices[0],"message");
     text.Append(TextPart(message,"content"));
     foreach(var chunk in Parts(message,"content")) text.AppendLine(TextPart(chunk,"text"));
    } else text.Append(TextPart(output,"text"));
   }
   if(sources.Count==0)return null;
   var projection=new {text=text.ToString(),sources=sources};
   if(text.Length<5||text.Length>26000||Json().Serialize(projection).Contains(token))throw new InvalidDataException();
   return projection;
  }
  static object HostedBody(Account account,Dictionary<string,object> data){
   string instruction=Field(data,"instruction"),input=Field(data,"input");
   if(account.provider=="openai")return new {
    model=account.model,store=false,instructions=instruction,input=input,
    tools=new[]{new {type="web_search"}},tool_choice="required",include=new[]{"web_search_call.action.sources"}
   };
   return new {model=account.model,
    input=new {messages=new[]{new {role="system",content=instruction},new {role="user",content=input}}},
    parameters=new {result_format="message",enable_search=true,enable_thinking=false,
     search_options=new {forced_search=true,enable_source=true,search_strategy="turbo"}}};
  }
  void Report(string id,object value,string error){
   reply("service "+Json().Serialize(new {id=id,value=value,error=error}));
  }
  static string HttpError(HttpStatusCode status){
   int n=(int)status;
   return n==401||n==403?"auth":n==402?"balance":n==429?"limit":
    n>=300&&n<400?"redirect":n==400||n==404||n==422?"model":"server";
  }
  public async void Receive(string raw) {
   string id="",op="",feed="";
   CancellationTokenSource cancel=null;
   try{
    if(raw.Length>240000)return;
    var data=Json().Deserialize<Dictionary<string,object>>(raw);
    id=Field(data,"id");op=Field(data,"op");
    if(!Regex.IsMatch(id,@"\A[a-z0-9-]{1,48}\z"))return;
    if(op=="cancel"){
     CancellationTokenSource active;
     if(jobs.TryGetValue(id,out active))active.Cancel();
     return;
    }
    if(jobs.ContainsKey(id))return;
    if(op=="status"||op=="configure"||op=="forget"){
     if(op=="status")Load();
     else if(op=="forget")Store(null);
     else {
      var next=Json().Deserialize<Account>(raw);
      if(String.IsNullOrEmpty(next.token)&&account!=null&&next.endpoint==account.endpoint&&next.provider==account.provider)
       next.token=account.token;
      Store(next);
     }
     Report(id,Settings(),null);
     return;
    }
    bool news=op=="news",search=op=="webfind",index=op=="webindex";
    if(!news&&!search&&!index&&op!="complete")return;
    string address="";
    Account used=account;
    if(news){
     feed=Field(data,"source");
     if(!sources.TryGetValue(feed,out address)){ Report(id,null,"source");return; }
    }else if(index) {
     address="https://api.tavily.com/search";
     if(!Regex.IsMatch(Field(data,"token"),@"\Atvly-[a-zA-Z0-9_-]{8,240}\z") ||
       Field(data,"query").Length>250){Report(id,null,"indexKey");return;}
    }else{
     if(used==null||used.endpoint!=Field(data,"endpoint")||used.model!=Field(data,"model")){
      Report(id,null,"missing");return;
     }
     address=used.endpoint;
     if(search){
      if(used.provider=="openai"&&used.endpoint=="https://api.openai.com/v1/chat/completions")
       address="https://api.openai.com/v1/responses";
      else if(used.provider=="qwen"&&used.endpoint=="https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions")
       address="https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation";
      else {Report(id,null,"model");return;}
     }
    }
    cancel=new CancellationTokenSource(news?11500:index?25000:78000);
    jobs.Add(id,cancel);
    using(var request=new HttpRequestMessage(news?HttpMethod.Get:HttpMethod.Post,address)){
     request.Headers.UserAgent.ParseAdd("Ciyu/2.4 (English learning reader)");
     if(news) request.Headers.TryAddWithoutValidation("Accept","application/rss+xml, application/xml, text/xml, */*");
     else if(index || search) {
      request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",index?Field(data,"token"):used.token);
      object payload=index?(object)new {query=Field(data,"query"),search_depth="basic",topic="general",max_results=8,include_answer=false,include_raw_content=false}:HostedBody(used,data);
      request.Content=new StringContent(Json().Serialize(payload),Encoding.UTF8,"application/json");
     }else {
      request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",used.token);
      var body=new Dictionary<string,object>{
        {"model",used.model},{"stream",false},
        {"messages",new[]{new {role="system",content=Field(data,"instruction")},new {role="user",content=Field(data,"input")}}}
      };
      if(used.provider=="deepseek")body["thinking"]=new {type="disabled"};
      request.Content=new StringContent(Json().Serialize(body),Encoding.UTF8,"application/json");
     }
     using(var response=await client.SendAsync(request,HttpCompletionOption.ResponseContentRead,cancel.Token)){
      #if CHECK
      if(news)Launcher.Log("RSS "+feed+" HTTP "+(int)response.StatusCode);
      #endif
      if(!response.IsSuccessStatusCode){Report(id,null,HttpError(response.StatusCode));return;}
      var bytes=await response.Content.ReadAsByteArrayAsync();
      if(bytes.Length>(news?1550000:index?500000:search?650000:160000)){Report(id,null,"size");return;}
      #if CHECK
      if(news)Launcher.Log("RSS "+feed+" bytes "+bytes.Length);
      #endif
      string result=Encoding.UTF8.GetString(bytes).TrimStart('\uFEFF');
      if(!news && !index) {
       if(account!=used){Report(id,null,"changed");return;}
       if(search) {
        var value=ProjectSearch(Json().DeserializeObject(result),used.provider,used.token);
        cancel.Token.ThrowIfCancellationRequested();
        Report(id,value,value==null?"sources":null);
        return;
       }
       // Return only message text. Error bodies, identifiers, tokens and
       // reasoning traces are not exposed to the document or to logs.
       var parsed=Json().Deserialize<Dictionary<string,object>>(result);
       var options=(System.Collections.IList)parsed["choices"];
       var first=(Dictionary<string,object>)options[0];
       if(Field(first,"finish_reason")=="length"){Report(id,null,"size");return;}
       var message=(Dictionary<string,object>)first["message"];
       result=Field(message,"content");
       if(result.Length>16000||result.Length<5||result.Contains(used.token)){Report(id,null,"format");return;}
      }
      cancel.Token.ThrowIfCancellationRequested();
      Report(id,result,null);
     }
    }
   }catch(OperationCanceledException){Report(id,null,"timeout");}
    catch(HttpRequestException){
     #if CHECK
     if(op=="news") Launcher.Log("RSS "+feed+" network failure");
     #endif
     Report(id,null,"network");
    }
    catch(Exception){if(id!="")Report(id,null,op=="complete"||op=="webfind"?"format":op=="news"||op=="webindex"?"network":"vault");}
   finally{
    if(cancel!=null){jobs.Remove(id);cancel.Dispose();}
   }
  }
  public void Dispose(){
   foreach(var job in new List<CancellationTokenSource>(jobs.Values))job.Cancel();
   client.Dispose();
   account=null;
  }
 }
}
