// ============================================
// CONTENT FILTER — lightweight client-side checks for free-text
// submissions (journal/task/recitation nodes, the reflection gates).
// A first line of defense at submit time, not a guarantee: creative
// misspellings/spacing slip past the word list, and none of this is
// real language understanding — a determined student can still work a
// couple of prompt keywords into unrelated sentences. Actually judging
// whether an answer demonstrates understanding needs a human, which is
// what the Dungeon Master's read-only student review view
// (student-view.html) is for.
//
// Expanded per a 2026 Filipino/Bisaya/English student slang reference
// compiled for this classroom -- deliberately broad by request: every
// term the reference document flags, across English, Tagalog, and
// Cebuano/Bisaya profanity AND casual Gen-Z/internet/gaming/texting
// slang, is treated as inappropriate for this app's spiritual and
// human formation context, not just outright profanity.
//
// Notably absent: "hell" and "damn"/"damnation", and "sex" on its
// own. This is a Religious Education app whose actual coursepack
// covers sin, judgment, salvation, and (via Theology of the Body /
// chastity content) human sexuality — students legitimately need to
// write those words reflecting on that coursework. These are the
// deliberate exceptions; everything else the reference document
// listed is here, plus explicit sexual vocabulary/phrases the
// original slang reference didn't cover at all.
//
// Also left out: the reference's own "Philippine code-switching"
// example SENTENCES (e.g. "Bro, yawa man ka.") -- those are
// illustrative combinations, not reusable list entries. Every
// individual word in them (yawa, buang, cooked, lock in, etc.) is
// already covered on its own. And "P.I." (the abbreviation for
// "Putang ina") is skipped as a bare two-letter-plus-periods token --
// too likely to false-positive on unrelated initials, and "putang
// ina" / "putang ina mo" below already cover the actual phrase.
// ============================================

const BANNED_WORDS = [
  // English profanity
  'fuck', 'fucking', 'fuckin', 'fuck you', 'shit', 'bullshit', 'bs', 'asshole',
  'bitch', 'bastard', 'dick', 'piss', 'cunt', 'whore', 'slut',
  'douche', 'motherfucker', 'retard', 'nigga', 'faggot', 'crap',
  'stfu', 'fml', 'af', 'wth', 'wtf', 'screw you', 'stupid', 'idiot',

  // English texting/internet slang the reference flags
  'lmao', 'lmfao', 'lol', 'fr', 'frfr', 'idk', 'idc', 'ikr', 'imo',
  'tbh', 'slr', 'skl',

  // Cebuano / Bisaya
  'pisti', 'peste', 'yawa', 'yawa ka', 'piste ka', 'buang', 'buang ka',
  'giatay', 'giatay ka', 'animal ka', 'atay', 'sus', 'sus nako',
  'ambot', 'samok', 'paugat', 'kapal ug nawong', 'way ayo', 'bitaw',
  'lagi', 'atik', 'bai', 'bay', 'pre', 'bes', 'beshi', 'bisdak',
  'awts', 'hala', 'pastilan', 'petmalu', 'sabaw', 'push', 'tarungun',
  '8080 ka ba', 'baho', 'bahog',

  // Filipino / Tagalog
  'putang ina', 'putang ina mo', 'gago', 'gaga', 'tanga', 'bobo',
  'ulol', 'bwisit', 'leche', 'lintik', 'hayop ka', 'pakyu', 'kupal',
  'walang hiya', 'siraulo', 'pikon', 'epal', 'feelingera',
  'feelingero', 'dasurv', 'iyacc', 'naur', 'arat', 'omsim', 'oms',
  'chariz', 'charot', 'chz', 'budol', 'deins', 'keri', 'bussin',
  'nonchalant', 'main character energy',

  // Connector words from the reference doc's Philippine code-switching
  // examples (Section F) that aren't already covered above. "Wala" is
  // deliberately excluded -- it's core Bisaya/Tagalog grammar ("none/
  // nothing/there isn't"), not slang.
  'bro', 'grabe',

  // Gen-Z / internet jargon
  'no cap', 'cap', 'bet', 'lowkey', 'highkey', 'rizz', 'w', 'dub', 'l',
  'goat', 'goated', 'mid', 'fire', 'slay', 'ate', "it's giving",
  'delulu', 'cringe', 'based', 'valid', 'ratio', 'cook',
  'let him cook', 'cooked', 'skill issue', 'touch grass', 'npc',
  'yapping', 'yapper', 'brainrot', 'aura', 'aura points', 'lock in',
  'crash out',

  // Filipino social-media / relationship / everyday slang
  'sana all', 'lodi', 'werpa', 'eme', 'emz', 'chika', 'jowa',
  'ghosting', 'relate', 'flex', 'forda', 'shet', 'shuta', 'labs',
  'astig', 'kilig', 'beshie', 'oks', 'luh', 'tara', 'seen zone',
  'fomo', 'yolo', 'chibog', 'keri lang', 'walwal',

  // Gaming / online jargon
  'gg', 'ggwp', 'ez', 'diff', 'carry', 'feed', 'feeding', 'afk',
  'clutch', 'nerf', 'buff', 'op', 'noob', 'smurf', 'tilted', 'sweaty',
  'wipe',

  // Explicit sexual content -- reported missing from the earlier
  // pass (that slang reference didn't cover explicit vocabulary,
  // just profanity/insults/casual slang). "sex" itself is
  // deliberately NOT here, same reasoning as hell/damn above: a
  // Theology of the Body / chastity module legitimately uses
  // "sex"/"sexuality" academically, so only explicit phrases and
  // outright vulgar terms are blocked, not the bare word.
  'iyot', 'iyot ta', 'oten', 'bilat', 'kiss ko bilat', 'kiss ko oten',
  'chupa', 'sexual intercourse', 'phone sex', 'same sex intercourse',
  'same-sex intercourse',

  // Jornie, 2026-10-16: "all English, Bisaya and Tagalog words that are
  // not moral or ethical". Profanity, vulgar and sexual words, slurs and
  // insults, with their common spellings. Left out on purpose, because
  // students need them in their normal sense: "hayop"/"animal", "atay"
  // alone in Tagalog, "ina mo" (your mother), "buto" (bone/seed),
  // "libog" (Bisaya: confusing), "demonyo", "Pepe" (Rizal), "tae"
  // alone (Korean names), and the
  // academic words a Morality class uses (pornography, masturbation,
  // adultery, prostitute). A few that do have a normal sense are
  // allowed in coursework only (see COURSEWORK_EXEMPT below).
  // English
  'fck', 'fk', 'fuk', 'fuq', 'fvck', 'phuck', 'fucc', 'fucker', 'fuckers', 'fucked', 'fucks',
  'motherfucking', 'mf', 'mofo', 'shitty', 'shits', 'shyt', 'dipshit', 'horseshit', 'shithead',
  'bitches', 'bitchy', 'biatch', 'son of a bitch', 'ass', 'asses', 'assholes', 'dumbass',
  'jackass', 'badass', 'smartass', 'kiss my ass', 'goddamn', 'goddamnit', 'goddammit',
  'dickhead', 'dicks', 'cock', 'cocksucker', 'pussy', 'pussies', 'twat', 'wanker', 'wank',
  'prick', 'bollocks', 'tits', 'titties', 'boobs', 'boobies', 'porn', 'horny', 'nudes',
  'blowjob', 'handjob', 'jizz', 'dildo', 'jerk off', 'jack off', 'hoe', 'hoes', 'thot',
  'skank', 'slutty', 'sluts', 'whores', 'bastards', 'retarded', 'retards', 'nigger',
  'niggers', 'niggas', 'fag', 'fags', 'faggots', 'dyke', 'tranny', 'chink', 'spic',
  'kys', 'kill yourself', 'go die', 'shut up', 'dumb', 'moron', 'morons', 'imbecile',
  'loser', 'scum', 'scumbag', 'idiots', 'gtfo', 'omfg',
  // Tagalog
  'puta', 'puta ka', 'pota', 'potangina', 'potaena', 'tangina', 'tang ina', 'tangina mo',
  'tang ina mo', 'kingina', 'kinginamo', 'pucha', 'punyeta', 'putragis', 'tarantado',
  'tarantada', 'gagu', 'gago ka', 'tanga ka', 'ulul', 'olol', 'ulol ka', 'hinayupak',
  'lecheng', 'buwisit', 'bwiset', 'pakshet', 'pakingshet', 'engot', 'inutil', 'abnoy',
  'abno', 'mongoloid', 'kantot', 'kantutan', 'jakol', 'salsal', 'tamod', 'titi', 'tite',
  'puke', 'puday', 'pekpek', 'bayag', 'burat', 'etits', 'kepyas', 'hindot', 'tsupa',
  'chupain', 'pokpok', 'malandi', 'tae ka', 'kain tae',
  // Cebuano / Bisaya
  'yawaa', 'yawara', 'piste', 'pisteng yawa', 'atay ka', 'boang', 'boang ka', 'bugo', 'tonto', 'animala', 'otin', 'iyota', 'iyoti', 'iyotan', 'yati', 'lubot',
  'lubotan', 'bigaon', 'kolera ka', 'mangtas',

  // Jornie's second list, 2026-10-16: swear words, softened "disguise"
  // words and trash talk. Not added, because they also mean something
  // students must be free to write: "simba ko" (going to Mass), "kaluoy"
  // (God's mercy), "kanser" alone (an illness), "ubos"/"pulbos"
  // (everyday words) -- the insulting phrases are listed instead.
  // "bogo" is added at Jornie's request even though it is also a city.
  'piece of shit', 'bilat sa imong ina', 'bilat ibat', 'bogo',
  'freaking', 'freakin', 'frickin', 'fricking', 'son of a gun', 'what the heck', 'what the fudge',
  'putsa', 'putek', 'gunggong', 'anak ng puta', 'anak ng tinapa', 'anak ng pating',
  'yawa ra', 'yawords', 'pesteng giatay', 'giah', 'kayata',
  'newb', 'trash', 'garbage', 'cry more', 'mad coz bad', 'mad cuz bad',
  'iyakin', 'pabuhat', 'palas-on', 'palason', 'kanser ka', 'kanser sa team',
  'hilak lang', 'saba diha',

  // The ReEd 102 conduct dictionary (Jornie, 2026-10-16), shared by both
  // portals: the entries the lists above did not already have. Jornie:
  // every one of them locks the student out, like the rest of this list.
  // English
  'piss off', 'fuk u', 'f u', 'jerk', 'you suck', 'clown',
  // Tagalog
  'putangina', 'tanginamo', 'tngina', 'tngna', 'tangna', 'pakshit', 'pak yu', 'boba',
  'bobong', 'tangang', 'unggoy', 'walang kwenta', 'walang silbi', 'ampaw', 'basura ka',
  'bano', 'squammy', 'duwag', 'feeling magaling', 'ang hina mo', 'ang tanga mo',
  'bobo ka',
  // Cebuano / Bisaya
  'pisting yawa', 'pisting yawa ka', 'buanga', 'gi atay', 'giahak', 'pakyu ka',
  'bilat nimo', 'burikat', 'bogo ka', 'bogoa', 'bugoa', 'way utok', 'walay utok',
  'way pulos', 'walay pulos', 'walay ayo', 'pahong', 'pahonga', 'hilas', 'hilasa',
  'hambog', 'hambogero', 'hanggaw', 'unggoy ka', 'bati kag nawong', 'luod ka',
  'inutil ka', 'hilom diha',
  // Gaming trash talk
  'ez win', 'easy win', 'git gud', 'get good', 'nub', 'bot ka', 'bot player', 'weak',
  'weak ka', 'talo ka', 'iyak', 'iyak ka', 'crybaby', 'sarap umiyak', 'bobo gaming',
  'delete the game', 'uninstall ka na', 'mag uninstall ka na', 'wala kang skill',
  'wala kay skill', 'way skill', 'pildi ka', 'pildi naka', 'loser ka', 'trash player',
  'tapon ka'
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Ordinary English words that are ALSO on the slang list above, but that a
// reflection on Catholic formation uses in their normal sense all the time
// ("tongues of fire", "carry my cross", "feed the hungry", "Jesus ate with
// sinners", "I can relate", "based on the Gospel", "mid-term"). Run against
// real coursework sentences, the full list rejected nine of ten -- and a
// rejected reflection blocks the student from unlocking the next season.
// These are exempt ONLY for graded coursework (reflections, season
// journals), never for the class chat, where the slang meaning is exactly
// what the filter is there to stop. Edit this set to tune it.
const COURSEWORK_EXEMPT = new Set([
  'fire', 'carry', 'feed', 'feeding', 'ate', 'relate', 'based', 'valid',
  'mid', 'pre', 'push', 'wipe', 'cook', 'cap', 'bet', 'buff', 'ratio', 'diff', 'op',
  // Bible and Morality-class senses: Balaam's ass, "the cock crowed",
  // "kick against the pricks", "the dumb spoke", "shut up in prison",
  // "a loser in this world", writing about the sin of porn, "a chink in
  // the armor", "the scum of the world" (1 Cor 4:13).
  'ass', 'asses', 'cock', 'prick', 'dumb', 'shut up', 'loser', 'porn', 'chink', 'scum',
  // "care for creation: no trash, no garbage", "I was an iyakin child".
  'trash', 'garbage', 'iyakin',
  // From the ReEd 102 dictionary: trash talk in the chat, honest words in
  // a reflection ("I felt weak", "I wanted to get good grades").
  'weak', 'clown', 'iyak', 'get good', 'easy win', 'cry more',
  // Jornie, 2026-12-04 (found in ReEd 102's quest lessons, where a student
  // quoting the lesson was locked out for 30 days): ordinary words ("the
  // Lord cooked fish on the shore", "anchors that hold us at bay", "slay
  // men with the sword", "goat wool", "shovels and hoes"), and everyday
  // words with a plain meaning ("flex my muscles", "an aura of peace",
  // "sweaty after work"). "Stupid" and "idiot(s)" stay banned everywhere
  // (Jornie, 2026-12-04).
  'cooked', 'bay', 'slay', 'goat', 'hoe', 'hoes',
  'flex', 'aura', 'clutch', 'sweaty', 'tilted'
]);

// "Fr." before a name is Father (Fr. Pedro), not the slang "fr" (for real).
const FATHER_TITLE = /\bFr\.?(?=\s+[A-Z])/g;
// "Ez" before a chapter number is the Book of Ezekiel ("Ez 36:26"), not
// the gaming "ez" (easy).
const EZEKIEL = /\bez\.?(?=\s*\d)/gi;
const withoutTitles = (text) => text.replace(FATHER_TITLE, ' ').replace(EZEKIEL, ' ');

// A whole word, where a letter with an accent counts as a letter. JavaScript's
// \b does not: it read "Léon" as "L" + "on" and "Kraków" as "Krak" + "w",
// and found the listed "l" and "w" (fixed 2026-12-04). No lookbehind: see
// findDisguisedWord.
const wordBefore = '(?:^|[^\\p{L}\\p{N}_])';
const wordAfter = '(?![\\p{L}\\p{N}_])';

// ---- disguised words ----
// Matching whole words exactly as typed lets "b o b o", "b.o.b.o",
// "8080", "b0b0" and "bobooo" all walk straight past the list, so every
// check also undoes the usual tricks and looks again (Jornie, 2026-10-07:
// "block it in the entire system of the portal"):
//   spelled out    letters split by spaces, dots, dashes, underscores
//                  or stars are joined back up ("b o b o" -> "bobo"),
//                  and a word hidden among other single letters is
//                  still found ("u r a b o b o")
//   look-alikes    digits and symbols standing in for letters inside a
//                  word are swapped back ("b0b0", "g@go", "$hit")
//   all digits     a word written entirely in digits ("8080" for bobo).
//                  Only the spellings listed in DIGIT_WORDS: turning
//                  every number into letters would start rejecting room
//                  numbers and scores ("473" reads as "ate")
//   stretched      a letter repeated three or more times is cut down
//                  ("bobooo", "gaaago")
//   run together   a listed phrase typed without its spaces
//                  ("putangina" for "putang ina")
//
// Un-disguising can only ever flag MORE text, and a wrongly rejected
// reflection blocks a student from the next season, so two limits keep
// it honest:
//   - Look-alikes and stretched letters only count for list entries of
//     four letters or more. Without that, "www.vatican.va" reads as the
//     slang "w", vitamin "B5" as "bs" and "1mo" (one month) as "imo".
//   - The coursework exemptions (COURSEWORK_EXEMPT) apply here too.
// Still not caught: misspellings ("bubu"), words run together, and any
// sentence that is unkind without using a listed word. That needs a
// human, as the note at the top of this file says.

const LOOKALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };
const DIGIT_WORDS = { 8080: 'bobo' };
const unswap = (token) => {
  if (DIGIT_WORDS[token]) return DIGIT_WORDS[token];
  return /[a-z]/.test(token) && /[0134578@$]/.test(token) ? token.replace(/[0134578@$]/g, (ch) => LOOKALIKES[ch]) : token;
};
// Entries long enough that a match after un-disguising is not a coincidence.
const LONG_WORDS = BANNED_WORDS.filter((word) => word.length >= 4);
// ...and, of those, the single words that can be spotted INSIDE a run of
// spelled-out letters.
const HIDEABLE_WORDS = LONG_WORDS.filter((word) => /^[a-z]+$/.test(word));
// Listed phrases with their spaces taken out ("putang ina" -> "putangina").
const SQUASHED_PHRASES = BANNED_WORDS
  .filter((word) => /^[a-z]+(?: [a-z]+)+$/.test(word))
  .map((word) => ({ word, squashed: word.replace(/ /g, '') }))
  .filter((phrase) => phrase.squashed.length >= 6);
const squashedIn = (text, coursework, wholeWord) => {
  const hit = SQUASHED_PHRASES.find((p) => allowed(p.word, coursework) &&
    (wholeWord ? new RegExp(`${wordBefore}${p.squashed}`, 'u').test(text) : text.includes(p.squashed)));
  return hit ? hit.word : null;
};

const allowed = (word, coursework) => !(coursework && COURSEWORK_EXEMPT.has(word));

/** The first entry of `words` present in `normalized` as a whole word, or null. */
function matchWholeWord(words, normalized, coursework) {
  // A single letter ("l", "w") followed by an apostrophe is a name, not the
  // slang: "L’Aquila", "O’Brien".
  return words.find((word) => allowed(word, coursework) &&
    new RegExp(`${wordBefore}${escapeRegExp(word)}${word.length === 1 ? "(?![\\p{L}\\p{N}_'’])" : wordAfter}`, 'iu').test(normalized)) || null;
}

/** A banned word written exactly as it is on the list. */
function findPlainWord(text, coursework) {
  return matchWholeWord(BANNED_WORDS, withoutTitles(text).toLowerCase(), coursework);
}

// Stars standing in for letters ("f*ck", "s**t", "p*ta", "g*go"): each
// star may hide one letter. The word must start and end with a letter and
// show at least two, and only listed single words of four letters or more
// are tried, so a lone "*" or a footnote mark never matches. Shared with
// ReEd 102 (2026-10-16).
function findMaskedWord(lower, coursework) {
  const masked = lower.match(/\b[a-z][a-z*]*\*[a-z*]*[a-z]\b/g) || [];
  for (const token of masked) {
    if ((token.match(/[a-z]/g) || []).length < 2) continue;
    const pattern = new RegExp(`^${token.replace(/\*/g, '[a-z]')}$`);
    const hit = HIDEABLE_WORDS.find((word) => allowed(word, coursework) && pattern.test(word));
    if (hit) return hit;
  }
  return null;
}

/** A banned word hidden by one of the tricks described above. */
function findDisguisedWord(text, coursework) {
  // "!" between letters stands for i ("sh!t", "b!tch"). No regex
  // lookbehind anywhere in this file: Safari before iOS 16.4 can't parse
  // it, and one such pattern stops the whole module (and every page that
  // imports it) from loading on those phones. "Fr" and "Ez" titles are
  // taken out here too, as in findPlainWord.
  const lower = withoutTitles(text).toLowerCase().replace(/([a-z])!(?=[a-z])/g, '$1i');

  const masked = findMaskedWord(lower, coursework);
  if (masked) return masked;
  const plain = matchWholeWord(BANNED_WORDS, lower, coursework);
  if (plain) return plain;

  // Spelled out: three or more single characters in a row with only
  // separators between them.
  const runs = [...lower.matchAll(/(?:^|[^a-z0-9@$])((?:[a-z0-9@$][\s.\-_*]+){2,}[a-z0-9@$])(?![a-z0-9@$])/g)].map((m) => m[1]);
  for (const run of runs) {
    const joined = unswap(run.replace(/[\s.\-_*]+/g, ''));
    const exact = matchWholeWord(BANNED_WORDS, joined, coursework);
    if (exact) return exact;
    const inside = HIDEABLE_WORDS.find((word) => allowed(word, coursework) && joined.includes(word));
    if (inside) return inside;
    const phrase = squashedIn(joined, coursework, false);
    if (phrase) return phrase;
  }

  // Look-alikes and stretched letters, word by word.
  const swapped = lower.replace(/[a-z0-9@$]+/g, unswap);
  for (const variant of [swapped, swapped.replace(/([a-z])\1{2,}/g, '$1'), swapped.replace(/([a-z])\1{2,}/g, '$1$1')]) {
    const phrase = squashedIn(variant, coursework, true);
    if (phrase) return phrase;
    if (variant === lower) continue;
    const found = matchWholeWord(LONG_WORDS, variant, coursework);
    if (found) return found;
  }
  return null;
}

/** The first banned word found in `text`, written plainly or disguised,
 *  or null. `coursework: true` applies COURSEWORK_EXEMPT (see above).
 *  Every free-text box in the portal goes through this one function:
 *  class chat, reflections, season tasks, and gift notes. */
export function findBannedWord(text, { coursework = false } = {}) {
  const value = String(text ?? '');
  return findPlainWord(value, coursework) || findDisguisedWord(value, coursework);
}

export function containsBannedWord(text, options) {
  return findBannedWord(text, options) !== null;
}

// Catches keyboard-mashing ("asdfasdf", "kjkjkjkj", one huge spaceless
// run-on), not bad spelling or bad grammar. A "word" over 20 letters
// (longer than any real English word), with too low a vowel ratio, or
// with a run of 5+ consonants in a row, essentially never happens in
// real English — all near-certain signs of mashed keys. Requiring 70%
// of words to clear that bar tolerates the occasional typo/abbreviation
// /proper noun without tolerating a submission that's mostly noise.
//
// That alone let mashing through when it happened to contain vowels
// (Jornie, 2026-10-16: "andjasnjcas skcnaknc asduiwd asnfiofio" passed,
// alone and inside a reflection). So some words are now called MASHED
// outright, on signs no real English, Tagalog or Cebuano word shows:
//   - three keys side by side on a keyboard row ("asd", "jkl", "qwe")
//   - a letter pair that no word in these languages has ("jc", "qx")
//   - six or more consonants in a row, or no vowel at all in a word of
//     five letters or more
//   - the same few letters three times over ("asdasdasd", "kjkjkj")
// A text is mashing if two such words appear anywhere in it, or one in a
// short message. Laughs ("hahaha") and common texting shorthand ("pls",
// "nmn", "kc") are never counted. Shared with ReEd 102; checked against
// every quest text there without a false alarm.

const KEYBOARD_RUNS = ['asd', 'sdf', 'dfg', 'fgh', 'ghj', 'hjk', 'jkl', 'lkj', 'kjh', 'qwe', 'ewq', 'qwd', 'zxc', 'xcv', 'cvb', 'vbn', 'bnm', 'mnb'];
const IMPOSSIBLE_PAIRS = /jc|jf|jg|jl|jm|jp|jq|jt|jv|jw|jx|jz|qj|qk|qx|qz|qg|qf|qh|qp|qw|vq|vx|vj|vz|wq|wx|wj|xj|xq|xz|zx|zq|zj|cj|gj|kq|kx|kz|mq|pq|tq|bq|fq|gq|lq|rq/;
const LAUGH = /^(?:ha|he|hi|ho|hu|ah|eh|ja|wa|xd)+h?$/;
const SHORTHAND = new Set((
  'pls plz thx tnx ty np brb btw ngl smh lmk ppl msg dm pm nvm sry srry ttyl hbu wbu tmrw rn ' +
  'hrs mins yrs pcs sched cr hmm hmmm hm mm mhm shh psst brr grr tsk zzz ' +
  'kc nmn lng sna kng ksi pwd mgnda nkk ntn dn sya tlga ung yng sbi bkt bkit cnu sn tpos tps'
).split(' '));

function isMashed(word) {
  if (word.length < 3 || SHORTHAND.has(word) || LAUGH.test(word)) return false;
  if (word.length > 20) return true;
  if (KEYBOARD_RUNS.some((run) => word.includes(run))) return true;
  if (IMPOSSIBLE_PAIRS.test(word)) return true;
  if (/[^aeiouy']{6,}/.test(word)) return true;
  if (word.length >= 5 && !/[aeiouy]/.test(word)) return true;
  if (/(.{2,4})\1\1/.test(word)) return true;
  return false;
}

/** The words in `text` that are plainly mashed keys, as described above. */
export function mashedWords(text) {
  const words = String(text ?? '').toLowerCase().match(/[a-z']+/g) || [];
  return words.filter(isMashed);
}

export function looksLikeGibberish(text) {
  const words = text.toLowerCase().match(/[a-z']+/g) || [];
  if (words.length === 0) return true;

  const mashed = words.filter(isMashed).length;
  if (mashed >= 2 || (mashed >= 1 && words.length <= 6)) return true;

  const realLooking = words.filter((word) => {
    if (word.length <= 2 || SHORTHAND.has(word) || LAUGH.test(word)) return true;
    if (word.length > 20) return false;
    const vowelRatio = (word.match(/[aeiou]/g) || []).length / word.length;
    if (vowelRatio < 0.2) return false;
    if (/[^aeiou']{5,}/.test(word)) return false;
    return true;
  });

  return realLooking.length / words.length < 0.7;
}

// Leftovers that show an answer was lifted from an AI assistant rather
// than written: a menu of options, the assistant talking to the student,
// chat formatting, unfilled placeholders. Deliberately narrow. It cannot
// tell whether clean, fluent writing came from a person or a machine
// (nothing can, reliably), so it only fires on text no student would
// write as their own answer. Everything else is the teacher's call, via
// a revision request (revisionNotice.js).
const ASSISTANT_LEFTOVERS = [
  /\boption\s*(?:\d|[a-c]\b)\s*[:(\-–—]/i,                                   // "Option 1 (Growth):", "Option B -"
  /\bas an ai\b|\bai language model\b|\bi(?:'m| am) (?:just |only )?an ai\b/i,
  /^\s*(?:sure|certainly)(?:!|[,.]\s+here\b)/i,                               // "Sure! Here's...", "Certainly, here is..."
  /\bhere(?:'s| is| are)\s+(?:a|an|some|the|your|two|three|four|\d+)\s+(?:[\w-]+\s+){0,3}(?:versions?|drafts?|options?|rewrites?|samples?|examples?)\b/i,
  /\b(?:i hope this helps|would you like me to|let me know if you(?:'d| would)?\s+(?:like|need|want)|feel free to (?:adjust|edit|modify|customi[sz]e|change|tweak|use)|i can (?:also )?(?:make|shorten|lengthen|rewrite|adjust|simplify) (?:it|this|that))\b/i,
  /\b(?:shorter|longer|simpler|simplified|formal|casual|tagalog|bisaya|cebuano|english|revised|polished)\s+version\s*[:)\-–—]/i,
  /\[(?:your|insert|name|student|school|teacher|date|topic)\b[^\]]{0,30}\]/i, // "[Your Name]"
  /\(\s*\d{2,4}\s*words?\s*\)/i,                                              // "(150 words)"
  /\*\*[^*\n]{2,60}\*\*/,                                                     // **bold**
  /^\s{0,3}#{1,4}\s+\S/m                                                      // "## Heading"
];

export function looksLikeAssistantPaste(text) {
  const value = String(text ?? '');
  return ASSISTANT_LEFTOVERS.some((pattern) => pattern.test(value));
}

export const ASSISTANT_PASTE_MESSAGE = 'This reads like text taken from an AI assistant (for example a list of options, or the assistant\'s own notes to you). Please write your answer yourself, in your own words.';

// ---- AI-written answers (Jornie, 2026-10-16) ----
// Blocks coursework that shows several signs of AI writing at once, from
// Jornie's checklist: overly polished language, repetitive structure, no
// personal voice, references, sudden improvement over the student's own
// earlier answers. No single sign is enough: an answer is refused only
// when its score reaches AI_BLOCK_SCORE.
//
// Tuned on 2026-10-16 against every answer already in the portal (237
// long enough to judge): it would have refused none of them, and it
// refused every textbook chatbot answer tried. It cannot catch a plain,
// natural AI answer, which reads like a good student's; trying to would
// mean refusing careful honest writers, so those stay the teacher's call
// (revisionNotice.js). Answers under 60 words are never judged.
const AI_PHRASES = [
  'delve', 'delves', 'delving', 'tapestry', 'testament to', 'in conclusion', 'furthermore', 'moreover',
  'additionally', 'it is important to note', 'it is worth noting', 'plays a crucial role', 'plays a vital role',
  'pivotal', 'multifaceted', 'foster', 'fosters', 'fostering', 'underscore', 'underscores', 'underscoring',
  'navigate', 'navigating', 'realm', 'embark', 'embarking', 'resonate', 'resonates', 'serves as a reminder',
  'serves as a', "in today's world", "in today's society", 'nuanced', 'holistic', 'intricate', 'intricacies',
  'unwavering', 'transformative', 'invaluable', 'profound', 'profoundly', 'paramount', 'encompasses',
  'encompassing', 'a deeper understanding', 'deeper appreciation', 'ever-evolving', 'landscape', 'beacon',
  'cornerstone', 'interplay', 'commendable', 'meticulous', 'showcasing', 'highlighting', 'underpins',
  'in essence', 'ultimately', 'overall,', 'thus,', 'hence,', 'consequently', 'nevertheless', 'notably',
  'a myriad of', 'myriad', 'vibrant', 'enduring', 'steadfast', 'inherent', 'inherently', 'embodies', 'embody',
  'reflects the', 'this reflection', 'this highlights', 'this underscores', 'this demonstrates',
  'not only', 'but also', 'whether it be', 'in a world where', 'journey of faith', 'deeply rooted'
];
const AI_PHRASE_RES = AI_PHRASES.map((p) => new RegExp(`(?:^|[^a-z])${escapeRegExp(p)}(?![a-z])`, 'gi'));
const FIRST_PERSON = /\b(?:i|i'm|i've|i'd|i'll|me|my|mine|myself|ako|ko|nako|akong|nakong|kanako|akoa)\b/gi;
const CITATION = /\(\s*[A-Z][a-z]+(?: et al\.)?,?\s*\d{4}\s*\)|\bet al\.|\bdoi:|https?:\/\/|\bjournal of\b/i;
const AI_BLOCK_SCORE = 4;
const AI_MIN_WORDS = 60;

const textWords = (t) => t.match(/[A-Za-z'’-]+/g) || [];

function writingFeatures(text) {
  const w = textWords(text);
  const n = Math.max(1, w.length);
  const phraseHits = AI_PHRASE_RES.reduce((sum, re) => sum + (text.match(re) || []).length, 0);
  const lengths = text.replace(/([.!?])\s+/g, '$1\u0000').split('\u0000').map((s) => textWords(s).length).filter((len) => len >= 3);
  const mean = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  const sd = Math.sqrt(lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lengths.length));
  return {
    words: w.length,
    phraseHits,
    phrasePer100: (phraseHits / n) * 100,
    firstPerson: (text.match(FIRST_PERSON) || []).length,
    longDashes: (text.match(/—|\s–\s/g) || []).length,
    sentences: lengths.length,
    sentenceSpread: lengths.length ? sd / mean : 1,
    avgWordLength: w.reduce((a, x) => a + x.length, 0) / n,
    citation: CITATION.test(text)
  };
}

/** The student's other written answers on record (reflections and season
 *  answers), for comparing a new answer against their usual writing.
 *  `skip` leaves out the answer being replaced. */
export function earlierWriting(studentData, skip) {
  const data = studentData || {};
  const all = [data.puzzle3Reflection, data.semifinalReflection, data.finalReflection, data.apostleReflection,
    ...Object.values(data.nodeSubmissions || {})];
  return all.filter((t) => typeof t === 'string' && t && t !== skip);
}

/** Why `text` reads as AI-written, as short reasons for the student, or
 *  null when it may be submitted. `personal`: the answer should be in the
 *  student's own voice (reflections, journals). `previous`: their earlier
 *  answers (earlierWriting). */
export function findAIWritingSigns(text, { personal = true, previous = [] } = {}) {
  const value = String(text ?? '');
  const f = writingFeatures(value);
  if (f.words < AI_MIN_WORDS) return null;

  let score = 0;
  const reasons = [];
  if (f.phraseHits >= 5 && f.phrasePer100 >= 3) {
    score += 4;
    reasons.push('it is full of phrases typical of AI writing, such as "furthermore", "in conclusion" or "plays a crucial role"');
  } else if (f.phraseHits >= 3 && f.phrasePer100 >= 1.5) {
    score += 3;
    reasons.push('it uses several phrases typical of AI writing, such as "furthermore", "in conclusion" or "plays a crucial role"');
  } else if (f.phraseHits >= 2 && f.phrasePer100 >= 0.8) {
    score += 1;
    reasons.push('it uses some phrases typical of AI writing');
  }
  if (personal && f.firstPerson === 0) {
    score += 1.5;
    reasons.push('it has no personal voice: say what you think and feel, with "I", "my" or "ako"');
  }
  if (f.longDashes >= 2) {
    score += 1;
    reasons.push('it uses long dashes (—) the way AI writing does');
  }
  if (f.sentences >= 6 && f.sentenceSpread < 0.25) {
    score += 1;
    reasons.push('its sentences all follow the same pattern and length');
  }
  if (f.avgWordLength >= 5.4) {
    score += 1;
    reasons.push('its wording is unusually formal');
  }
  if (f.citation) {
    score += 1;
    reasons.push('it cites sources or links instead of giving your own thoughts');
  }
  const earlier = previous.filter((p) => textWords(String(p)).length >= 40).map(writingFeatures);
  if (earlier.length >= 2) {
    const avg = (key) => earlier.reduce((a, x) => a + x[key], 0) / earlier.length;
    if (f.avgWordLength - avg('avgWordLength') >= 0.6 && f.phrasePer100 - avg('phrasePer100') >= 1) {
      score += 1.5;
      reasons.push('it is very different from the way you wrote your earlier answers');
    }
  }
  return score >= AI_BLOCK_SCORE ? reasons : null;
}

/** The message shown when findAIWritingSigns() refuses an answer. */
export function aiWritingMessage(reasons) {
  return `This answer reads like AI-generated writing, so it can't be submitted: ${reasons.join('; ')}. Please write it again yourself, in your own words, the way you would explain it to a classmate.`;
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'of', 'to', 'in', 'on', 'at', 'by', 'for', 'with', 'as', 'from',
  'and', 'or', 'but', 'if', 'that', 'this', 'these', 'those', 'it',
  'its', 'your', 'you', 'we', 'our', 'they', 'their', 'he', 'she',
  'his', 'her', 'what', 'why', 'how', 'when', 'where', 'who', 'which',
  'discuss', 'explain', 'describe', 'reflect', 'identify', 'according',
  'module', 'about', 'into', 'than', 'then', 'each', 'both', 'also'
]);

function extractKeywords(text) {
  return [...new Set(
    (text.toLowerCase().match(/[a-z']+/g) || []).filter(
      (word) => word.length >= 4 && !STOPWORDS.has(word)
    )
  )];
}

// Loose relevance check: does the answer contain at least a couple of
// the meaningful (non-stopword) words from the question itself? This
// only catches answers with essentially zero connection to what was
// asked (boilerplate, copy-paste from an unrelated source, "I don't
// know just give me credit") — a paraphrased answer that avoids the
// prompt's exact wording will still pass, which is the right failure
// mode for a check this cheap: false negatives over false positives.
export function isOffTopic(answerText, ...promptSources) {
  const keywords = [...new Set(promptSources.flatMap(extractKeywords))];
  if (keywords.length === 0) return false;

  const answerLower = answerText.toLowerCase();
  const hits = keywords.filter((k) => answerLower.includes(k));
  return hits.length < Math.min(2, keywords.length);
}
