const fs = require('fs'),
  opencc = require('opencc-js'),
  convert = opencc.Converter({ from: 'tw', to: 'cn' });
const read = (f) => fs.readFileSync(f, 'utf8'),
  json = (f) => JSON.parse(read(f)),
  source = json('dict.json'),
  pairs = json('ex.json');
const us = Object.fromEntries(
  read('en_US.txt')
    .trim()
    .split('\n')
    .map((row) => {
      let [w, p] = row.split('\t');
      return [w, p.split('/')[1]?.replaceAll('ɫ', 'l').replaceAll('ɹ', 'r')];
    }),
);
let featured = Object.fromEntries(
  read('curated.txt')
    .trim()
    .split(/\r?\n/)
    .map((row) => {
      let [k, d, e, c, p] = row.split('|');
      return [k, [d.split('/').join('\n'), [e, c], p]];
    }),
);
const rank = (k) => Math.min(+source[k][5] || 80000, +source[k][6] || 80000);
const travel =
  'passport reservation luggage departure platform ticket airport destination journey flight airline terminal boarding arrival customs visa baggage suitcase schedule delay cancel gate seat passenger cabin crew security exit entrance baggage claim check hotel reception room hostel accommodation breakfast restaurant menu order bill tip receipt cash exchange currency card price discount expensive cheap free tax market shop size color souvenir museum gallery park beach coast island port train station subway bus taxi bicycle rent rental car driver road map direction straight left right turn cross corner near far address street square center downtown village city country north south east west mile walk travel tourist local guide tour trip sightseeing view camera photograph mountain lake river forest sun rain snow weather season warm cold umbrella coat water food coffee tea bread milk egg chicken rice beef fish soup vegetable fruit salt sugar spicy sweet vegetarian allergy pharmacy hospital doctor medicine emergency help lost find phone charger battery internet password online information open close morning afternoon evening night tomorrow yesterday today weekend hour minute time early late please thank sorry welcome excuse understand speak repeat slowly recommend suggest include available possible confirm change return arrive leave stay visit'.split(
    ' ',
  );
const business =
  'deadline feedback budget priority meeting collaborate strategy efficient project proposal agenda schedule manager team colleague client customer supplier partner company office business industry position interview experience skill training leadership employee employer salary career resume performance review task assignment responsibility contract agreement negotiation price cost revenue profit loss investment growth market competition brand product service quality research analysis report data chart trend forecast target goal planning plan process progress update presentation conference workshop discuss explain clarify propose respond confirm approve reject request arrange organize improve develop deliver delivery launch test design support solve solution problem risk opportunity decision action resource expense refund account invoice payment credit finance annual quarter month week sales advertising campaign communication email attachment reply contact appointment address department production supply demand policy management effective professional successful significant benefit impact potential valuable urgent delay complete achieve maintain increase reduce expand'.split(
    ' ',
  );
const coast =
  'island lighthouse breeze horizon harbor journey tide shore ocean beach tranquil ripple seagull glow wander glimpse sun sunset sunrise wave coast sea sand rock cliff yacht wind rain storm star moon sky cloud blue sail boat ship ferry anchor port deck compass captain map route voyage explore destination dolphin whale turtle fish coral shell feather nest bird fly wing swim dive float surf water salt foam bay stone cave hill forest tree flower grass path village bridge garden nature light bright warm gentle peaceful calm quiet sunny distant beautiful view discover curious dream imagine inspire cherish freedom hope adventure memory'.split(
    ' ',
  );
const decks = [
  [
    'cet4',
    '大学英语四级',
    'CET-4',
    '大学考试',
    'emerald',
    'explore approach balance curious opportunity journey achieve challenge benefit focus effort essential improve maintain available resource discover adapt experience beyond',
  ],
  [
    'cet6',
    '大学英语六级',
    'CET-6',
    '大学考试',
    'blue',
    'perspective significant strategy precise evidence diverse contrast efficient sufficient sustainable abundant subtle embrace elaborate',
  ],
  [
    'ky',
    '考研英语',
    'POSTGRAD',
    '大学考试',
    'red',
    'evidence approach sufficient contrast maintain opportunity challenge efficient priority adapt resource essential perspective significant',
  ],
  [
    'ielts',
    '雅思核心词汇',
    'IELTS',
    '出国留学',
    'orange',
    'sustainable diverse essential significant resource abundant destination approach available maintain efficient strategy journey',
  ],
  [
    'toefl',
    '托福核心词汇',
    'TOEFL',
    '出国留学',
    'sea',
    'diverse evidence perspective significant subtle abundant contrast adapt resource sustainable horizon efficient',
  ],
  [
    'gre',
    'GRE 核心词汇',
    'GRE',
    '出国留学',
    'ink',
    'meticulous ambiguous subtle resilient tranquil elaborate flourish vivid serendipity diverse abundant embrace',
  ],
  [
    'zk',
    '中考英语',
    'JUNIOR',
    '中学英语',
    'orange',
    'island ocean beach airport ticket journey imagine experience patient improve protect purpose encourage opportunity discover',
  ],
  [
    'gk',
    '高考英语',
    'SENIOR',
    '中学英语',
    'blue',
    'journey confident curious achieve opportunity discover improve protect consider experience encourage benefit approach challenge',
  ],
  [
    'ox',
    '日常高频 2000',
    'DAILY',
    '生活与工作',
    'red',
    'discover balance effort focus confident patient challenge improve experience ocean',
  ],
  ['travel', '旅行实用英语', 'TRAVEL', '生活与工作', 'blue', travel],
  ['business', '职场英语', 'WORK', '生活与工作', 'ink', business],
  ['coast', '漫游海岛', 'ISLAND', '生活与工作', 'sea', coast],
];
const txt = {
  a: 'art. 一（个），任一',
  an: 'art. 一（个），任一',
  the: 'art. 这，那（指特定的人或事物）',
  download: 'v. 下载\nn. 下载，下载的文件',
  affordable: 'adj. 价格合理的，负担得起的',
  emerging: 'adj. 新兴的，正在形成的',
  competitiveness: 'n. 竞争力，好胜心',
  crops: 'n. 农作物，庄稼',
  cyberspace: 'n. 网络空间',
  claim: 'v. 声称，索取\nn. 主张，索赔',
  tip: 'n. 提示，小费，尖端\nv. 给小费',
  app: 'n. 应用程序',
  internet: 'n. 互联网',
  online: 'adj. 在线的\nadv. 在网上',
  email: 'n. 电子邮件\nv. 给……发邮件',
  charger: 'n. 充电器',
  resume: 'v. 恢复，重新开始\nn. 简历',
  feedback: 'n. 反馈，意见',
  password: 'n. 密码，口令',
  boarding: 'n. 登机，寄宿',
  vegetarian: 'n. 素食者\nadj. 素食的',
  reservation: 'n. 预订，保留意见',
  customs: 'n. 海关，关税，习俗',
  attachment: 'n. 附件；依恋',
  team: 'n. 团队，队伍\nv. 合作',
  hostel: 'n. 青年旅舍，宿舍',
  seagull: 'n. 海鸥',
  smartphone: 'n. 智能手机',
  baggage: 'n. 行李',
  free: 'adj. 自由的，免费的，空闲的\nv. 释放',
};
for (let k of [...Object.keys(featured), ...Object.keys(txt)])
  if (!Object.hasOwn(source, k)) source[k] = [k, '', '', '', '', '', '', '', '', ''];
for (const o of [source, us, featured, txt]) Object.setPrototypeOf(o, null);
let entries = Object.keys(source)
  .filter((k) => /^[a-z][a-z '-]*[a-z]$/.test(k) || ['a', 'i'].includes(k))
  .filter((k) => source[k][3] || source[k][4] || featured[k] || txt[k] || !/^[A-Z]{2,}$/.test(source[k][0]))
  .sort((a, b) => rank(a) - rank(b));
let valid = new Set(entries),
  wordsets = {};
for (let [id, title, code, category, color, starter] of decks) {
  let list = entries.filter((k) => source[k][3].split(' ').includes(id));
  if (id == 'ox')
    list = entries.filter((k) => source[k][4] == '1' && /^[a-z]+$/.test(k) && source[k][1]).slice(0, 2000);
  let lead =
    typeof starter == 'string'
      ? starter.split(' ').filter((k) => list.includes(k))
      : starter.filter((k) => valid.has(k));
  let ordered = list.sort(
    (a, b) =>
      Math.abs(
        Math.log(
          rank(a) /
            (id == 'zk' ? 850 : id == 'gk' || id == 'ox' ? 1600 : id == 'cet4' ? 2400 : id == 'gre' ? 9500 : 4500),
        ),
      ) -
      Math.abs(
        Math.log(
          rank(b) /
            (id == 'zk' ? 850 : id == 'gk' || id == 'ox' ? 1600 : id == 'cet4' ? 2400 : id == 'gre' ? 9500 : 4500),
        ),
      ),
  );
  wordsets[id] = { id, title, code, category, color, words: [...new Set([...lead, ...ordered])] };
}
const books = Object.values(wordsets),
  inBook = new Set(books.flatMap((b) => b.words));
let blocked =
  /sex|died|kill|dead|death|hate|murder|drunk|blood|prison|stab|terror|bomb|gun|suicid|pregnan|naked|porn|drug|prostitut|alcohol|divorc|violence|ugly|fat |crime|whore|rape|racis|idiot|shut up|stupid|fool|damn|fuck|asshole|bitch|shit|dumb|piss|sick|enemy|abuse|soldier|war\b|god\b|religio|politic|weapon|stole|liar|taxi driver was|mastur|slut|horrible|disease|cancer|rac(e|ial)|jew|nazi|president|dying|地獄|死|杀|殺|蠢|傻|仇|血|笨蛋|白痴|屌|操你|狗屎|毒品|色情|戰爭|性行為|吸烟|自殘|自残|混蛋|妓女|下流|畜生|神经病|精神病|笨拙|酒鬼|廢物|滚开|胖子|毛泽|婚外|馬鹿|強姦/i;
const example = Object.create(null),
  score = Object.create(null),
  related = Object.create(null);
for (let k of inBook) for (let f of source[k][7].split('/')) if (/^[pdi3s]:[a-z]+$/.test(f)) related[f.slice(2)] = k;
for (let [e, c, id, a, ci, ca] of pairs) {
  if (
    !a ||
    !ca ||
    a == '\\N' ||
    ca == '\\N' ||
    !/^([A-Z][a-zA-Z' ,.-]+)[.!?]$/.test(e) ||
    e.length < 14 ||
    e.length > 86 ||
    c.length < 4 ||
    c.length > 42 ||
    /[a-z<>\\]/i.test(c) ||
    blocked.test(e + c) ||
    !/[。！？]$/.test(c)
  )
    continue;
  let words = e.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g);
  if (words.length < 4 || words.length > 16) continue;
  let sc =
    Math.abs(words.length - 9) * 0.5 +
    Math.abs(words.length * 1.85 - c.length) * 0.18 +
    (/Tom|Mary|Boston|John|Jack|Alice|France|French|Japan|Australia|German|America|Tatoeba/.test(e) ? 5 : 0) +
    (/["()＠（「【]/.test(c) ? 3 : 0) +
    (+id % 31) * 0.01;
  for (let w of words) {
    if (w.length < 2) continue;
    for (let k of [w, related[w]]) {
      if (!k || !valid.has(k)) continue;
      let x = sc + (k == w ? 0 : 4);
      if (score[k] != null && x >= score[k]) continue;
      score[k] = x;
      example[k] = [e, c, id, a, ci, ca, w];
    }
  }
}
const form = (val) =>
  val
    .replaceAll('є', 'e')
    .replace(/^\./, 'ˌ')
    .replace(/[ә]/g, 'ə')
    .replace(/ə:/g, 'ɜː')
    .replaceAll('i:', 'iː')
    .replaceAll('u:', 'uː')
    .replaceAll('ɔ:', 'ɔː')
    .replaceAll('ɑ:', 'ɑː')
    .replaceAll('ai', 'aɪ')
    .replaceAll('ei', 'eɪ')
    .replaceAll('ɔi', 'ɔɪ')
    .replaceAll('əu', 'əʊ')
    .replaceAll('au', 'aʊ')
    .replaceAll("'", 'ˈ')
    .replaceAll(',', 'ˌ')
    .replaceAll('ʌ:', 'ɑː')
    .replaceAll('ɒ:', 'ɔː')
    .replaceAll(':', 'ː')
    .trim();
let dict = {},
  counts = { all: 0, pair: 0, single: 0 },
  english = map0(json('engex.json'));
function map0(v) {
  return Object.assign(Object.create(null), v);
}
for (let k of entries) {
  let [word, ipa, d, tag, ox, f, b, forms, en] = source[k],
    featuredRow = featured[k],
    egs = featuredRow?.[1] || example[k] || null;
  if (egs) egs[1] = convert(egs[1]);
  if (inBook.has(k)) {
    counts.all++;
    if (egs) counts.pair++;
    else if (english[k] && !blocked.test(english[k][0])) {
      egs = english[k];
      counts.single++;
    }
  }
  let lines = d
    .replaceAll('\\r', '')
    .split('\\n')
    .map((s) => s.trim().replace(/^a\. /, 'adj. ').replace(/,\s*/g, '，').replace(/;\s*/g, '；').replace(/ +/g, ' '))
    .filter(Boolean);
  let concise = lines.filter((s) => !/^\[|^\w+\. \[/.test(s));
  let mean = featuredRow?.[0] || txt[k] || (concise.length ? concise : lines).slice(0, 5).join('\n').slice(0, 300);
  if (!mean) {
    console.log('missing', k);
    continue;
  }
  let defin = en
    .split('\\n')
    .map((s) => s.replace(/^[ansvri]\. /, '').trim())
    .find((s) => s.length > 9 && s.length < 140 && !/^[\[(]/.test(s) && !blocked.test(s));
  dict[k] = [
    word,
    k === 'the' ? 'ðə' : k === 'explore' ? 'ɪkˈsplɔːr' : (us[k] || '').replaceAll('ˈə', 'ˈʌ'),
    k === 'consider' ? 'kənˈsɪdə' : k === 'explore' ? 'ɪkˈsplɔː' : form(ipa),
    mean,
    forms || '',
    egs,
    featuredRow?.[2] || '',
    inBook.has(k) ? defin || '' : '',
  ];
}
console.log(counts, 'entries', Object.keys(dict).length);
for (let b of books) {
  b.words = b.words.filter((k) => Object.hasOwn(dict, k));
  console.log(b.id, b.words.length, b.words.filter((k) => dict[k][5]).length, b.words.slice(0, 8).join(' '));
}
fs.writeFileSync('lexicon.json', JSON.stringify({ dict, books, feature: Object.keys(featured) }));
