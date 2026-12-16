// This overlay is applied after the legacy corrections and before compression.
// It has no access to study files. Stable book IDs and normalized dictionary
// keys are shared across releases, even for a second sense in a later course.
const catalog = [
  [
    'tem4',
    '英语专业四级',
    'TEM-4',
    '大学考试',
    'plum',
    '语言基础、写作与阅读理解',
    '专四 英语专四 专业英语四级 tem4 TEM 4',
  ],
  [
    'tem8',
    '英语专业八级',
    'TEM-8',
    '大学考试',
    'mulberry',
    '精读长篇报道与评论',
    '专八 英语专八 专业英语八级 tem8 TEM 8',
  ],
  ['sat', 'SAT 阅读', 'SAT', '出国留学', 'blue', '从证据与语气读懂作者意图', '美国高考 学术能力评估测试 留学'],
  ['gmat', 'GMAT 阅读', 'GMAT', '出国留学', 'copper', '商业案例、推理与论证', '商科 商学院 管理 研究生'],
  ['b1', 'B1 独立表达', 'B1', '分级词汇', 'celadon', '描述经历，表达日常观点', 'CEFR CEFR-J 中级 B 1'],
  ['b2', 'B2 讨论观点', 'B2', '分级词汇', 'lagoon', '讨论社会话题，解释立场', 'CEFR CEFR-J 中高级 B 2'],
  ['c1', 'C1 进阶阅读', 'C1', '分级词汇', 'dusk', '理解抽象论点与复杂文本', 'CEFR Octanove 高级 C 1'],
  ['c2', 'C2 精细表达', 'C2', '分级词汇', 'iris', '辨析近义词和细微语气', 'CEFR Octanove 精通 C 2'],
  [
    'ox5',
    '牛津进阶词汇',
    'OX 5K',
    '分级词汇',
    'denim',
    'Oxford 5000 中的 B2、C1 进阶词汇',
    'Oxford 5000 Oxford5000 牛津5000 牛津五千 B2 C1 oxford5k',
  ],
  [
    'nawl',
    '学术英语',
    'NAWL',
    '学术与表达',
    'teal',
    '读懂研究方法和学术论证',
    'New Academic Word List 新学术词汇 论文',
  ],
  [
    'phave',
    '高频短语动词',
    'PHaVE',
    '学术与表达',
    'tangerine',
    '在生活对话里掌握常见的一词多义',
    '动词短语 词组 口语 phrasal verbs Phrasal Verb Pedagogical List',
  ],
  [
    'acl',
    '学术写作搭配',
    'ACL',
    '学术与表达',
    'dusk',
    '用完整搭配陈述证据与结论',
    'Academic Collocation List 固定搭配 论文 写作 雅思作文 词组',
  ],
  [
    'ai',
    '人工智能英语',
    'AI',
    '兴趣与专业',
    'iris',
    '从机器学习到大语言模型',
    '机器学习 人工智能 深度学习 生成式 AI LLM NLP ML artificial intelligence 大模型',
  ],
  [
    'code',
    '程序员英语',
    'CODE',
    '兴趣与专业',
    'denim',
    '代码评审、技术文档与团队协作',
    '开发 编程 计算机 软件工程 前端 后端 程序设计 CS IT coding programmer programming',
  ],
  [
    'med',
    '医疗英语',
    'MOEL',
    '兴趣与专业',
    'celadon',
    '在问诊对话中描述身体感受',
    '医护 医院 医学 医患沟通 健康 看病 Medical Oral English List',
  ],
  [
    'sport',
    '运动英语',
    'FEL',
    '兴趣与专业',
    'copper',
    '听懂训练动作和健身交流',
    '健身 运动 体育 训练 跑步 fitness gym sport Fitness English List',
  ],
];
const sources = {
  tem4: ['KyleBing · 英语专业四级', 'https://github.com/KyleBing/english-vocabulary'],
  tem8: ['KyleBing · 英语专业八级', 'https://github.com/KyleBing/english-vocabulary'],
  sat: ['KyleBing · SAT', 'https://github.com/KyleBing/english-vocabulary'],
  gmat: ['KyleBing · GMAT', 'https://github.com/KyleBing/english-vocabulary'],
  ox5: ['Oxford 5000 · B2 / C1', 'https://www.oxfordlearnersdictionaries.com/wordlists/oxford3000-5000'],
  nawl: ['New Academic Word List', 'https://www.newgeneralservicelist.com/new-academic-word-list'],
  phave: ['Garnier & Schmitt · PHaVE', 'https://doi.org/10.1177/1362168814559798'],
  acl: [
    'Pearson · Academic Collocation List',
    'https://www.pearsonpte.com/content/dam/ELL/pte/pearsonpte/pdfs/the-academic-collocation-list.pdf',
  ],
  ai: ['Google · 机器学习术语表', 'https://developers.google.com/machine-learning/glossary?hl=zh-cn'],
  code: ['Wei Xia · 技术英语', 'https://github.com/Wei-Xia/most-frequent-technology-english-words'],
  med: ['Medical Oral English List', 'https://www.newgeneralservicelist.com/medical-oral-english-list'],
  sport: ['Fitness English List', 'https://www.newgeneralservicelist.com/fitness-english-list'],
};
for (const id of ['b1', 'b2', 'c1', 'c2'])
  sources[id] = [
    id[0] === 'b' ? 'CEFR-J 1.5 · Yukio Tono' : 'Octanove Vocabulary Profile',
    'https://github.com/openlanguageprofiles/olp-en-cefrj',
  ];
function augment(library, memory, usage, extra) {
  const own = Object.hasOwn,
    available = new Set(library.books.map((b) => b.id));
  const terms = new Set(library.books.flatMap((b) => b.words));
  if (Object.keys(extra.books).length !== catalog.length) throw Error('Incomplete course index');
  for (const [k, row] of Object.entries(extra.entries)) {
    if (terms.has(k) || row[0].toLowerCase() !== k || row.length !== 8 || !row[3] || !row[5]?.[1])
      throw Error('Invalid new card: ' + k);
    library.dict[k] = row;
    usage.examples[k] = extra.examples[k];
  }
  for (const [id, title, code, category, color, blurb, aliases] of catalog) {
    const words = extra.books[id],
      unit = id === 'acl' || id === 'phave' ? '组' : '词';
    if (available.has(id) || !words?.length || new Set(words).size !== words.length)
      throw Error('Invalid course: ' + id);
    for (const k of words) if (!own(library.dict, k)) throw Error(id + ' unknown key: ' + k);
    library.books.push({ id, title, code, category, color, blurb, aliases, words, unit, reference: sources[id] });
    available.add(id);
  }
  for (const [key, sense] of Object.entries(extra.senses)) {
    const [id, k] = key.split('/');
    if (!available.has(id) || !own(library.dict, k) || !sense.zh || !sense.examples?.[0]?.[1])
      throw Error('Invalid sense ' + key);
  }
  for (const [k, f] of Object.entries(extra.forms)) {
    if (!terms.has(k) || !f) throw Error('Unknown word form ' + k);
    library.dict[k][4] = f;
  }
  memory.wikiParts = [...new Set([...memory.wikiParts, ...extra.wikiParts])];
  memory.courseSenses = extra.senses;
  memory.specialized = extra.specialized;
  for (const field of ['notes', 'guides', 'related'])
    for (const [k, v] of Object.entries(extra[field])) if (!own(memory[field], k)) memory[field][k] = v;
  Object.assign(usage.recordings, extra.recordings);
  return library;
}
module.exports = augment;
module.exports.catalog = catalog;
