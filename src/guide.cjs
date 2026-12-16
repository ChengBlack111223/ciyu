// Publish the illustrated, offline quick-start guide next to the single-file application.
const fs = require('node:fs');
const read = (path) => fs.readFileSync(path, 'utf8');
const media = (path, mime = 'image/webp') => 'data:' + mime + ';base64,' + fs.readFileSync(path).toString('base64');
const html = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const link = (href, title) => `<a target="_blank" rel="noopener noreferrer" href="${html(href)}">${html(title)}</a>`;
const icon = (d, size = 19) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${d}"/></svg>`;
const audioIcon = icon('M11 4 5.7 8H3v8h2.7l5.3 4V4ZM15 8c2.6 2.2 2.6 5.8 0 8M18 5c4.2 3.8 4.2 10.2 0 14');
const right = icon('M4 12h16m-7-7 7 7-7 7', 16);
const full = icon('M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6', 16);
const close = icon('M6 6l12 12M18 6 6 18', 21);
const shots = [
  [
    'courses',
    '选词书',
    '从 28 本词书里选一本',
    [
      '点「词书馆 → 新上架 16」。可以搜专八、牛津、编程或医疗，也可以按学习方向筛选。',
      '点书名浏览单词。打开 class 试试「对照其他词义」，在程序员英语里它表示“类”，在人工智能英语里表示“类别”。',
      '点「选用词书」开始学习。换书后同一个词共享进度，原来词书里到期的词也会照常复习。',
    ],
    '新上架词书的前两行分别是考试词汇和 B1 到 C2 四个级别。',
  ],
  [
    'study',
    '背单词',
    '先回忆，再选熟悉程度',
    [
      '从首页点「开始学习」。想好意思再按空格翻卡，点喇叭听发音，点「换一句」看别的用法。',
      '选「遗忘」或「模糊」后，这个词会在今天反复出现。连续两次选「认识」，它才会排到以后的复习里。',
      '点「熟悉」永久免学，误点按 Z 撤销。完成今天的全部背词任务后，点「立即签到」。',
    ],
    '展开卡片后可以看到例句、拆词记忆和四档评分。',
  ],
  [
    'read',
    '读文章',
    '把读到的词带回今天',
    [
      '首页按词书难度每天推荐 1 至 3 篇。点「换一批」更换整组。想多读几篇报道，可以点「时事新闻」。',
      '点一下 computers 就能查到 computer。想记整个短语，点「选词组」再点末尾的词。',
      '点「加入今日学习」，原句会一起保存，今天原定的新词数不变。读到末尾，可以标记已读。',
    ],
    '在 Machine learning 节选中点 computers，右侧可查看单数形式并加入学习。',
  ],
  [
    'radio',
    '听原声',
    '用同一句话，练耳朵和嘴巴',
    [
      '在首页「原声精听」里挑一段 VOA Learning English 往期节目，先切到「盲听」听一遍。',
      '点时间跳到那一句，打开「单句」反复听。点「听写」，看看自己漏了哪些词。',
      '切回「双语」核对意思，再点「跟读」模仿原声的停顿和重音。下次打开会接着上次的位置播放。',
    ],
    '原声精听中双语对照、同步标词、逐句听写和跟读的入口。',
  ],
  [
    'oral',
    '练口语',
    '听一次示范，读给自己听',
    [
      '在「练习室」选择「口语跟读」。也可以搜索 record，在动词读音旁点「跟读此音」。',
      '听完示范后，点「开始录音」再读。读完按空格结束。可以听自己的录音，也可以和示范对比。',
      '用「识别我读的英文」检查有没有漏词。转写只在本机进行，重音和节奏请听回放自评。',
    ],
    '以动词 record 为例，选择正常或慢速示范，在麦克风按钮处开始跟读。',
  ],
  [
    'search',
    '智能搜文',
    '从感兴趣的话题开始',
    [
      '在首页点「AI 搜文」或到练习室打开「AI 智能搜文」。输入中文或英文主题，点「搜文章」。',
      '支持联网的 OpenAI、通义千问模型可搜全网。也可多站检索，或另填 Tavily 搜索密钥。无密钥可本机估级。',
      '按四级、六级、雅思、托福等参考难度筛选。留意原文节选、摘要和 AI 导读的区别，点来源查看原文。',
    ],
    '以文化为主题的智能搜文界面，支持选择检索方式与设置 API Key。',
  ],
  [
    'extract',
    '阅读摘词',
    '把新词连同语境一起带走',
    [
      '在「练习室 → 阅读摘词」粘贴英文。已有文章也能直接在精读页点「按词书摘词」。',
      '点「AI 按词书摘词」查看词书匹配、文中义和原句。想只学当前词表中的词，勾选「仅限本书收录」。',
      '选好后点「加入今日学习」，也能收藏或生成词书。不想把文章发给模型时，用本地提取。图中为模拟示例。',
    ],
    '文章摘词示例，explored 对应词书词 explore，示例同时显示另一条同级推荐。',
  ],
  [
    'create',
    'AI 创作',
    '把今日新词写进你的表达',
    [
      '在「设置 → AI 服务与密钥」选择服务商，填好模型和自己的 API Key。保存设置不会调用模型。',
      '学完今天的新词和复习后，从首页、结算页或练习室打开「AI 创作」。选词后再点生成，每次 AI 请求可能计费。',
      '可以生成英文短文、作文题和口语题。作文草稿自动保存在本机，绿色词表示已经用到。范文使用原题和选词。图中为模拟示例。',
    ],
    'AI 作文练习示例。输入草稿后，下方显示已用词和可用词。',
  ],
  [
    'review',
    'AI 批改',
    '读懂建议，再试一次',
    [
      '点「AI 批改作文」看分项反馈、逐句修改和目标词用法。可以改写后再交，也能点「生成范文」。',
      '口语题可录 90 秒。核对本机转写后点「AI 口语批改」，也能勾选录完自动批改，再听参考回答。',
      '录音留在本机。批改会提交回答文字与计时信息，不能评定口音。评分只作参考，图中为模拟结果。',
    ],
    '模拟批改记录，展示分项分数、逐句理由与词汇建议。',
  ],
];
const slides = shots
  .map(
    (
      [id, label, title, steps, alt],
      i,
    ) => `<article id="panel-${id}" role="tabpanel" aria-labelledby="tab-${id}" ${i ? 'hidden' : ''}>
 <section class="steps"><h2>${title}</h2><ol>${steps.map((t) => '<li>' + html(t) + '</li>').join('')}</ol></section>
 <button class="zoom" type="button" aria-label="放大${label}实图"><img width="1280" height="800" alt="${alt}" src="${media('preview/' + id + '.webp')}"><span>${full} 放大</span></button>
</article>`,
  )
  .join('');
const inline = (s) =>
  html(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>');
const block = (s) => {
  const rows = s.trim().split('\n');
  if (s.startsWith('|'))
    return (
      '<div class="scroll"><table>' +
      rows
        .filter((_, i) => i !== 1)
        .map((r, i) => {
          const tag = i ? 'td' : 'th';
          return (
            '<tr>' +
            r
              .split('|')
              .slice(1, -1)
              .map((c) => `<${tag}>${inline(c.trim())}</${tag}>`)
              .join('') +
            '</tr>'
          );
        })
        .join('') +
      '</table></div>'
    );
  const el = s.startsWith('- ') ? 'ul' : s.startsWith('1. ') ? 'ol' : '';
  if (el)
    return `<${el}>` + rows.map((l) => '<li>' + inline(l.replace(/^(?:-|\d+\.) /, '')) + '</li>').join('') + `</${el}>`;
  return '<p>' + inline(s) + '</p>';
};
const chapters = read('README.md').replace(/\r/g, '').split('\n## 从源码构建')[0].split('\n## ').slice(1);
if (chapters.length !== 8) throw Error('Review guide sections');
const manual = chapters
  .map((s, i) => {
    const [name, ...rest] = s.trim().split('\n\n');
    return `<details id="manual${i}"><summary>${html(name)}</summary><div class="copy">${rest.map(block).join('')}</div></details>`;
  })
  .join('');
const source = require('./sense-audio.json'),
  sounds = require('./sense-recordings.json');
const words = read('phonetics.txt')
  .split(/\r?\n/)
  .map((l) => l.split('|'));
const zh = Object.fromEntries(
  read('sense-zh.txt')
    .split(/\r?\n/)
    .map((l) => l.split('|'))
    .map(([key, ...rest]) => [key, rest]),
);
const pairs = [
  ['record', '名词重音在前，动词重音在后。'],
  ['lives', '“居住”是短元音，“生活、生命”是双元音。'],
]
  .map(([k, note], index) => {
    const senses = words.filter(([w]) => w === k);
    if (senses.length !== 2) throw Error(k);
    let sources = [];
    const items = senses
      .map(([, us, uk, desc, sentence], i) => {
        const v = source[k][i],
          au = sounds[v.url];
        if (v.accent !== '美' || !au || !zh[k][i]) throw Error('Missing example ' + k);
        sources.push(
          link(v.source, desc.split(' · ')[0]) +
            ' · ' +
            (v.licenseUrl ? link(v.licenseUrl, v.license) : html(v.license)),
        );
        const tag = desc.split(' · ')[0];
        return `<div class="sense">
   <button type="button" class="play" data-sound="${index * 2 + i}" aria-label="听 ${k} ${tag}的美式读音" aria-pressed="false">${audioIcon}<span>/${us}/</span></button><audio src="data:${au.mime};base64,${au.data}" preload="none"></audio>
   <div><p lang="en">${html(sentence).replace(k, '<b>' + k + '</b>')}</p><small>${html(zh[k][i])}</small></div>
  </div>`;
      })
      .join('');
    return `<div class="pair"><h3 lang="en">${k} <span>美式</span></h3><p>${note}</p>${items}<p class="by">${html(source[k][0].artist)} 录音　${sources.join('　')}</p></div>`;
  })
  .join('');
const refs = [
  link('https://tatoeba.org/en/sentences/show/7137094', 'Tatoeba 英文例句 · CK') +
    '，' +
    link('https://creativecommons.org/licenses/by/2.0/fr/', 'CC BY 2.0 FR') +
    '，词屿补译。',
  link(
    'https://simple.wikipedia.org/w/index.php?oldid=11052729',
    'Simple English Wikipedia 贡献者 · Machine learning',
  ) +
    '，节选并标注，正文按 ' +
    link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0') +
    ' 共享。',
  link(
    'https://learningenglish.voanews.com/a/knee-jerk-when-you-are-not-in-control-/7937763.html',
    'VOA Learning English · Knee Jerk and Gut Reactions',
  ) + '，2025 年 1 月 18 日节目选段。',
  '多音词来自 Wikimedia Commons，保留原始录音。上方每条均附作者、原始文件与许可。',
  '四段例句由词屿 Windows 版使用 ' +
    link('https://huggingface.co/hexgrad/Kokoro-82M', 'Kokoro-82M') +
    ' 合成，采用原始播放速度。',
  '部分构词参考 ' +
    link('https://github.com/hugomailhot/MorphoLex-en', 'MorphoLex-en') +
    '，相应改编内容按 ' +
    link('https://creativecommons.org/licenses/by-nc-sa/4.0/', 'CC BY-NC-SA 4.0') +
    ' 共享。完整来源见应用内「设置」。',
]
  .map((r) => '<li>' + r + '</li>')
  .join('');

const demos = [
  ['af_heart', 'Heart', '美式女声'],
  ['am_michael', 'Michael', '美式男声'],
  ['bf_emma', 'Emma', '英式女声'],
  ['bm_george', 'George', '英式男声'],
]
  .map(
    ([f, name, part], i) =>
      `<div><button type="button" class="speaker" data-sound="${4 + i}" aria-label="听 ${name}，${part}" aria-pressed="false">${audioIcon}<span>${name}<small>${part}</small></span></button><audio preload="none" src="${media('preview/' + f + '.wav', 'audio/wav')}"></audio></div>`,
  )
  .join('');
const css = `
:root{color-scheme:light;--paper:#fff;--text:#173934;--note:#536f6c;--ink:#006e63;--mint:#e1f5ef;--line:#dce8e5;--accent:#008574;--bg:#f5f9f7;--quiet:#edf4f1}
*{box-sizing:border-box}
html{scroll-padding-top:20px}
[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--text);font:15px/1.75 'Segoe UI','Microsoft YaHei UI','PingFang SC',sans-serif;-webkit-font-smoothing:antialiased}
button,a,input{font:inherit}
button{cursor:pointer;border:0;background:transparent;color:inherit;padding:0;text-align:inherit}
button,a{-webkit-tap-highlight-color:transparent;touch-action:manipulation}
a{color:var(--ink);text-underline-offset:3px}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid #d7851c;outline-offset:3px;border-radius:8px}
p,h1,h2,h3{margin:0}
h1,h2,h3{line-height:1.35;letter-spacing:-.02em}
h1{font-size:clamp(28px,3.2vw,40px);margin-bottom:10px}
h2{font-size:23px}
small,.by{font-size:13px;color:var(--note)}
header{background:var(--paper);border-bottom:1px solid var(--line)}
.wrap{max-width:1176px;padding:0 28px;margin:auto}
.bar,.links,.brand,.go,.intro,.toc,.tabs,.zoom span,.play,.pair h3,.quiz,.choice,.again,.smallBtn{display:flex;align-items:center}
.bar,.intro,.toc{justify-content:space-between;gap:22px}
.bar{min-height:72px}
.brand{font-size:23px;font-weight:750;gap:8px;white-space:nowrap}
.brand small{font-size:13px;line-height:19px;border-left:1px solid var(--line);margin-left:9px;padding-left:17px;font-weight:500}
.links{gap:28px;font-size:14px;font-weight:550}
.links a{color:var(--note);text-decoration:none}
.links a:hover{color:var(--ink)}
.links .go{color:#fff;background:#00816f;gap:8px;border-radius:12px;padding:9px 16px}
.links .go:hover,.links .go:focus-visible{color:#fff;background:#006c5d}
.intro{padding:37px 2px 30px}
.intro p{color:var(--note);max-width:790px;font-size:15px}
.intro b{color:var(--ink)}
.intro img{width:139px;height:auto;margin:0 10px 0 20px}
.tour,.pair,.manual{background:var(--paper);border:1px solid var(--line);border-radius:23px;box-shadow:0 5px 23px #02383504}
.tour{padding:0 23px 23px}
.tabs{gap:8px;justify-content:space-between;min-height:67px;margin:0 8px 22px;border-bottom:1px solid var(--line)}
.tabs button{position:relative;min-height:66px;font-weight:650;flex:none;color:var(--note)}
.tabs span{font-size:13px;margin-right:8px;font-variant-numeric:tabular-nums;font-weight:500}
.tabs button[aria-selected=true],.tabs button:hover{color:var(--ink)}
.tabs button[aria-selected=true]:after{position:absolute;inset:auto 0 0;height:3px;border-radius:3px;content:'';background:var(--accent)}
article{display:grid;grid-template-columns:minmax(282px,1fr) minmax(0,1.99fr);align-items:center;gap:24px}
.steps{padding:12px 9px}
.steps h2{margin-bottom:25px;font-size:clamp(21px,1.9vw,25px)}
.steps ol{padding:0;list-style:none;counter-reset:point;margin:0}
.steps li{position:relative;padding-left:35px;counter-increment:point}
.steps li+li{margin-top:20px}
.steps li:before{content:counter(point);display:grid;place-items:center;font-family:'Segoe UI',sans-serif;font-size:13px;font-weight:650;position:absolute;top:1px;left:0;line-height:24px;width:24px;height:24px;color:var(--ink);background:var(--mint);border-radius:50%}
.zoom{border-radius:15px;overflow:hidden;position:relative;cursor:zoom-in;display:block;border:1px solid var(--line);width:100%}
.zoom img{width:100%;height:auto;display:block}
.zoom span{gap:6px;position:absolute;right:11px;bottom:11px;color:var(--text);background:var(--paper);box-shadow:0 2px 8px #163b3620;font-size:12px;border-radius:9px;padding:5px 10px}
.zoom:hover span,.smallBtn:hover{color:var(--ink);background:var(--mint)}
dialog{width:min(96vw,1280px);border:0;border-radius:16px;max-width:100%;max-height:94dvh;padding:0;background:var(--paper);color:var(--text);overflow:auto}
dialog::backdrop{background:#071c1acf}
dialog img{display:block;width:100%}
dialog button{right:14px;top:14px;position:absolute;display:grid;place-items:center;width:42px;height:42px;background:var(--paper);box-shadow:0 2px 12px #17383122;border:1px solid var(--line);border-radius:50%}
body:has(dialog[open]){overflow:hidden}
.toc{margin:44px 1px 19px}
.toc p{margin-top:6px;color:var(--note)}
.pairs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.pair{padding:24px 28px}
.pair h3{font:600 30px/1.1 Georgia,serif;gap:12px}
.pair h3 span{font:500 12px/22px 'Microsoft YaHei UI',sans-serif;letter-spacing:0;border-radius:6px;padding-inline:7px;color:var(--ink);background:var(--mint)}
.pair h3+p{font-size:14px;margin:9px 0 12px;color:var(--note)}
.sense{border-top:1px solid var(--line);padding-block:13px;display:grid;grid-template-columns:117px auto;align-items:center;gap:16px}
.sense p[lang]{font:18px/1.35 Georgia,serif}
.sample{margin-top:20px;background:var(--paper);border:1px solid var(--line);border-radius:22px;padding:23px 28px;display:grid;grid-template-columns:auto minmax(420px,1fr);align-items:center;gap:22px}
.sample h3{font-size:17px;margin-bottom:9px}
.sample .example{font:20px/1.45 Georgia,serif;letter-spacing:-.01em}
.sample aside{font-size:13px;color:var(--note);margin-top:7px}
.speakers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.speaker{background:var(--quiet);border:1px solid transparent;padding:13px 7px;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:74px;border-radius:14px;font-weight:650;line-height:1.5}
.speaker svg{color:var(--ink);flex-shrink:0}
.speaker small{display:block;font-size:12px;font-weight:450}
.speaker:hover{border-color:var(--accent)}
.speaker[aria-pressed=true]{background:#007463;color:white}
.speaker[aria-pressed=true] small,.speaker[aria-pressed=true] svg{color:white}
@media(max-width:1024px){.sample{grid-template-columns:minmax(0,1fr);gap:16px}}
@media(max-width:630px){.speakers{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.sample{padding:18px 15px;margin-top:14px;border-radius:17px}.sample .example{font-size:18px}.speaker{padding:10px 6px;min-height:66px}}
.sense b,.by a{color:var(--ink)}
.play,.smallBtn,.again,.choice{background:var(--mint);font-weight:600;gap:7px;color:var(--ink);border-radius:12px;justify-content:center;min-height:45px;padding:6px 12px}
.play{font:16px 'Segoe UI',Arial,sans-serif}
.play:hover,.play[aria-pressed=true],.again:hover,.again[aria-pressed=true],.choice:hover{background:#007c6c;color:white}
.by{margin-top:1px;font-size:12px}
.smallBtn{background:var(--paper);border:1px solid var(--line);padding-inline:15px;white-space:nowrap}
.quiz{gap:12px;flex-wrap:wrap;padding:18px 20px;background:var(--quiet);border-radius:18px;margin-bottom:16px}
.choice{background:var(--paper);border:1px solid var(--line)}
.choice:disabled{cursor:default}
.choice[aria-pressed=true]{color:#fff;background:#007763}
[data-state=miss] .choice[aria-pressed=true]{background:#ab552c}
#verdict{font-size:14px}
#message{color:var(--note);margin:8px 0 0;font-size:13px}
.manual{padding:2px 26px}
details+details{border-top:1px solid var(--line)}
summary{padding:19px 0;cursor:pointer;display:flex;align-items:center;justify-content:space-between;position:relative;font-size:17px;font-weight:650;gap:12px}
summary::-webkit-details-marker{display:none}
summary:after{content:'+';font-size:22px;line-height:1;color:var(--ink);font-weight:400}
details[open] summary:after{content:'−'}
summary:hover,details[open] summary{color:var(--ink)}
.copy{max-width:940px;line-height:1.9;overflow-wrap:anywhere;padding:0 0 24px}
.copy p+p,.copy>p:not(:first-child){margin-top:13px}
.copy ul,.copy ol{padding-left:24px;margin-top:0}
.copy li+li{margin-top:9px}
.copy code{font:14px/1.4 Consolas,monospace;background:var(--quiet);border-radius:6px;padding:2px 5px}
.copy strong{color:var(--ink)}
.scroll{overflow:auto}
table{width:100%;border-collapse:collapse;font-size:14px;line-height:1.6;text-align:left}
td,th{padding:8px 11px;border:1px solid var(--line)}
th{background:var(--quiet)}
td:first-child{white-space:nowrap}
footer{display:flex;justify-content:space-between;gap:12px;padding:28px 0 38px;color:var(--note);font-size:13px}
footer a{text-decoration:none}
@media(max-width:980px){
 article{grid-template-columns: minmax(243px, .83fr) minmax(0,1.5fr);gap:18px}
 .steps{padding:0}
 .steps h2{margin-bottom:16px}
 .steps li{font-size:14px}
 .steps li+li{margin-top:14px}
 .pair{padding:21px}
 .sense{gap:11px;grid-template-columns:107px auto}
 .play{font-size:15px;padding-inline:5px}
}
@media(max-width:950px){
 .links{gap:16px}.links a[href="#start"]{display:none}
 .tour{padding-inline:20px}
 article{grid-template-columns:minmax(0,1fr)}
 .steps{padding:0 6px}
 .tabs{margin-inline:3px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 9px}
 .tabs button{min-height:47px;justify-content:center;text-align:center;font-size:14px}
 .intro img{width:110px;margin-left:0}
 .pairs{grid-template-columns:1fr;gap:14px}
 .intro{padding:28px 0 25px}
 .pair{padding:21px 25px}
 .zoom{max-width:100%}
 .toc{margin-top:34px}
}
@media(max-width:630px){
 .wrap{padding:0 16px}
 .bar{gap:10px;min-height:62px}
 .brand{font-size:19px}.brand img{width:29px;height:auto}.brand small,.links a[href^="#"]{display:none}
 .intro img{display:none}
 .links{gap:9px;font-size:13px}
 .links .go{padding-inline:11px}
 .intro p,.toc p{font-size:14px}
 .tour{padding:0 15px 15px}
 .tour,.pair,.manual{border-radius:17px}
 .tabs{gap:0;justify-content:space-between;min-height:52px;margin-bottom:18px}
 .tabs button{min-height:44px;font-size:14px}
 .tabs span{display:none}
 .steps{padding-inline:1px}
 .steps li{padding-left:29px}
 .steps li:before{width:21px;height:21px;line-height:21px;font-size:12px}
 .zoom span{right:5px;bottom:6px;padding:3px 5px;gap:3px}
 h2,.steps h2{font-size:20px}
 .pair{padding:19px 16px}
 .sense{grid-template-columns:103px auto}
 .sense p[lang]{font-size:16px}
 .manual{padding-inline:17px}
 .toc{align-items:flex-start;flex-direction:column;gap:10px;margin:29px 0 15px}
 .quiz{gap:9px;padding:13px}
 .smallBtn,.again,.choice{font-size:14px;min-height:42px}
 .again{width:100%}.choice{flex:auto}
 .copy{font-size:14px}
 .copy ul,.copy ol{padding-left:19px}
 td,th{padding:6px;font-size:13px}
 summary{font-size:15px}
}
@media(max-width:370px){
 .wrap{padding-inline:11px}.steps li{padding-left:27px}
 .intro h1{font-size:25px}
 .tabs{column-gap:2px;margin-inline:0} .tabs button{font-size:13px}
 .sense{grid-template-columns:96px auto;gap:9px}
 .pair{padding-inline:13px}
 .play{font-size:14px}
}
@media(prefers-color-scheme:dark){
 :root{--paper:#193431;--text:#eff9f6;--note:#b4cbc6;--ink:#86e2cc;--mint:#254943;--line:#33514d;--accent:#61d7bb;--bg:#102724;--quiet:#22443f;color-scheme:dark}
}
@media print{
 .links,.tabs,.zoom span,.toc button,.quiz,dialog,footer{display:none!important}
 article[hidden]{display:grid!important}
 article{page-break-inside:avoid;margin:18px 0}
 .wrap{max-width:none}
}
`;

function attachGuide() {
  const all = (s) => Array.from(document.querySelectorAll(s));
  const $ = (id) => document.getElementById(id);
  if (location.pathname.endsWith('/guide.html')) $('launch').setAttribute('href', './index.html');
  const tabs = all('[role=tab]');
  function show(index) {
    for (const [i, b] of tabs.entries()) {
      b.setAttribute('aria-selected', String(i === index));
      b.tabIndex = i === index ? 0 : -1;
      $(b.getAttribute('aria-controls')).hidden = i !== index;
    }
  }
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => show(i));
    b.addEventListener('keydown', (e) => {
      const n = tabs.length;
      let j = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
      if (!Number.isInteger(j)) return;
      e.preventDefault();
      show(j);
      tabs[j].focus();
    });
  });
  const light = $('light');
  for (const b of all('.zoom'))
    b.addEventListener('click', () => {
      const im = b.querySelector('img').cloneNode();
      im.removeAttribute('width');
      im.removeAttribute('height');
      light.querySelector('figure').replaceChildren(im);
      light.showModal();
    });
  light.addEventListener('click', (e) => {
    if (e.target === light || e.target.closest('button')) light.close();
  });
  const clips = all('audio'),
    controls = all('[data-sound]'),
    message = $('message');
  let active = null,
    now = null,
    token = 0;
  function stop() {
    token++;
    if (now) {
      now.pause();
      now.currentTime = 0;
    }
    if (active) active.setAttribute('aria-pressed', 'false');
    active = null;
    now = null;
  }
  async function hear(n, btn) {
    stop();
    const seq = token;
    now = clips[n];
    active = btn;
    btn.setAttribute('aria-pressed', 'true');
    message.textContent = '';
    try {
      await now.play();
    } catch {
      if (token === seq) {
        stop();
        message.textContent = '当前浏览器无法播放这段录音，请用较新的 Chrome 或 Edge 打开指南。';
      }
    }
  }
  clips.forEach((c) =>
    c.addEventListener('ended', () => {
      if (c === now) stop();
    }),
  );
  controls.forEach((btn, n) =>
    btn.addEventListener('click', () => {
      if (n >= 4 && active === btn) {
        stop();
        return;
      }
      hear(n, btn);
    }),
  );
  window.addEventListener('pagehide', stop);
  const quiz = $('quiz'),
    quizBtn = $('quizBtn'),
    choices = all('.choice'),
    verdict = $('verdict'),
    again = $('again');
  const names = ['名词 · 记录', '动词 · 录制', '动词 · 居住', '名词 · 生活'];
  const notes = ['重音放在前面。', '留意后面重读的 cord。', '听中间短促的 /ɪ/。', '留意 /aɪ/ 的滑动。'];
  let chosen = -1,
    bag = [],
    played = 0,
    right = 0;
  function next() {
    stop();
    quiz.hidden = false;
    verdict.textContent = '';
    quiz.removeAttribute('data-state');
    if (!bag.length) {
      bag = [0, 1, 2, 3];
      right = played = 0;
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    chosen = bag.pop();
    $('word').textContent = played + 1 + ' / 4　' + (chosen < 2 ? 'record' : 'lives');
    choices.forEach((b, i) => {
      b.setAttribute('aria-pressed', 'false');
      b.disabled = false;
      b.textContent = names[(chosen & ~1) + i];
    });
    quizBtn.textContent = '结束听辨';
    $('next').hidden = true;
    again.focus({ preventScroll: true });
    hear(chosen, again);
  }
  function quit() {
    stop();
    quiz.hidden = true;
    bag = [];
    chosen = -1;
    quizBtn.textContent = '听音猜词义';
    quizBtn.focus({ preventScroll: true });
  }
  quizBtn.addEventListener('click', () => (quiz.hidden ? next() : quit()));
  again.addEventListener('click', () => hear(chosen, again));
  $('next').addEventListener('click', next);
  choices.forEach((b, i) =>
    b.addEventListener('click', () => {
      if (b.disabled) return;
      const good = (chosen & 1) === i;
      quiz.dataset.state = good ? 'right' : 'miss';
      b.setAttribute('aria-pressed', 'true');
      choices.forEach((c) => (c.disabled = true));
      played++;
      right += Number(good);
      verdict.textContent =
        (good ? '听对了。' : '这次读的是“' + names[chosen] + '”。') +
        notes[chosen] +
        (bag.length ? '' : ' 这一轮答对 ' + right + ' / 4。');
      $('next').textContent = bag.length ? '下一题' : '再来一轮';
      $('next').hidden = false;
      $('next').focus({ preventScroll: true });
    }),
  );
  const toggle = $('fold'),
    details = all('.manual details');
  function reflect() {
    toggle.textContent = details.every((d) => d.open) ? '全部收起' : '全部展开';
  }
  details.forEach((d) => d.addEventListener('toggle', reflect));
  toggle.addEventListener('click', () => {
    const value = !details.every((d) => d.open);
    details.forEach((d) => (d.open = value));
    reflect();
  });
  $('migration').addEventListener('click', () => {
    $('manual0').open = true;
  });
  let previous = [];
  window.addEventListener('beforeprint', () => {
    previous = details.map((d) => d.open);
    details.forEach((d) => (d.open = true));
  });
  window.addEventListener('afterprint', () => details.forEach((d, i) => (d.open = !!previous[i])));
}
const logo = media('logo.svg', 'image/svg+xml');
const result = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>词屿 2.4 · 上手指南</title><link rel="icon" href="${logo}"><style>figure{margin:0}${css}</style></head>
<body id="top">
<header><div class="wrap bar">
<div class="brand"><img width="35" height="35" alt="" src="${logo}">词屿<small>2.4 上手指南</small></div>
<nav class="links" aria-label="指南导航"><a href="#start">看演示</a><a href="#sounds">听读音</a><a href="#voices">试声线</a><a href="#handbook">使用手册</a>
<a id="launch" class="go" href="./词屿网页版.html" rel="noopener" target="_blank">打开网页版 ${right}</a></nav></div></header>
<main class="wrap">
<div class="intro"><div><h1>今天，从哪一个词开始？</h1>
<p>在 Windows 上双击 <b>词屿.exe</b>，或打开同目录中的网页版。<br>点首页的「切换词书」选一本，再用「调整计划」定好每天学几个词。<a id="migration" href="#manual0">从旧版升级</a></p></div>
<img alt="" width="136" height="136" src="${media('asset16.webp')}"></div>
<section class="tour" id="start" aria-label="九个学习场景">
<div class="tabs" role="tablist" aria-label="学习演示">${shots.map(([id, title], i) => `<button type="button" role="tab" id="tab-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" aria-controls="panel-${id}"><span aria-hidden="true">0${i + 1}</span>${title}</button>`).join('')}</div>
${slides}</section>
<section id="sounds" aria-labelledby="soundTitle">
<div class="toc"><div><h2 id="soundTitle">同一个单词，怎么听出区别？</h2>
<p>点音标听两种读法，再试四道听辨题。示范都由同一位录音者朗读。</p></div>
<button class="smallBtn" id="quizBtn" type="button" aria-controls="quiz">听音猜词义</button></div>
<div class="quiz" id="quiz" hidden>
<button type="button" id="again" class="again" aria-pressed="false">${audioIcon} <span id="word"></span>　重听</button>
<button type="button" class="choice"></button><button type="button" class="choice"></button>
<span role="status" id="verdict"></span>
<button type="button" id="next" class="smallBtn" hidden>下一题</button>
</div>
<div class="pairs">${pairs}</div>
<div class="sample" id="voices">
 <div><h3>同一句话，四种声线</h3><p class="example" lang="en">${html(read('preview/line.txt').trim())}</p>
 <small>我们花了一个上午探索这座古镇。</small>
 <aside>桌面版合成示范。在「设置」切换英美口音及例句声线。</aside></div>
 <div class="speakers">${demos}</div>
</div>
<p id="message" role="status"></p>
</section>
<section id="handbook" aria-labelledby="bookTitle"><div class="toc"><div><h2 id="bookTitle">使用手册</h2>
<p>按主题展开查看。桌面版与网页版之间可以用 JSON 备份迁移进度。</p></div>
<button type="button" class="smallBtn" id="fold">全部展开</button></div>
<div class="manual">${manual}<details><summary>演示素材与署名</summary><div class="copy"><ul>${refs}</ul></div></details></div></section>
<footer><span>词屿 2.4　·　个人学习版</span><a href="#top">返回顶部 ↑</a></footer>
</main>
<dialog id="light" aria-label="学习界面放大图"><button autofocus type="button" aria-label="关闭放大图">${close}</button><figure></figure></dialog>
<script>(${attachGuide.toString()})();</script>
</body></html>`;
fs.writeFileSync('guide.html', result);
console.log('Guide bytes', Buffer.byteLength(result));
