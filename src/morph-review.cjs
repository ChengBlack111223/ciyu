// Disambiguate formulaic glosses in context after the source lists are merged.
// A lexical note has priority over these broad classes. Checked compounds and
// words better studied as a whole live in the companion UTF-8 table.
const fs = require('fs');
const group = (s) => new Set(s.trim().split(/\s+/));
const negativeIn = group(
  `individual independence informal indirect inappropriate insufficient inexpensive infinite incapable invaluable insane incomplete incorrect indifferent infamous infinitely indifference inefficient incompatible invalid indefinitely insignificant indispensable infirmary inadvertently insolvency incompetent indignation insanity involuntary indecent individualism innumerable inconvenient inaccessible infinity inconceivable indignant indefinite inequity intractable inflexible intangible ineffectual interminable indignity invalidate inanimate incoherent incessant insoluble insatiable indeterminate incredulity insurmountable infallible inorganic insolvent inordinate infertile indiscriminately inscrutable indigestion infirm incapacitate inhumane inalienable inimitable inexhaustible invariable infirmity inoffensive invulnerable incontrovertible indecipherable insufferable inactivate intestate inelastic incorruptible insincerity inclement incorporeal insubordinate inconstancy insensate inadvertence inappreciable incertitude ineffaceable inexpedient independent invisible incredible inexpensive inaccurate inactive incomplete indirect innocent insufficient inefficient innocent immature`,
);
const adForms = group(
  `affect appropriate acquire appreciate accompany adjust approximately assure advocate allocate adjustment assurance attribute assemble administer affection appreciation reassure aspiration inappropriate accelerate advocacy affirm ascertain appropriation acceleration affluent adjourn accustom reassurance apprehension aspire accompaniment assortment assimilate assemblage assimilation assured approximate acquit adjustable accelerated apprehensive adjoin affectionate apprehend adjunct acquired affront affluence apportion accede acquittal appreciable appendage accredit adverb readjust adjudicate annotate assuredly annul acclimate affectation aspirant aspersion astringent aggrandize aggrieve alliterate disaffect inappreciable`,
);
const nounAl = group(
  `trial proposal approval arrival survival disposal removal refusal denial rental appraisal renewal revival burial rehearsal portrayal upheaval disapproval recital dispersal reprisal rebuttal acquittal espousal avowal requital`,
);
const nounEr = group(
  `teacher leader manager player worker user lawyer customer writer speaker owner reader driver employer farmer voter winner prisoner buyer supporter holder commander designer dealer observer viewer killer supplier stranger lover founder singer fighter hunter seller carrier painter miner dancer traveler rider trader performer keeper runner banker planner retailer listener ranger gardener foreigner follower murderer believer waiter settler labourer interpreter treasurer lender villager porter interviewer smoker contender laborer helper beginner rancher announcer explorer presenter diver potter weaver robber invader dweller cashier plumber mariner accuser carver scavenger informer dissenter petitioner reporter researcher photographer officer researcher philosopher publisher listener designer dancer`,
);
const adjLy = group(
  `friendly lonely lovely silly ugly lively likely unlikely elderly costly deadly holy silly cowardly motherly orderly timely weekly monthly yearly daily scholarly manly earthly deadly heavenly family early leisurely bodily brotherly kindly northerly southerly chilly oily curly woolly worldly lovely fatherly yearly hourly nightly lively lonely unwieldy stately elderly deadly beastly ghostly shapely lonely northerly northeasterly ugly cowardly wily neighborly neighbourly heavenly`,
);
function refine(k, units, book) {
  return units.map(([u, m], i) => {
    if (u === 'in-' && book) {
      m = negativeIn.has(k)
        ? '不、非'
        : /^(increas|insist|insur|inquir|infect|encourag|reinforce|invent|incept|intend|intention|inaugur|inflame|inflation|invent|invest|incl|incite|invigor|instruct)/.test(
              k,
            )
          ? '向内、在上或加强'
          : '向内、进入';
    }
    if (u === 'im-' && book) m = k === 'impassioned' || k === 'imprison' || k === 'imprisonment' ? '使进入' : '不、非';
    if (u === 'a-' && book) {
      if (/^(anonym|anarch|anhydr)/.test(k)) {
        u = 'an-';
        m = '没有、无';
      } else if (/^(athe|amorph|apath|amoral|agnost|aseptic|atonal)/.test(k)) m = '没有、非';
      else if (adForms.has(k)) {
        const start = k.indexOf('a'),
          base = units[i + 1]?.[0]?.[0];
        if (k[start + 1] === base && k[start + 2] === base) u = 'a' + base + '-';
        else if (k.slice(start, start + 2) === 'ad') u = 'ad-';
        m = '向、朝或加强';
      } else m = '在、处于或使';
    }
    if (u === '-er' && book) {
      if (groupEr.has(k)) m = '比较级，更……';
      else if (nounEr.has(k)) m = '做这件事的人';
      else if (
        /^(computer|printer|ruler|recorder|locker|boiler|heater|folder|cooker|opener|tanker|lighter|burner|glider|shutter|mixer|transmitter|zipper|feeder|propeller|buzzer|charger|sharpener)$/.test(
          k,
        )
      )
        m = '器物、工具';
      else m = '构成名词';
    }
    if (u === '-en' && book) {
      if (/^(golden|wooden|woollen|woolen|earthenware)$/.test(k)) m = '由……制成的';
      else if (
        /^(rotten|spoken|outspoken|mistaken|misshapen|crestfallen|unbidden|beholden|plainspoken|forbidden)$/.test(k)
      )
        m = '过去分词词尾';
      else m = '使变得、变得';
    }
    if (u === '-ly' && book) m = adjLy.has(k) ? '形容词，具有……特点' : '副词，以……方式';
    if (u === '-al' && book) m = nounAl.has(k) ? '名词，动作或结果' : '与……有关的';
    if (u === '-ate' && units[i + 1]?.[0] === '-ion') m = '动词词尾';
    if ((u === '-y' || u === '-ate') && /^(theolog|biolog|psycholog|photograph|geograph|philosoph)/.test(k))
      m = '学科或活动';
    if (
      u === '-y' &&
      /^(discover|deliver|inquir|recover|robber|honest|modest|jealous|difficult|novel|flatter|arm|injur|revolutionar)y$/.test(
        k,
      )
    )
      m = '名词词尾';
    if (u === '-ly' && /^(weekly|monthly|yearly|daily|hourly|nightly)$/.test(k)) m = '每……，按……';
    if (u === 'son' && k.endsWith('son')) m = '儿子';
    if (u === 'sono' && k.endsWith('son')) {
      u = 'son';
      m = '儿子';
    }
    if (u === 'man' && k.endsWith('man')) m = '人、男子';
    if (u === 'craft' && /aircraft|spacecraft|hovercraft/.test(k)) m = '交通工具';
    if (u === 'class' && /^class/.test(k)) m = '班级、课堂';
    if (u === 'fly' && /dragonfly|firefly|butterfly/.test(k)) m = '飞虫';
    if (u === 'train' && k === 'trainer') m = '训练';
    if (u === 'start' && k === 'starter') m = '开始、启动';
    if (u === 'view' && k === 'viewer') m = '观看';
    if (u === 'perform' && k === 'performer') m = '表演';
    if (u === 'play' && k === 'player') m = '参加比赛、演奏';
    if (u === 'paint' && k === 'painter') m = '画、涂漆';
    if (u === 'fold' && k === 'folder') m = '折叠';
    if (u === 'open' && k === 'opener') m = '打开';
    if (u === 'lend' && k === 'lender') m = '借出';
    if (u === 'low' && k === 'lower') m = '低的';
    if (u === 'pitch' && k === 'pitcher') m = '投掷';
    if (u === 'weave' && k === 'weaver') m = '编织';
    if (u === 'feed' && k === 'feeder') m = '喂、供给';
    if (u === 'charge' && k === 'charger') m = '充电、装载';
    if (u === 'zip' && k === 'zipper') m = '拉上拉链';
    if (u === 'conductor' && k === 'semiconductor') m = '导体';
    if (u === 'lit' && k === 'sunlit') m = '被照亮的';
    if (u === 'swept' && k === 'windswept') m = '被扫过的';
    if (u === 'men' && k === 'seamen') m = '人，复数';
    if (u === 'state' && k.includes('reinstate')) m = '状态、职位';
    if (u === 'differ' && k.startsWith('indiffer')) m = '有区别';
    return [u, m];
  });
}
const groupEr = group(
  'later upper lower higher outer inner older younger longer smaller nearer greater larger faster earlier further',
);
module.exports = function review(memory, dict, keys) {
  const { guides, notes, related } = memory;
  for (const [k, parts] of Object.entries(guides)) {
    if (!Object.hasOwn(notes, k)) guides[k] = refine(k, parts, keys.has(k));
  }
  const changed = new Set();
  for (const line of fs.readFileSync('morph-checked.txt', 'utf8').split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [k, raw, note, assoc, extra] = line.split('|');
    if (changed.has(k) || !Object.hasOwn(dict, k) || !raw || !note || extra !== undefined || note.length > 148)
      throw Error('Bad revised guide ' + line);
    changed.add(k);
    if (raw === '.') {
      delete guides[k];
    } else {
      const parts = raw.split('+').map((p) => p.split(':'));
      if (parts.some((t) => t.length !== 2 || !t[0] || !t[1])) throw Error('Bad revised units ' + k);
      guides[k] = parts;
    }
    notes[k] = note;
    if (assoc !== undefined) {
      const valid = [...new Set(assoc.split(' ').filter((w) => w !== k && Object.hasOwn(dict, w)))];
      if (valid.length) related[k] = valid;
      else delete related[k];
    }
  }
  // A shared spelling alone should never recreate a link we explicitly dropped.
  for (const [k, terms] of Object.entries(related)) {
    if (changed.has(k)) continue;
    const filtered = terms.filter((w) => !changed.has(w) || related[w]?.includes(k));
    if (filtered.length) related[k] = filtered;
    else if (!keys.has(k) || notes[k] || guides[k]?.length > 1) delete related[k];
    else throw Error('Missing a specific cue after removing an old word family: ' + k);
  }
  memory.wikiParts = memory.wikiParts.filter((k) => !changed.has(k));
};
