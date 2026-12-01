// ============================================
// EVALUATION RESULTS — the research-style report.
//
// buildReport() turns the responses on screen into headings, paragraphs,
// tables and lists. Every sentence that states a finding is chosen from
// the numbers by the fixed rules below; nothing is written in advance and
// no outside service is used. It is a draft for the researcher to check.
//
// Blocks: { h: 1|2, text } | { p } | { list: [] } | { table: { caption, head, rows } }
// ============================================

import { SECTIONS, FORM_TITLE } from './evaluationQuestions.js';
import { summarize, describe, fixed, dayToDate } from './evaluationStats.js';
import { findThemes } from './evaluationThemes.js';

export const MIN_REPORT = 5; // fewer people than this: no report
const MIN_ANALYSIS = 10; // reliability, correlations
const PRELIMINARY = 30;
const MIN_GROUP = 5;

export const FORMATION = ['personal', 'faith', 'god', 'human', 'moral', 'holistic'];

// The usual reading of a five-point scale in five equal bands of 0.80.
const BANDS = [[4.21, 'Strongly Agree', 'Very High'], [3.41, 'Agree', 'High'], [2.61, 'Neither Agree nor Disagree', 'Moderate'], [1.81, 'Disagree', 'Low'], [1, 'Strongly Disagree', 'Very Low']];
/** Read from the average as printed (two decimals), so text and table agree. */
export function band(mean) {
  if (mean === null) return { agree: '—', level: '—' };
  const m = Number(mean.toFixed(2));
  const [, agree, level] = BANDS.find(([from]) => m >= from);
  return { agree, level };
}

const ACTIONS = {
  usability: 'Simplify the dashboard and the instructions, and make the next step easier to see.',
  game: 'Review the difficulty, rewards and waiting times of the games together with students.',
  learning: 'Strengthen the link between tasks and lessons, with clearer explanations and feedback after quizzes.',
  personal: 'Add guided self-reflection, such as short goal-setting and progress check-ins.',
  faith: 'Add activities that connect each lesson to the practice of the faith, with time for questions in class.',
  god: 'Add optional moments of prayer and silence, and coordinate with the Catechetical Studies Office for accompaniment.',
  human: 'Add activities on human dignity and compassion that lead to concrete acts toward others.',
  moral: 'Add moral case studies and discussion of real choices students face.',
  holistic: 'Balance mind, heart, relationships and service across the seasons, with service activities outside the portal.',
  technical: 'Test the portal on the devices students use most, and fix loading, display and control problems first.',
  satisfaction: 'Follow up with short interviews or a focus group to learn what would make the experience more worthwhile.'
};

// ---------- statistics

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const variance = (a) => { const m = avg(a); return a.reduce((t, x) => t + (x - m) ** 2, 0) / (a.length - 1); };

/** Cronbach's alpha, from people who rated every statement (no N/A). */
export function cronbachAlpha(rows, ids) {
  const full = rows.map((r) => ids.map((id) => r.ratings[id])).filter((v) => v.every((x) => x !== null));
  if (full.length < MIN_ANALYSIS) return { alpha: null, n: full.length };
  const total = variance(full.map((v) => v.reduce((a, b) => a + b, 0)));
  if (total === 0) return { alpha: null, n: full.length };
  const items = ids.reduce((t, _, i) => t + variance(full.map((v) => v[i])), 0);
  return { alpha: (ids.length / (ids.length - 1)) * (1 - items / total), n: full.length };
}
const alphaWord = (a) => (a === null ? 'not computed' : a >= 0.9 ? 'excellent' : a >= 0.8 ? 'good' : a >= 0.7 ? 'acceptable' : a >= 0.6 ? 'questionable' : a >= 0.5 ? 'poor' : 'unacceptable');

/** One person's own average over some statements, if they rated at least half of them. */
export function personScore(row, ids) {
  const v = ids.map((id) => row.ratings[id]).filter((x) => x !== null);
  return v.length * 2 >= ids.length ? avg(v) : null;
}

/** Pearson r with a 95% confidence interval (Fisher z). */
export function correlation(pairs) {
  const n = pairs.length;
  if (n < MIN_ANALYSIS) return { n, r: null };
  const x = pairs.map((p) => p[0]); const y = pairs.map((p) => p[1]);
  const mx = avg(x); const my = avg(y);
  const sxx = x.reduce((t, v) => t + (v - mx) ** 2, 0); const syy = y.reduce((t, v) => t + (v - my) ** 2, 0);
  if (sxx < 1e-12 || syy < 1e-12) return { n, r: null };
  const r = Math.max(-1, Math.min(1, pairs.reduce((t, [a, b]) => t + (a - mx) * (b - my), 0) / Math.sqrt(sxx * syy)));
  if (Math.abs(r) > 0.999999) return { n, r, low: r, high: r };
  const z = Math.atanh(r); const half = 1.959964 / Math.sqrt(n - 3);
  return { n, r, low: Math.tanh(z - half), high: Math.tanh(z + half) };
}
const strength = (r) => { const a = Math.abs(r); return a >= 0.7 ? 'strong' : a >= 0.4 ? 'moderate' : a >= 0.2 ? 'weak' : 'very weak'; };

// ---------- wording

const people = (n) => `${n} ${n === 1 ? 'respondent' : 'respondents'}`;
const join = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const quote = (q) => `“${q.text.replace(/\.$/, '')}” (M = ${fixed(q.mean)})`;
const named = (s) => `${s.title} (M = ${fixed(s.mean)})`;

export function buildReport(rows, { sample = false, filterText = '' } = {}) {
  const out = [];
  const h1 = (text) => out.push({ h: 1, text });
  const h2 = (text) => out.push({ h: 2, text });
  const p = (text) => out.push({ p: text });
  const list = (items) => items.length && out.push({ list: items });
  const table = (caption, head, body) => out.push({ table: { caption, head, rows: body } });
  let tableNo = 0;
  const cap = (text) => `Table ${++tableNo}. ${text}`;

  const n = rows.length;
  const sum = summarize(rows);
  const rated = sum.sections.filter((s) => s.n > 0);
  const byMean = [...rated].sort((a, b) => b.mean - a.mean);
  const ids = (s) => s.items.map((q) => q.id);
  const formationSections = sum.sections.filter((s) => FORMATION.includes(s.id));
  const formationIds = formationSections.flatMap(ids);
  const pooled = (list_, sectionIds) => describe(list_.flatMap((r) => sectionIds.map((id) => r.ratings[id])));
  const formation = pooled(rows, formationIds);
  const items = sum.sections.flatMap((s) => s.items.map((q) => ({ ...q, section: s })));
  // A statement few people could rate is not ranked as a strength or a concern.
  const rankable = items.filter((q) => q.n >= Math.max(MIN_GROUP, Math.ceil(n * 0.2)));
  const top = [...rankable].sort((a, b) => b.mean - a.mean).slice(0, 5);
  const bottom = [...rankable].filter((q) => !top.includes(q)).sort((a, b) => a.mean - b.mean).slice(0, 5);
  const days = rows.map((r) => r.day).sort((a, b) => a - b);
  const period = days.length ? (days[0] === days[n - 1] ? dayToDate(days[0]) : `${dayToDate(days[0])} to ${dayToDate(days[n - 1])}`) : '—';
  const themes = findThemes(sum.comments.flatMap((q) => q.rows.map((text) => ({ question: q.text, text }))));
  const early = n < PRELIMINARY;

  h1('Evaluation of the HCDC Illumination Portal (ReEd101): Research Report');
  p('Holy Cross of Davao College · Catechetical Studies Office');
  if (sample) p('SAMPLE REPORT. Every number below comes from invented data and says nothing about real respondents.');
  if (early) p(`PRELIMINARY. This report is based on only ${people(n)}; treat every finding as tentative.`);
  if (filterText) p(`This report covers a filtered group only (${filterText}).`);

  h1('Summary');
  p(`${people(n)} evaluated the portal (${period}). The overall average was ${fixed(sum.overall.mean)} out of 5 (SD = ${fixed(sum.overall.sd)}), read as “${band(sum.overall.mean).agree}” (${band(sum.overall.mean).level}).${byMean.length > 1 ? ` The highest-rated dimension was ${named(byMean[0])} and the lowest was ${named(byMean[byMean.length - 1])}.` : ''}${formation.n ? ` The six formation dimensions together averaged ${fixed(formation.mean)} (${band(formation.mean).level}).` : ''}`);

  h1('1. Purpose and Questions');
  p('The Illumination Portal is a game-based learning and formation portal for Religious Education. Its primary aim is formation, not entertainment. This evaluation sought to answer:');
  list(['How do respondents rate the portal’s usability, game design, learning support, technical performance and overall satisfaction?', 'To what extent do respondents report that the portal has helped their personal, faith, spiritual, human, moral and holistic formation?', 'Is respondents’ experience of the portal related to their reported formation?', 'What do respondents suggest for improving the portal?']);

  h1('2. Method');
  p('Design. Descriptive survey with a correlational part, plus open-ended comments.');
  p(`Instrument. The ${FORM_TITLE}: ${items.length} statements in ${SECTIONS.length} dimensions, rated from 1 (Strongly Disagree) to 5 (Strongly Agree), and open-ended questions. “Not Applicable / Unable to Evaluate” was offered where a respondent might not have used a feature or might prefer not to answer.`);
  p(`Respondents and collection. Holders of an HCDC account who chose to answer online after giving informed consent, one response per account (${period}).`);
  p('Treatment of data. Average and sample standard deviation of valid ratings; Not Applicable answers are excluded from every calculation. Dimension averages pool all valid ratings. Cronbach’s alpha uses respondents who rated every statement in the dimension. Pearson’s r, with a 95% confidence interval, uses each respondent’s own average per dimension (at least half of its statements rated). Comments were grouped by keyword.');
  table(cap('Interpretation of averages'), ['Average', 'Verbal interpretation', 'Level'], BANDS.map(([from, agree, level], i) => [`${from.toFixed(2)} – ${i === 0 ? '5.00' : (BANDS[i - 1][0] - 0.01).toFixed(2)}`, agree, level]));

  h1('3. Results and Interpretation');
  h2('3.1 Respondents');
  for (const pr of sum.profile) table(cap(pr.label), ['Answer', 'Count', 'Percent'], pr.rows.map((r) => [r.label, r.count, `${((r.count / n) * 100).toFixed(1)}%`]));

  h2('3.2 Dimensions');
  table(cap('Averages by dimension, highest first'), ['Dimension', 'Average', 'SD', 'Valid ratings', 'N/A', 'Interpretation', 'Level'], [...byMean, ...sum.sections.filter((s) => !s.n)].map((s) => [s.title, fixed(s.mean), fixed(s.sd), s.n, s.na, band(s.mean).agree, band(s.mean).level]).concat([['Overall', fixed(sum.overall.mean), fixed(sum.overall.sd), sum.overall.n, sum.overall.na, band(sum.overall.mean).agree, band(sum.overall.mean).level]]));
  for (const [level, meaning] of [['Very High', 'a clear strength of the portal'], ['High', 'a strength, with room to grow'], ['Moderate', 'a mixed experience that needs attention'], ['Low', 'a concern'], ['Very Low', 'a serious concern']]) {
    const hit = byMean.filter((s) => band(s.mean).level === level);
    if (hit.length) p(`${level}: ${join(hit.map(named))}. On average, respondents’ ratings point to ${meaning}.`);
  }

  h2('3.3 Statements');
  sum.sections.forEach((s) => {
    table(cap(s.title), ['Statement', 'Average', 'SD', 'n', 'N/A', 'Agree or Strongly Agree', 'Interpretation'], s.items.map((q) => [q.text, fixed(q.mean), fixed(q.sd), q.n, q.na, q.n ? `${(((q.counts[4] + q.counts[5]) / q.n) * 100).toFixed(1)}%` : '—', band(q.mean).agree]));
    const some = s.items.filter((q) => q.n > 0).sort((a, b) => b.mean - a.mean);
    if (some.length > 1) {
      const hi = some[0]; const lo = some[some.length - 1];
      p(hi.mean - lo.mean < 0.005 ? `All statements in ${s.title} averaged about the same (M = ${fixed(hi.mean)}).` : `In ${s.title}, the highest-rated statement was ${quote(hi)} and the lowest was ${quote(lo)}. The dimension as a whole is ${band(s.mean).level} (M = ${fixed(s.mean)}).`);
    }
    if (s.na > s.n) p(`More than half of the answers in this dimension were Not Applicable, so its average describes only part of the respondents.`);
  });

  h2('3.4 Strengths and concerns');
  if (top.length) { p('Highest-rated statements:'); list(top.map((q) => `${quote(q)}, ${q.section.title}`)); }
  if (bottom.length) { p('Lowest-rated statements:'); list(bottom.map((q) => `${quote(q)}, ${q.section.title}`)); }

  h1('4. Further Analysis');
  h2('4.1 Reliability of the dimensions');
  if (n < MIN_ANALYSIS) p(`Not computed: it needs at least ${MIN_ANALYSIS} respondents.`);
  else {
    table(cap('Internal consistency (Cronbach’s alpha)'), ['Dimension', 'Statements', 'Complete answers', 'Alpha', 'Reading'], sum.sections.map((s) => { const a = cronbachAlpha(rows, ids(s)); return [s.title, s.items.length, a.n, fixed(a.alpha), alphaWord(a.alpha)]; }));
    p('An alpha of 0.70 or higher is usually taken as acceptable. It is affected by the number of statements and of complete answers, so a dimension with few of either should be read with care.');
  }
  h2('4.2 Experience of the portal and reported formation');
  const links = sum.sections.filter((s) => !FORMATION.includes(s.id)).map((s) => ({ s, ...correlation(rows.map((r) => [personScore(r, ids(s)), personScore(r, formationIds)]).filter(([a, b]) => a !== null && b !== null)) }));
  if (links.every((l) => l.r === null)) p(`Not computed: it needs at least ${MIN_ANALYSIS} respondents with enough ratings and some difference between them.`);
  else {
    table(cap('Correlation with reported formation (six formation dimensions together)'), ['Dimension', 'Respondents', 'r', '95% confidence interval', 'Reading'], links.map((l) => [l.s.title, l.n, fixed(l.r), l.r === null ? '—' : `${fixed(l.low)} to ${fixed(l.high)}`, l.r === null ? 'not computed' : l.low <= 0 && l.high >= 0 ? 'no clear relationship' : `${strength(l.r)} ${l.r > 0 ? 'positive' : 'negative'}`]));
    const clear = links.filter((l) => l.r !== null && (l.low > 0 || l.high < 0)).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
    p(clear.length ? `Reported formation had a clear relationship with ${join(clear.map((l) => `${l.s.title} (${l.r > 0 ? 'positive' : 'negative'}, r = ${fixed(l.r)})`))}. These are relationships only: they do not show that one causes the other.` : 'No dimension showed a clear relationship with reported formation: every confidence interval includes zero.');
  }
  h2('4.3 Groups');
  let groups = 0;
  for (const pr of sum.profile) {
    const g = pr.rows.map((r) => ({ ...r, rows: rows.filter((x) => (x.background[pr.id] || 'not_stated') === r.value) })).filter((r) => r.rows.length >= MIN_GROUP);
    if (g.length < 2) continue;
    groups += 1;
    table(cap(`Averages by group: ${pr.label}`), ['Group', 'Respondents', 'Overall average', 'Formation average'], g.map((r) => [r.label, r.rows.length, fixed(pooled(r.rows, items.map((q) => q.id)).mean), fixed(pooled(r.rows, formationIds).mean)]));
  }
  p(groups ? `Groups with fewer than ${MIN_GROUP} respondents are not shown, to protect privacy. Differences between groups are described only and were not tested for significance.` : `No comparison is shown: it needs two or more groups of at least ${MIN_GROUP} respondents.`);

  h2('4.4 Comments');
  const common = themes.themes.filter((t) => t.comments.length >= 2);
  if (common.length) {
    table(cap('Common themes'), ['Theme', 'Comments that mention it', 'Percent of comments with content'], common.map((t) => [t.label, t.comments.length, `${((t.comments.length / themes.grouped) * 100).toFixed(1)}%`]));
    p(`${themes.grouped} comments had content; the most often mentioned theme was ${common[0].label}. Themes were found by keyword and count mentions, not approval. The researcher should read the comments and add quotations where suitable.`);
  } else p('There were too few comments to group into themes.');

  h1('5. Discussion');
  if (formation.n) {
    const order = [...formationSections].filter((s) => s.n).sort((a, b) => b.mean - a.mean);
    p(`As a tool for formation, the portal was rated ${band(formation.mean).level} (M = ${fixed(formation.mean)}, SD = ${fixed(formation.sd)}).${order.length > 1 ? ` Among the formation dimensions, ${named(order[0])} was highest and ${named(order[order.length - 1])} was lowest.` : ''}`);
    const game = sum.sections.find((s) => s.id === 'game');
    if (game.n) {
      const diff = Number(formation.mean.toFixed(2)) - Number(game.mean.toFixed(2));
      p(Math.abs(diff) < 0.1 ? `Formation and Game Design and Engagement were rated about equally (difference of ${fixed(Math.abs(diff))}), so respondents did not see the portal as clearly more one than the other.` : diff > 0 ? `Formation was rated higher than Game Design and Engagement by ${fixed(diff)}, which is in line with the portal’s primary aim of formation.` : `Formation was rated lower than Game Design and Engagement by ${fixed(-diff)}. Respondents’ ratings therefore favour the game side, and the portal’s formative aim needs strengthening.`);
    }
    if (formation.na > 0) p(`${((formation.na / (formation.n + formation.na)) * 100).toFixed(1)}% of the formation answers were Not Applicable; those respondents’ formation is not described here.`);
  }
  const concerns = byMean.filter((s) => Number(s.mean.toFixed(2)) < 3.41).reverse();

  h1('6. Conclusion and Resolution');
  p(`Based on the answers of ${people(n)}, the portal is rated ${band(sum.overall.mean).level} overall (M = ${fixed(sum.overall.mean)})${formation.n ? ` and ${band(formation.mean).level} as a tool for formation (M = ${fixed(formation.mean)})` : ''}. ${concerns.length ? `${concerns.length === 1 ? 'One dimension' : `${concerns.length} dimensions`} fell below the “Agree” band: ${join(concerns.map(named))}.` : 'Every dimension reached at least the “Agree” band.'}`);
  p('Proposed resolutions, for the researcher and the Catechetical Studies Office to adopt or revise:');
  const focus = concerns.length ? concerns : byMean.slice(-2).reverse();
  list([...focus.slice(0, 5).map((s) => `To ${concerns.length ? 'address' : 'keep improving'} ${s.title}, starting with the lowest-rated statement: ${quote(s.items.filter((q) => q.n).sort((a, b) => a.mean - b.mean)[0])}.`), byMean.length ? `To preserve what respondents value most: ${named(byMean[0])}.` : null, 'To keep formation as the portal’s primary purpose when adding or changing features.', 'To evaluate again after the changes, with the same form, and compare.'].filter(Boolean));

  h1('7. Recommendations');
  // Formation is the portal's aim, so its weakest dimension always gets a
  // recommendation; so do weak statements inside dimensions that did well.
  const weakest = formationSections.filter((s) => s.n && !focus.includes(s)).sort((a, b) => a.mean - b.mean)[0];
  const weakItems = rankable.filter((q) => Number(q.mean.toFixed(2)) < 3.41 && !focus.includes(q.section)).sort((a, b) => a.mean - b.mean).slice(0, 5);
  list([...focus.map((s) => `${s.title}: ${ACTIONS[s.id]}`),
    ...(weakest ? [`Formation, starting with ${named(weakest)}, the lowest of its dimensions${focus.some((s) => FORMATION.includes(s.id)) ? ' not already named' : ''}: ${ACTIONS[weakest.id]}`] : []),
    ...weakItems.map((q) => `Look into ${quote(q)} in ${q.section.title}, which fell below “Agree” although its dimension did not.`),
    ...(common.length ? [`Comments: review what respondents said about ${join(common.slice(0, 3).map((t) => t.label.toLowerCase()))}.`] : []), 'Further research: use a larger and more varied group, interviews, and a measure before and after use of the portal.']);

  h1('8. Limitations');
  list(['The answers are self-reports. They show what respondents say, not measured growth, and cannot show that the portal caused any change.', 'Respondents chose to answer and may differ from those who did not. Students were evaluating their own teachers’ portal, which may have made some answers more favourable.', 'Students received a small in-portal reward for submitting, whatever they answered, which may have affected who took part and how carefully they answered.', 'All statements are worded positively, so some respondents may have tended to agree.', ...(early ? [`With ${people(n)}, averages and relationships can change greatly with a few more answers.`] : []), 'Several relationships were examined at once, so some may appear clear by chance.', 'Interpretations here follow fixed rules and were generated automatically; the researcher is responsible for checking them.']);
  return out;
}
