// English text front-end for a small Kokoro v1 reader. Written for Ciyu.
// Returns no utterance rather than silently dropping names and unfamiliar symbols.
function englishReader(dictionary, uk = false, manual = {}) {
  Object.setPrototypeOf(dictionary, null);
  Object.setPrototypeOf(manual, null);
  const basic =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
      ' ',
    );
  const tens = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
  const irregular = {
    one: 'first',
    two: 'second',
    three: 'third',
    five: 'fifth',
    eight: 'eighth',
    nine: 'ninth',
    twelve: 'twelfth',
  };
  const digits = (s) => Array.from(s, (n) => basic[Number(n)]).join(' ');
  function cardinal(n) {
    n = Math.trunc(n);
    if (n < 20) return basic[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + basic[n % 10] : '');
    for (const [scale, term] of [
      [1e12, 'trillion'],
      [1e9, 'billion'],
      [1e6, 'million'],
      [1000, 'thousand'],
      [100, 'hundred'],
    ]) {
      if (n < scale) continue;
      return (
        cardinal(n / scale) +
        ' ' +
        term +
        (n % scale ? (uk && n % scale < 100 ? ' and ' : ' ') + cardinal(n % scale) : '')
      );
    }
  }
  function sayNum(s, asYear = false, ordinal = false) {
    s = s.replace(/,/g, '');
    let [a, b] = s.split('.'),
      n = Number(a);
    const tail = n % 100;
    let text;
    if (a.length > 14 || /^0\d/.test(a)) text = digits(a);
    else if (asYear && !ordinal && !b && n >= 1100 && n < 2100 && (n < 2000 || n >= 2010)) {
      text = cardinal(n / 100) + (tail === 0 ? ' hundred' : (tail < 10 ? ' oh ' : ' ') + cardinal(tail));
    } else text = cardinal(n);
    if (b) text += ' point ' + digits(b);
    if (ordinal)
      text = text.replace(
        /[a-z]+$/,
        (last) => irregular[last] || (/y$/.test(last) ? last.slice(0, -1) + 'ieth' : last + 'th'),
      );
    return text;
  }
  const units = {
    km: 'kilometre',
    m: 'metre',
    cm: 'centimetre',
    mm: 'millimetre',
    mi: 'mile',
    kg: 'kilogram',
    g: 'gram',
    lb: 'pound',
    lbs: 'pound',
    mg: 'milligram',
    ml: 'millilitre',
    l: 'litre',
    hr: 'hour',
    min: 'minute',
    sq: 'square',
    ft: 'foot',
    inches: 'inch',
    mph: 'miles per hour',
    kph: 'kilometres per hour',
    hz: 'hertz',
    khz: 'kilohertz',
    gb: 'gigabyte',
    mb: 'megabyte',
    kmh: 'kilometres per hour',
  };
  const plurals = {
    foot: 'feet',
    inch: 'inches',
    yen: 'yen',
    square: 'square',
    hertz: 'hertz',
    kilohertz: 'kilohertz',
  };
  const plural = (w, n) => (Number(n) === 1 || w.includes(' ') ? w : plurals[w] || w + 's');
  const week = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
    Sun: 'Sunday',
  };
  const months = 'January February March April May June July August September October November December'.split(' ');
  const abbrs = {
    Mr: 'Mister',
    Mrs: 'Missus',
    Ms: 'Ms',
    Dr: 'Doctor',
    Prof: 'Professor',
    Rev: 'Reverend',
    Gen: 'General',
    Jr: 'Junior',
    Sr: 'Senior',
    Ltd: 'Limited',
    Inc: 'Incorporated',
    Co: 'Company',
    St: 'Saint',
    Mt: 'Mount',
    vs: 'versus',
    etc: 'et cetera',
    ...week,
  };
  for (let month of months) abbrs[month.slice(0, 3)] = month;
  const frac = { '½': 'one half', '⅓': 'one third', '⅔': 'two thirds', '¼': 'one quarter', '¾': 'three quarters' };
  function expand(t) {
    let s = String(t)
      .normalize('NFC')
      .replace(/[\u00a0\u2009\u202f]/g, ' ')
      .replace(/[‘’`]/g, "'")
      .replace(/[\u2010\u2011]/g, '-')
      .replace(/[\u200B-\u200D]/g, '')
      .replace(
        /\b([0-9]{1,2})(:[0-5]\d)?\s*([ap])\.?m\.?(?![a-z])/gi,
        (m, h, mn, ap) => h + (mn || '') + ' ' + ap.toUpperCase() + 'M ',
      )
      .replace(/±/g, ' plus or minus ')
      .replace(/[~≈]\s*(?=\d)/g, 'about ')
      .replace(
        /\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:sq[.]?\s*)?(km|cm|mm|m)([²³23])(?=\W|$)/gi,
        (m, n, u, p) => sayNum(n) + ' ' + ('²2'.includes(p) ? 'square ' : 'cubic ') + plural(units[u.toLowerCase()], n),
      )
      .replace(
        /\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*sq[.]?\s*(km|cm|mm|m|mi|ft|miles?|feet|inches)\b/gi,
        (m, n, u) =>
          sayNum(n) + ' square ' + plural(units[u.toLowerCase()] || u.replace(/s$/, '').replace('feet', 'foot'), n),
      )
      .replace(/\b(\d+(?:\.\d+)?)([xyz])\b/g, (m, n, x) => sayNum(n) + ' ' + x.toUpperCase())
      .replace(/\b(e\.g\.|i\.e\.)/gi, (m) => (m[0].toLowerCase() === 'e' ? 'for example' : 'that is'))
      .replace(/\b(?:[a-z]\.){2,}/gi, (m) => ' ' + m.replace(/\./g, '').toUpperCase() + ' ')
      .replace(
        /\b(Mr|Mrs|Ms|Dr|Prof|Rev|St|Mt|Co|Inc|Ltd|Gen|Jr|Sr|etc|vs|[A-Z][a-z]{2})\.(?=\s|$)/g,
        (m, k) => abbrs[k] || m,
      )
      .replace(/\bPh\.?D\.?(?!\w)/gi, 'PHD')
      .replace(
        /\b(\d{4})-(0?[1-9]|1[0-2])-([0-3]?\d)\b/g,
        (m, y, mo, d) => months[+mo - 1] + ' ' + sayNum(String(+d), false, true) + ', ' + sayNum(y, true),
      )
      .replace(
        /\b(\d{1,2}):([0-5]\d)(?!\d)/g,
        (m, h, min) => cardinal(+h) + (min === '00' ? '' : (min[0] === '0' ? ' oh ' : ' ') + cardinal(+min)),
      )
      .replace(
        /\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/g,
        (m, d, p) => 'the ' + sayNum(d, false, true) + ' of ' + p,
      )
      .replace(
        /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?\b/g,
        (m, p, d) => p + ' ' + sayNum(d, false, true),
      )
      .replace(/([£$€¥])\s*(\d+(?:,\d{3})*(?:\.\d+)?)/g, (m, c, num) => {
        let [p, q] = num.replaceAll(',', '').split('.'),
          u = { $: 'dollar', '£': 'pound', '€': 'euro', '¥': 'yen' }[c];
        if (!q || q.length > 2 || u === 'yen') return sayNum(num) + ' ' + plural(u, num);
        let cents = +(q + '0').slice(0, 2);
        return (
          sayNum(p) +
          ' ' +
          plural(u, p) +
          (cents
            ? ' and ' + cardinal(cents) + ' ' + (c === '£' ? (cents === 1 ? 'penny' : 'pence') : plural('cent', cents))
            : '')
        );
      })
      .replace(
        /\b([1-9])\/(2|3|4|5|8|10)\b/g,
        (m, n, d) =>
          cardinal(+n) +
          ' ' +
          (d === '2'
            ? n === '1'
              ? 'half'
              : 'halves'
            : (d === '4' ? 'quarter' : sayNum(d, false, true)) + (n === '1' ? '' : 's')),
      )
      .replace(/(\d)[–-](?=\d)/g, '$1 to ')
      .replace(/(^|[\s(])[−-](?=\d)/g, '$1minus ')
      .replace(
        /(\d+(?:\.\d+)?)\s*°\s*([CF])\b/gi,
        (m, x, k) => sayNum(x) + ' ' + plural('degree', x) + (k.toLowerCase() === 'c' ? ' Celsius' : ' Fahrenheit'),
      )
      .replace(
        /\b(\d+(?:[.,]\d+)*)(?:\s?)(km\/h|kmh|kph|mph|km|cm|mm|mi|m|kg|g|mg|lbs?|ml|L|hr|min|ft|inches|kHz|Hz|GB|MB)\b/gi,
        (m, x, k) => sayNum(x) + ' ' + plural(units[k.toLowerCase().replace('km/h', 'kmh')], x),
      )
      .replace(/\b(\d{4}|\d{2})s\b/g, (m, y) => {
        const words = sayNum(y, true);
        return /y$/.test(words) ? words.slice(0, -1) + 'ies' : words + 's';
      })
      .replace(/\b(\d+(?:,\d{3})*(?:\.\d+)?)(st|nd|rd|th)?\b/gi, (m, x, ord, i, z) => {
        let year =
          /^[12]\d{3}$/.test(x) &&
          !/\b(?:years?|people|dollars?|met(?:er|re)s?|miles?|kilomet(?:er|re)s?)\b/i.test(
            z.slice(i + x.length, i + x.length + 12),
          );
        return sayNum(x, year, !!ord);
      })
      .replace(/([¼½¾⅓⅔])/g, (m, k) => ' ' + frac[k] + ' ')
      .replace(/%/g, ' percent ')
      .replace(/&/g, ' and ')
      .replace(/°/g, ' degrees ')
      .replace(/\+/g, ' plus ')
      .replace(/(?<=\p{L})[-/](?=\p{L})/gu, ' ')
      .replace(/\s+[-–—]\s+/g, ', ')
      .replace(/[–-]/g, ' ')
      .replace(/\.{2,}/g, '…')
      .replace(/[…]/g, ', ')
      .replace(/[/]/g, ' or ')
      .replace(/[\[\]{}()“”"]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return s;
  }
  const forceSpell = new Set(
    'ABC CV CT DJ SOS HRH AI LLM NLP GPU SDK SQL CSS HTTP HTTPS URL IP DNS IDE UUID CLI UAT ECG ENT HIV ICU MRI ASR API ASL BBC BCE BC CD CDROM CEO CFC CIA CNN CPU DNA DVD EU FBI FM GDP GPS HTML ID IOC ISS IT IUCN ITTF ISU JWST LCD LED MBA MP NCAA NGO OECD PC PDF PHD PR QR RAMS RNA UK UN US USA USSR UV USD VIP TV USB VR WWW AMF OHP VCD'.split(
      ' ',
    ),
  );
  const abbrev = new Set('aids nasa unesco nato laser radar sonar unicef gif opec covid wifi'.split(' '));
  function asLetters(s) {
    let letters = [];
    for (let k of s.toUpperCase()) {
      if (!dictionary[k]) return null;
      let sound = dictionary[k];
      if (typeof sound !== 'string') sound = sound.DEFAULT;
      letters.push(sound);
    }
    return letters.join(' ');
  }
  const pronSuffix = (base, suffix) => {
    if (!base) return null;
    if (suffix === 's') return base + (/[szʃʒʧʤ]$/.test(base) ? 'ɪz' : /[ptkfθ]$/.test(base) ? 's' : 'z');
    if (suffix === 'ed') return base + (/[td]$/.test(base) ? 'ɪd' : /[pfksʧʃθ]$/.test(base) ? 't' : 'd');
    if (suffix === 'ing') return base + 'ɪŋ';
    if (suffix === 'ly') return base + 'li';
    return null;
  };
  const contractions = { m: 'm', ll: 'l', d: 'd', ve: 'v', re: uk ? 'ə' : 'ɹ' };
  function baseForm(s) {
    let v = dictionary[s];
    if (v && typeof v !== 'string') return v.DEFAULT;
    return v;
  }
  function inflect(s) {
    let suffix = s.endsWith('ing')
      ? 'ing'
      : s.endsWith('ed')
        ? 'ed'
        : s.endsWith('s')
          ? 's'
          : s.endsWith('ly')
            ? 'ly'
            : '';
    if (!suffix || s.length < suffix.length + 2) return null;
    let b = s.slice(0, -suffix.length);
    let stems =
      suffix === 's'
        ? [...(b.endsWith('ie') ? [b.slice(0, -2) + 'y'] : []), b, ...(b.endsWith('e') ? [b.slice(0, -1)] : [])]
        : [
            b,
            ...(b.endsWith('i') ? [b.slice(0, -1) + 'y'] : []),
            b + 'e',
            ...(b.at(-1) === b.at(-2) ? [b.slice(0, -1)] : []),
          ];
    for (let stem of stems) if (stem.length > 1 && dictionary[stem]) return pronSuffix(baseForm(stem), suffix);
    return null;
  }

  const verbFirst = new Set(
    'use produce conduct increase decrease permit refuse pervert excuse advocate digest reject suspect convert compress extract resume associate combine coordinate convict transplant transfer'.split(
      ' ',
    ),
  );
  const nounFirst = new Set(
    'record present desert object project contract address perfect graduate separate elaborate estimate export import transport contrast abuse addict house entrance attribute contest discount impact insult progress survey protest rebel conflict subject frequent compound alternate abstract console defect escort absent intimate incense deliberate certificate appropriate refund'.split(
      ' ',
    ),
  );
  const names = Object.assign(Object.create(null), {
    SIT: 'ˌɛs ˌI tˈi' + (uk?'ː':''),
    GUI: uk?'ɡˈuːi':'ɡˈui',
    JSON: 'ʤˈAsən',
    BIOS: uk?'bˈIɒs':'bˈIOs',
    GUID: 'ɡwˈɪd',
    DOM: uk?'dˈɒm':'dˈɑm',
    Ziri: 'zˈɪɹi',
    Yanni: 'jˈɑni',
    Rima: 'ɹˈimə',
    Skura: 'skˈuɹə',
    Layla: 'lˈAlə',
    Sami: 'sˈɑmi',
    Zax: 'zˈæks',
    Mennad: 'mɛnˈæd',
    Fadil: 'fˈɑdɪl',
    Gabor: 'ɡˈɑbɔɹ',
    Yumiko: 'jˈumɪkO',
    Hanako: 'hˈɑnəkO',
    Tatoeba: 'tɑtˈObə',
    Benedito: 'bɛnədˈitoʊ'.replace('oʊ', uk ? 'Q' : 'O'),
    Adriano: 'ɑdɹiˈɑn' + (uk ? 'Q' : 'O'),
    Miroslav: 'mˈɪɹəslɑv',
    Dmitri: 'dəmˈitɹi',
    Flavio: 'flˈɑvi' + (uk ? 'Q' : 'O'),
    Gustavo: 'ɡʊstˈɑv' + (uk ? 'Q' : 'O'),
    Damiano: 'dɑmiˈɑn' + (uk ? 'Q' : 'O'),
    Kalman: 'kˈɑlmən',
    Edmundo: 'ɛdmˈʊnd' + (uk ? 'Q' : 'O'),
    Boldi: 'bˈOldi',
    Jonas: 'ʤˈOnəs',
    Martino: 'mɑɹtˈin' + (uk ? 'Q' : 'O'),
    Pietro: 'piˈɛtɹ' + (uk ? 'Q' : 'O'),
    Yazid: 'jəzˈid',
    Walid: 'wəlˈid',
    Lukas: 'lˈukəs',
    Kabylie: 'kəbˈili',
    Janos: 'jˈɑnɔʃ',
  });
  function whichSense(k, t, i) {
    let prev = (t[i - 1] || '').toLowerCase(),
      next = (t[i + 1] || '').toLowerCase(),
      raw = t[i],
      second = (t[i - 2] || '').toLowerCase();
    const context = t
      .slice(Math.max(0, i - 5), i + 6)
      .join(' ')
      .toLowerCase();
    const noun =
      /^(?:a|an|the|any|its|one|no|your|my|our|his|her|their|this|that|each|every|other|another|last|next|first|second|only|own|new|old|by|of|on|from|in|out|for|without|more|much|great|less|some|chief|strong|small|high|low|heavy|big|sharp|rapid|fresh|latest|long|excellent|full|written|official|similar|huge|major|notable|particular|main|public|personal|local)$/.test(
        prev,
      ) ||
      (prev !== "let's" && prev.endsWith("'s"));
    const verb =
      /^(?:to|can|cannot|can't|do|did|don't|doesn't|didn't|would|wouldn't|could|couldn't|must|may|might|won't|will|should|shall|please|let's|never|need|not|always|help|you|i|we|they|they'll|we'll|i'll|i'd|you'll)$/.test(
        prev,
      ) ||
      (!prev && /^(?:a|an|the|this|your|that|it|our|us|them|their|my|me|all|him|her)$/.test(next));
    const adj =
      /^(?:is|seems|feel|are|feels|am|was|were|look|looks|very|so|really|rather|quite|more|too|as|how|be|been|being|become|stay)$/.test(
        prev,
      );
    if (k === 'lives') {
      if (
        /^(?:my|our|your|their|his|her|its|whose|these|those|many|few|several|countless|most|both|all|two|three|four|five|nine|ten|hundred|thousand|million|civilian|ordinary|human|private|professional|daily|busy|short|long|longer|happy|better|normal|healthy|entire|whole|such|social|personal|young|active|separate|independent|innocent|future|real|everyday|sheltered|own|previous|double|wild|save|saved|saves|saving|lose|lost|losing|risk|risked|cost|change|changed|changes|changing|ruined|claim|claimed|take|taken|lead|leading)$/.test(
          prev,
        ) ||
        prev.endsWith("'s") ||
        /^\d+$/.test(prev)
      )
        return 1;
      if (/^(?:the|in|of|for|by|a|on)$/.test(prev) && !['in', 'on', 'at', 'near', 'by', 'here'].includes(next))
        return 1;
      if (
        /^(?:matter|are|have|were|changed|began|end|can|of|they|that|we)$/.test(next) &&
        !/^(?:who|he|she|it|everyone|someone|person|nobody|still|now|that|this|which)$/.test(prev)
      )
        return 1;
      return 0;
    }
    if (k === 'used' && next === 'to') {
      const auxiliary =
        /^(?:is|are|was|were|been|be|being|often|commonly|generally|also|widely|usually|frequently|mainly|traditionally|designed|mostly|typically|sometimes)$/.test(
          prev,
        );
      const habit =
        /^(?:getting|got|get|gets|became|becoming|grown|grow|grew|become|feel|not|never)$/.test(prev) ||
        /^(?:it|him|her|his|my|your|our|their|the|a|an|this|that|them|life|me|us|cold|hot|loud|working|walking|eating)$/.test(
          t[i + 2]?.toLowerCase(),
        ) ||
        /ing$/.test(t[i + 2] || '');
      return habit || !auxiliary ? 'VBD' : 'DEFAULT';
    }
    if (k === 'tears' && /^(?:up|down|off|apart|out|open|through|into)$/.test(next) && !noun) return 'VERB';
    if (k === 'winds' && /^(?:up|down|through|around|past|its|along|across|the|back|slowly)$/.test(next) && !noun)
      return 'VERB';
    if (
      k === 'presents' &&
      !noun &&
      /^(?:an?|the|his|her|its|them|a|several|us|me|itself|many|two|some|our)$/.test(next)
    )
      return 'VERB';
    if (k === 'subject' && prev === 'do' && next === 'do') return 0;
    if (
      k === 'read' &&
      /\b(?:have|has|had|we've|you've|they've|i've) (?:heard|seen|watched) (?:and|or) read\b/.test(context)
    )
      return 1;
    if (k === 'read') {
      if (
        /^(?:have|has|had|i've|you've|we've|they've|she's|he's|never|just|already|been|was|were)$/.test(prev) &&
        prev !== 'never' &&
        prev !== 'just'
      )
        return 1;
      if (
        /^(?:have|has|had|i've|you've|we've|they've|she's|he's|been|was|were)$/.test(second) &&
        /^(?:just|already|never|recently|first|only|ever|not)$/.test(prev)
      )
        return 1;
      if (/^(?:to|can|will|could|might|must|don't|did|didn't|do|please|go|let's|would|should|may|never)$/.test(prev))
        return 0;
      return +(
        /\b(?:yesterday|last night|last week|last month|last year|days? ago|months? ago|once|in \d{4}|carefully read it and)\b/.test(
          context,
        ) || /^(?:he|she|it)$/.test(prev)
      );
    }
    if (k === 'lead')
      return +(
        /\b(?:pipes?|pencils?|metal|chemical|paint|element|battery|acid|poisoning|leaden|zinc|copper|heavy|pb)\b/.test(
          context,
        ) && !verb
      );
    if (
      k === 'live' &&
      /\b(?:watch|watching|saw|see|stream|broadcast)\b.{0,35}\b(?:game|show|race|concert|event|match|performance) live\b/.test(
        context,
      )
    )
      return 1;
    if (
      k === 'live' &&
      /^(?:in|here|alone|there|with|together|for|near|off|at|on|under|next|by|outside|inside|where|longer|abroad)$/.test(
        next,
      ) &&
      !['broadcast', 'shown', 'recorded'].includes(prev)
    )
      return 0;
    if (k === 'live')
      return +(
        /^(?:music|show|band|audience|concert|radio|stream|video|football|matches?|news|wire|tv|broadcast|television|animals?|performances?|event|interview|from)$/.test(
          next,
        ) ||
        (/^(?:broadcast|went|go|goes|watch|aired|shown|streamed|caught|a|the|his|her|both|recorded)$/.test(prev) &&
          !['in', 'to', 'at'].includes(next))
      );
    if (k === 'wind')
      return +(verb || (/^(?:up|down|around|through|your|the|this)$/.test(next) && !noun && prev !== 'a'));
    if (k === 'tear')
      return +(
        verb ||
        /^(?:up|down|apart|off|out|into)$/.test(next) ||
        /wear and tear|tear in (?:the|his|her) (?:shirt|coat|paper|fabric)/.test(context)
      );
    if (k === 'minute')
      return +(
        /^(?:details?|particles?|amounts?|quantities|traces?|scales?|difference|portion|changes?|examination|portion|drop|fragments?)$/.test(
          next,
        ) || /^(?:very|absolutely|incredibly)$/.test(prev)
      );
    if (k === 'close' && (verb || /^(?:doors?|windows?|gates?|eyes|your|my|it|the|this|them|shop|down)$/.test(next)))
      return 0;
    if (k === 'close')
      return +(
        adj ||
        /^(?:by|to|together|enough|friends?|family|relatives?|relationship|contact|attention|look|match|behind|at|ties|up)$/.test(
          next,
        ) ||
        /^(?:a|his|her|our|my|their|kept|keep|sat|came|drew|get|got|too|stood|walked|near|remain|remained)$/.test(prev)
      );
    if (k === 'content') return +(adj || (/^(?:with|to)$/.test(next) && !noun));
    if (k === 'bass')
      return +/\b(?:caught|catch|fishing|fished|fish|lake|sea|river|striped|grilled|largemouth|baked|angler|tasty)\b/.test(
        context,
      );
    if (k === 'bow')
      return +(
        verb ||
        /\b(?:bow (?:down|to|politely|before)|take a bow|took a bow|gave a (?:low |little |deep |formal )?bow|bow of the)\b/.test(
          context,
        )
      );
    if (k === 'row')
      return +/\b(?:row (?:over|about|with)|argument|furious|bitter|angry|noisy|quarrel|terrible|loud)\b/.test(context);
    if (k === 'polish')
      return +(
        (raw === 'Polish' && !/^(?:your|the|this|my|his|her|our|it)$/.test(next)) ||
        /^(?:language|culture|people|history|food|music|cities|immigrants?|literature)$/.test(next)
      );
    if (k === 'wound')
      return +/\b(?:wound (?:up|down|back|its|a|her|his|my|the|around|through|itself)|ribbon|scarf|tightly|loosely|string|clock|wire|rope|clockwise|slowly wound)\b/.test(
        context,
      );
    if (k === 'dove')
      return +(
        next === 'into' ||
        next === 'under' ||
        next === 'off' ||
        (verb && next !== 'bird') ||
        /^(?:he|she|tom|mary)$/.test(prev)
      );
    if (k === 'sow')
      return +(
        /\b(?:piglets?|pig|barn|litter|sow and her|boar|farmyard)\b/.test(context) ||
        (/^(?:a|the|our)$/.test(prev) && !['seeds', 'the', 'grain'].includes(next))
      );
    if (k === 'sewer')
      return +(
        /\b(?:skilled|tailor|dressmaker|home|experienced|beginning|fabric|dress|cloth|stitching|sewing)\b/.test(
          context,
        ) && !/\b(?:drain|water|pipe|system)\b/.test(context)
      );
    if (k === 'invalid')
      return +(
        (/^(?:an|the|poor|one|become|became|care)$/.test(prev) && !/^([a-z]{2,})$/.test(next)) ||
        next === 'who' ||
        (next === 'for' && prev === 'an')
      );
    if (k === 'does')
      return +(
        /\b(?:deer|bucks|fawns|grazing|grazed|meadow|two does|three does)\b/.test(context) &&
        /^(?:the|two|three|many|these|those|her|female|and|several)$/.test(prev)
      );
    if (k === 'resume')
      return +(
        (/\b(?:job|cover letter|send|apply|applying|attach|attached|submit|updated|email|enclosed|writing|upload)\b/.test(
          context,
        ) &&
          !verb) ||
        /^(?:his|her|my|your|a|their)$/.test(prev) ||
        raw.includes('é')
      );
    const subject =
      /^(?:he|she|you|we|they|it|this|that|i)$/.test(prev) &&
      /^(?:can|could|will|would|must|may|might|should|do|did|does|has)$/.test(second);
    const afterPlural =
      /^[a-z]{3,}s$/.test(prev) &&
      !/^(?:its|this|his|was|has|as|is|us|thus|yes|less|class|business|process|news|across)$/.test(prev) &&
      !prev.endsWith('ss');
    if (k === 'compact')
      return verb || (afterPlural && /^(?:the|a|it|that|this|them|soil|sand|snow)$/.test(next))
        ? 2
        : /^(?:signed|a|the|their|her|his)$/.test(prev) &&
            (!next || !/[a-z]/i.test(next) || ['with', 'between', 'to', 'for'].includes(next))
          ? 1
          : 0;
    if (k === 'learned')
      return +(
        /^(?:man|woman|judge|friend|scholar|person|professor|journal|doctor|opinion|society|men|colleague|paper|gentleman)$/.test(
          next,
        ) || prev === 'very'
      );
    if (k === 'blessed') return +!/^(?:day|silence|relief|virgin|peace|memory|mother|event|night)$/.test(next);
    if (k === 'graduate' && ['student', 'school', 'students', 'programme', 'program'].includes(next)) return 0;
    if (k === 'present' && (adj || next === 'time' || next === 'moment')) return 0;
    if (k === 'perfect' && (adj || prev === 'a' || prev === 'the' || next === 'day' || next === 'example')) return 0;
    if (
      k === 'frequent' &&
      [
        'visitor',
        'visitors',
        'questions',
        'user',
        'traveller',
        'traveler',
        'guest',
        'use',
        'trips',
        'changes',
        'flyer',
        'rain',
        'showers',
      ].includes(next)
    )
      return 0;
    if (k === 'entrance' && ['to', 'hall', 'ticket', 'fee', 'exam', 'door', 'gate'].includes(next)) return 0;
    if (k === 'produce' && /^(?:fresh|local|farm|organic|agricultural|seasonal|fruit|the|dairy)$/.test(prev)) return 1;
    if (
      k === 'use' &&
      (next === 'of' || /^(?:daily|regular|frequent|common|everyday|easy|limited|good|free|little|single)$/.test(prev))
    )
      return 1;
    if (k === 'conduct' && /^(?:good|poor|professional|personal|proper|public|moral)$/.test(prev)) return 1;
    if (nounFirst.has(k)) {
      if (
        subject ||
        (afterPlural &&
          (/^(?:against|as|with|in|the|these|this|a|their|our|that|us|them|on|at)$/.test(next) ||
            (k === 'conflict' && (!next || /^[.?]$/.test(next)))))
      )
        return 1;
    }
    if (
      verbFirst.has(k) &&
      !verb &&
      (/^(?:parking|driving|work|travel|residence|building|special|valid|temporary|household|industrial|weekly|monthly|daily|factory|recent|cold|warm|business|research|former|convicted|close|senior|trusted|new|main|strong|usual|full)$/.test(
        prev,
      ) ||
        (/^(?:a|an|the|one|this|that|my|his|her|your|our|their)$/.test(second) &&
          /^[a-z]{3,}$/.test(prev) &&
          !afterPlural))
    )
      return 1;
    if (nounFirst.has(k))
      return +(
        !noun &&
        (verb ||
          next === 'the' ||
          next === 'me' ||
          next === 'your' ||
          next === 'our' ||
          next === 'you' ||
          (next === 'that' && ['intimate', 'suspect'].includes(k)))
      );
    if (verbFirst.has(k)) return +(!verb && (noun || /^(?:of|in|is|was|from|will|has|for|between)$/.test(next)));
    return verb ? 'VERB' : noun ? 'NOUN' : adj ? 'ADJ' : 'DEFAULT';
  }
  function getToken(t, i, hint) {
    const raw = t[i],
      k = raw.toLowerCase(),
      lower = k.normalize('NFKD').replace(/\p{M}/gu, '');
    const single = t.length === 1 || (t.length === 2 && /^[,.:!?;]$/.test(t[1]));
    const prev = t[i - 1],
      next = t[i + 1],
      last = !next || /[.?!,;:]/.test(next);
    if (/^[.,?!:;—]$/.test(raw)) return raw;
    if (names[raw]) return names[raw];
    if (lower==='ct' && next?.toLowerCase()==='scan') return asLetters('CT');
    if (/^(?:pH|ph)$/.test(raw)) return asLetters('PH');
    if (single && /^(?:abc|cv|dj|sos|vip|hrh|llm|nlp|ai|gpu|cpu|api|sdk|css|url|dns|ide|uuid|cli|uat|html|ecg|ent|hiv|icu|mri|dna|ip|http|https|sql)$/i.test(raw)) return asLetters(raw);
    if (lower === 'lb') return 'pˈWnd';
    if (lower === 'quo') return uk?'kwˈQ':'kwˈO';
    if (lower === 'vis') return uk?'vˈiː':'vˈi';
    if (lower==='aids' && raw==='AIDS') return 'ˈAdz';
    if (Object.hasOwn(manual, lower)) {
      let variants = manual[lower],
        p = hint?.key === lower && Number.isInteger(hint.sense) ? hint.sense : whichSense(lower, t, i);
      if (single && hint?.sense === undefined) p = lower === 'polish' && raw === 'Polish' ? 1 : 0;
      if (typeof p === 'number' && variants[p]) return variants[p];
    }
    if (raw === 'Ms') return 'mˈɪz';
    if (!single && (!last || (k === 'a' && i === 0))) {
      const vowel =
        /^(?:[aeio]|honest|hour|heir|umbrella|uncle|under|up|ugly|until|ear|un[a-z])/i.test(next || '') &&
        !/^(one|once|euro|usual|uni[vcqft]|use|usa)/i.test(next || '');
      if (k === 'the') return vowel ? 'ði' : 'ðə';
      if (k === 'an') return 'ən';
      if (k === 'a') return 'ə';
      if (k === 'of') return 'əv';
      if (k === 'to') return vowel ? (uk ? 'tuː' : 'tu') : 'tə';
      if (k === 'and') return 'ənd';
      if (k === 'for') return uk && !vowel ? 'fə' : 'fəɹ';
      if (k === 'can' && i && /^(?:i|you|we|he|she|it|they|everyone)$/i.test(prev)) return 'kən';
      if (k === 'from') return 'fɹəm';
      if (k === 'at') return 'ət';
      if (k === 'was') return 'wəz';
      if (k === 'or') return uk && !vowel ? 'ɔː' : 'ɔɹ';
      if ((raw === 'AM' || raw === 'PM') && i) return asLetters(raw);
    }
    if (raw === 'PM' || (raw === 'AM' && !!prev) || (forceSpell.has(raw) && /^[A-Z]{2,10}$/.test(raw)))
      return asLetters(raw);
    const lookup = (x) => dictionary[x] || dictionary[x.toLowerCase()];
    let value = lookup(raw) || lookup(lower);
    if (value) {
      if (typeof value === 'string') return value;
      const pos = whichSense(lower, t, i);
      return (single && value.None) || value[pos] || value.DEFAULT;
    }
    if (/^[A-Z]{2,6}$/.test(raw) && !abbrev.has(lower)) return asLetters(raw);
    if (/^[A-Z]{2,6}s$/.test(raw) && forceSpell.has(raw.slice(0, -1)))
      return pronSuffix(asLetters(raw.slice(0, -1)), 's');
    const usSpelling = lower
      .replace(/isation(s?)$/, 'ization$1')
      .replace(/ising$/, 'izing')
      .replace(/ised$/, 'ized')
      .replace(/our(s?)$/, 'or$1');
    if (usSpelling !== lower && dictionary[usSpelling]) {
      let p = baseForm(usSpelling);
      if (uk && /isation/.test(lower)) p = p.replace(/ɪzˈA|əzˈA/, 'IzˈA');
      return p;
    }
    let apost = raw.match(/^(.+)'(s|d|ve|ll|re|m)$/i);
    if (apost) {
      const x = apost[1],
        s = apost[2].toLowerCase(),
        v = names[x] || baseForm(x) || baseForm(x.toLowerCase()) || inflect(x.toLowerCase());
      if (v) return s === 's' ? pronSuffix(v, 's') : v + contractions[s];
    }
    if (raw.length === 1 && /[A-Z]/i.test(raw)) return asLetters(raw);
    return inflect(raw) || inflect(lower);
  }
  function prepare(text, hint) {
    if (!text || text.length > 1800 || /https?:\/\/|www[.]|[<>@]/i.test(text)) return { error: 'unsupported' };
    let expanded = expand(text);
    if (/[^\s\p{L}\p{M}'.;,!:?—]/u.test(expanded)) return { error: 'unspoken character', expanded };
    const tokens = expanded.match(/\p{L}[\p{L}\p{M}]*(?:'\p{L}+)*|[.,!;:?—]/gu) || [];
    let unknown = [],
      parts = [];
    for (let i = 0; i < tokens.length; i++) {
      let p = getToken(tokens, i, hint);
      if (!p) {
        unknown.push(tokens[i]);
        continue;
      }
      parts.push(p.replaceAll('ʔ', 't'));
    }
    let phones = parts
      .join(' ')
      .replace(/ ([.,!?;:])/g, '$1')
      .replace(/[,;]+(?=[.!?])/g, '')
      .replace(/[,;]\s*[,;]+/g, ',')
      .trim();
    if (phones.length && /[^.?!;,]$/.test(phones)) phones += '.';
    if (unknown.length) return { expanded, unknown, phones, error: 'unrecognized words' };
    if (!phones || !/[\p{L}]/u.test(phones)) return { error: 'no text', expanded };
    return {
      expanded,
      unknown,
      phones,
      error: unknown.length ? 'unrecognized words' : phones.length > 495 ? 'too long' : '',
    };
  }
  return { prepare, expand, whichSense, sayNum };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { englishReader };
