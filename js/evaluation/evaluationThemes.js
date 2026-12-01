// ============================================
// EVALUATION RESULTS — common themes in the written comments.
//
// Plain keyword matching, in the browser: no comment ever leaves the page
// for an outside service. It counts how many COMMENTS mention a theme
// (once each, however often the word appears), and one comment can be in
// several. It can't tell praise from complaint ("the game was not slow"
// still counts under speed), so the page always shows the comments
// themselves next to the count.
//
// Words are English, Bisaya and Tagalog. A trailing * also matches longer
// forms: "load*" finds "loading". Adjust the lists freely.
// ============================================

export const THEMES = [
  { id: 'speed', label: 'Speed and loading', words: ['slow*', 'lag*', 'load*', 'delay*', 'fast*', 'speed*', 'hinay', 'kahinay', 'paspas', 'mabagal', 'bagal', 'mabilis', 'bilis', 'dugay'] },
  { id: 'errors', label: 'Errors and things not working', words: ['bug', 'bugs', 'buggy', 'error*', 'glitch*', 'crash*', 'freez*', 'froze*', 'stuck', 'broken', 'not working', 'does not work', 'doesnt work', 'guba', 'naguba', 'sira', 'nasira', 'dili mugana', 'dili mogana', 'hindi gumagana', 'nag hang', 'hang', 'hangs'] },
  { id: 'saving', label: 'Saving progress', words: ['save', 'saved', 'saves', 'saving', 'lost', 'disappear*', 'nawala', 'nawagtang', 'nabura'] },
  { id: 'signin', label: 'Signing in', words: ['log in', 'login', 'logged in', 'sign in', 'signin', 'signing in', 'password'] },
  { id: 'device', label: 'Phones, screens and devices', words: ['phone*', 'cellphone*', 'smartphone*', 'mobile', 'screen*', 'laptop*', 'tablet*', 'ipad', 'iphone*', 'android', 'browser*', 'cp', 'selpon'] },
  { id: 'navigation', label: 'Finding the way around', words: ['navigat*', 'menu*', 'dashboard*', 'find', 'confus*', 'libog', 'nalibog', 'makalibog', 'nalilito', 'nakakalito'] },
  { id: 'instructions', label: 'Instructions and guidance', words: ['instruct*', 'guide*', 'guidance', 'tutorial*', 'tour', 'explain*', 'explanation*', 'direction*', 'unclear'] },
  { id: 'difficulty', label: 'Difficulty', words: ['difficult*', 'hard', 'harder', 'hardest', 'easy', 'easier', 'challeng*', 'lisod', 'sayon', 'mahirap', 'hirap', 'madali'] },
  { id: 'games', label: 'Games and puzzles', words: ['game*', 'gaming', 'play', 'played', 'playing', 'puzzle*', 'boss', 'goliath', 'red sea', 'sinai', 'sanctuarium', 'vigil', 'scriptorium', 'side quest*', 'sidequest*', 'crossword', 'fishing', 'dula*', 'laro*'] },
  { id: 'rewards', label: 'Tickets, ranks and artifacts', words: ['ticket*', 'reward*', 'shard*', 'artifact*', 'craft*', 'rank*', 'stars', 'badge*', 'achievement*', 'legendary', 'token*', 'certificate*', 'trader'] },
  { id: 'waiting', label: 'Waiting times and deadlines', words: ['wait*', 'countdown', 'cooldown*', 'deadline*', 'forging', 'hulat', 'paghulat', 'maghintay', 'hintay'] },
  { id: 'quizzes', label: 'Quizzes and exams', words: ['quiz*', 'exam*', 'question*', 'answers', 'pangutana', 'tanong'] },
  { id: 'lessons', label: 'Lessons and learning', words: ['lesson*', 'learn*', 'bible', 'biblical', 'scripture*', 'topic*', 'catech*', 'reed', 'nakat on*', 'natutunan', 'natuto', 'leksyon'] },
  { id: 'faith', label: 'Faith, prayer and God', words: ['faith*', 'god', 'gods', 'jesus', 'christ', 'lord', 'pray*', 'church', 'spiritual*', 'believ*', 'ginoo', 'dios', 'diyos', 'panginoon', 'ampo', 'pag ampo', 'dasal', 'pagdarasal', 'pagtuo', 'pananampalataya'] },
  { id: 'growth', label: 'Values and personal growth', words: ['moral*', 'ethic*', 'values', 'compassion*', 'kind', 'kinder', 'kindness', 'respect*', 'disciplin*', 'patien*', 'grow', 'growth', 'grew', 'mature*', 'better person', 'character', 'dignity', 'human', 'humanity', 'humane', 'forgiv*', 'mabuting tao', 'pagbabago'] },
  { id: 'writing', label: 'Journals, reflections and writing tasks', words: ['journal*', 'reflection*', 'reflect', 'essay*', 'recitation*', 'task*', 'write', 'writing', 'typing', 'word count'] },
  { id: 'filter', label: 'Word filter, AI check and pasting', words: ['banned', 'ban', 'filter*', 'ai', 'detect*', 'paste*', 'pasting', 'copy', 'blocked', 'bad word*'] },
  { id: 'visuals', label: 'Look and animation', words: ['design*', 'graphic*', 'visual*', 'color*', 'colour*', 'theme*', 'background*', 'animat*', 'font*', 'layout*', 'fantasy'] },
  { id: 'sound', label: 'Music and sound', words: ['music*', 'sound*', 'audio', 'volume'] },
  { id: 'social', label: 'Classmates and community', words: ['chat*', 'classmate*', 'leaderboard*', 'gift*', 'friend*', 'community'] },
  { id: 'fun', label: 'Fun and interest', words: ['fun', 'enjoy*', 'boring', 'bored', 'interesting', 'exciting', 'engaging', 'motivat*', 'lingaw', 'makalingaw', 'nakakalibang', 'masaya', 'laay', 'nakakatamad'] }
];

const STOPWORDS = new Set(('a about after all also am an and any are as at be because been before being but by can could did do does for from get got had has have he her him his how i if in into is it its just like make many me more most much my need no not of on one only or other our out part portal please really she should so some than that the their them then there these they thing things this those through time to too up us use used using very was we were what when where which while who why will with would you your '
  + 'ang ng mga sa na at ay ko mo niya namin natin nila ito yan yun iyon ako ikaw siya kami tayo sila po opo lang din rin naman kasi para pero kung may wala hindi oo si ni kay pa ba ka '
  + 'og ug kay nga ni kini kana adto ra lang man gyud jud unta dili wala naa aduna ako ikaw siya kami kita sila nako nimo niya namo nato nila akong imong iyang among atong ilang ang mao pud sad usab kaayo mas para pero kung kon unsa asa').split(' '));

const EMPTY = /^(n a|na|none|no|nope|nothing|nothing else|no comment|no comments|not any|wala|wala na|wala ra|walay|waley|waay|so far none|none so far)?$/;

/** Lower case, letters and digits only, one space between words. */
export function normalize(text) {
  return String(text).replace(/^\[Sample\]/, '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** "None", "N/A", "wala" and the like: answered, but nothing to group. */
export const isEmptyComment = (text) => /\p{L}|\p{N}/u.test(text) && EMPTY.test(normalize(text));

const matchers = THEMES.map((t) => ({ ...t, test: new RegExp(`(?:^| )(?:${t.words.map((w) => (w.endsWith('*') ? `${w.slice(0, -1)}[a-z0-9]*` : w)).join('|')})(?= |$)`) }));

/** comments: [{ question, text }] */
export function findThemes(comments) {
  const real = comments.filter((c) => !isEmptyComment(c.text)).map((c) => ({ ...c, norm: normalize(c.text) }));
  const themes = matchers.map(({ id, label, test }) => ({ id, label, comments: real.filter((c) => test.test(c.norm)).map(({ question, text }) => ({ question, text })) }))
    .filter((t) => t.comments.length)
    .sort((a, b) => b.comments.length - a.comments.length || a.label.localeCompare(b.label));
  const other = real.filter((c) => !matchers.some((m) => m.test.test(c.norm))).map(({ question, text }) => ({ question, text }));
  const seen = new Map();
  for (const c of real) for (const w of new Set(c.norm.split(' '))) if (w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w)) seen.set(w, (seen.get(w) || 0) + 1);
  const words = [...seen].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 20).map(([word, count]) => ({ word, count }));
  return { total: comments.length, empty: comments.length - real.length, grouped: real.length, themes, other, words };
}
