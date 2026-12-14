// Reading may promote an inflected spelling to its lemma. Only use local
// sentence evidence for ambiguous forms; keep access to the printed form.
let localWordSense;
const uncommonForms = new Set(
  'lives leaves rose saw left found born lay fell felt being does means used said led stood thought wore'.split(' '),
);
function contextLemma(surface, tokens, i) {
  const w = readingSpelling(surface);
  if (!uncommonForms.has(w)) return wordLookup(surface);
  const w0 = (tokens[i - 2] || '').toLowerCase(),
    a = (tokens[i - 1] || '').toLowerCase(),
    b = (tokens[i + 1] || '').toLowerCase(),
    c = (tokens[i + 2] || '').toLowerCase();
  const art =
    /^(?:the|a|an|this|that|any|another|each|our|my|his|your|their|her|its|some|one|no|every|several|two|new|old|right|many|these|those|such|very|more|next|other)$/.test(
      a,
    ) || a.endsWith("'s");
  const subject = /^(?:he|she|it|this|that|which|who|everyone|someone|nobody|each|what|one)$/.test(a);
  const pronoun = subject || /^(?:i|you|we|they|people)$/.test(a);
  const aux = /^(?:am|is|are|was|were|be|been|has|had|have|having|just|already|got|not|never)$/.test(a);
  const inf =
    /^(?:to|will|could|must|may|can|cannot|would|might|should|shall|not|did|do|does|didn't|don't|please|let's)$/.test(
      a,
    );
  let key;
  switch (w) {
    case 'lives':
      localWordSense ??= englishReader({}).whichSense;
      key = localWordSense(w, tokens, i) === 1 ? 'life' : 'live';
      break;
    case 'leaves':
      key =
        subject ||
        (!art && /^(?:at|for|a|an|his|her|their|him|us|it|no|work|home|behind|early|late|school|tomorrow)$/.test(b)) ||
        /^(?:train|bus|flight|ship|boat|father|mother|student|boy|girl|always|sometimes|usually|finally|quietly)$/.test(
          a,
        )
          ? 'leave'
          : 'leaf';
      break;
    case 'rose':
      key =
        !art &&
        a !== 'compass' &&
        (pronoun ||
          /^(?:to|by|from|above|steadily|rapidly|again|sharply|up|over|through)$/.test(b) ||
          /^(?:sun|prices?|moon|water|temperature|level|temperatures|rate|rates|number)$/.test(a))
          ? 'rise'
          : 'rose';
      break;
    case 'saw':
      key = (art && !pronoun) || inf || ['hand', 'power', 'electric', 'circular'].includes(a) ? 'saw' : 'see';
      break;
    case 'left':
      key =
        /^(?:side|arm|right|bank|knee|leg|hand|foot|paw|eye|ear|wing|turn|corner|column|edge|end|half|shoulder|collar|thumb|handed|lane|wall)$/.test(
          b,
        ) ||
        /^(?:turn|turns|turned|turning|upper|lower|bottom|top|far|extreme|from|to|on|toward|towards|keep|stage)$/i.test(
          a,
        ) ||
        (art && !pronoun && !aux)
          ? 'left'
          : 'leave';
      break;
    case 'found':
      key = inf && !aux ? 'found' : 'find';
      break;
    case 'born':
      key = 'born';
      break;
    case 'lay':
      key = inf || /^(?:eggs?|a|an|the|their|my|your|her|its|out|down|off)$/.test(b) ? 'lay' : 'lie';
      break;
    case 'fell':
      key = inf || (art && !pronoun) ? 'fell' : 'fall';
      break;
    case 'felt':
      key = (art && !pronoun) || ['hat', 'tip', 'pen', 'fabric'].includes(b) ? 'felt' : 'feel';
      break;
    case 'being':
      key =
        (art && !['that', 'this'].includes(a)) ||
        a === 'human' ||
        a === 'living' ||
        a === 'well' ||
        (a === 'into' && w0 === 'come')
          ? 'being'
          : 'be';
      break;
    case 'does':
      localWordSense ??= englishReader({}).whichSense;
      key = localWordSense(w, tokens, i) === 1 ? 'doe' : 'do';
      break;
    case 'means':
      key =
        (!subject && art) ||
        /^(?:by|as|of|through|via|transport|the|financial|primary|main|alternative|only)$/.test(a) ||
        (b === 'of' && c)
          ? 'means'
          : 'mean';
      break;
    case 'used':
      key =
        (art && !pronoun) || (!aux && ['car', 'cars', 'books', 'goods', 'clothing', 'vehicle', 'vehicles'].includes(b))
          ? 'used'
          : 'use';
      break;
    case 'said':
      key = a === 'the' ? 'said' : 'say';
      break;
    case 'led':
      key = surface === 'LED' ? 'led' : 'lead';
      break;
    case 'stood':
      key = 'stand';
      break;
    case 'wore':
      key = 'wear';
      break;
    case 'thought':
      key =
        (art && !pronoun) ||
        [
          'deep',
          'second',
          'free',
          'interesting',
          'critical',
          'school',
          'of',
          'without',
          'independent',
          'human',
          'in',
        ].includes(a) ||
        (/^(?:an|a|his|in|her|the|my|our|this)$/.test(w0) && !pronoun && !aux && !b) ||
        (b === 'of' && !pronoun && !aux)
          ? 'thought'
          : 'think';
      break;
    default:
      break;
  }
  return key && known(key) ? key : wordLookup(surface);
}
function sentenceTerms(text) {
  const tokens = engTokens(text);
  return tokens.map((surface, i) => contextLemma(surface, tokens, i));
}
