// ============================================
// EVALUATION RESULTS (evaluation-results.html) — teachers only.
//
// Who may see this is decided twice, and the second is the real one:
//   1. here: the Firebase sign-in itself (never localStorage, which anyone
//      can edit) must be a verified account on ADMIN_EMAILS, or nothing
//      is even requested;
//   2. firestore.rules: evaluationResponses can be read by verified admins
//      only. A student who gets past 1 with developer tools still receives
//      nothing, because the database refuses.
//
// Responses are held in memory only, and dropped the moment the account
// signs out or changes. They are read once per visit (and on Refresh), so
// the page costs one read per response.
//
// Everything is built with textContent/DOM nodes, never innerHTML:
// comments are other people's words.
// ============================================

import { ADMIN_EMAILS } from '../core/admins.js';
import { FORM_VERSION, SCALE, BACKGROUND, FEEDBACK, NA_LABEL } from './evaluationQuestions.js';
import { NOT_STATED, sortOut, applyFilters, summarize, percentages, dayToDate, dateToDay, todayDay, fixed } from './evaluationStats.js';
import { findThemes } from './evaluationThemes.js';
import { buildReport, MIN_REPORT } from './evaluationReport.js';
import { rawCsv, summaryCsv, exportName, download } from './evaluationExport.js';

const root = document.getElementById('erRoot');
const tip = document.getElementById('erTip');
const firebase = () => import('../core/firebase.js');
const SMALL_GROUP = 5;

const blankFilters = () => ({ period: 'all', from: null, to: null, device: '', category: '', gameExperience: '' });
let data = null; // { valid, invalid, counted, sample, at }
let realData = null; // kept while the sample is on screen
let filters = blankFilters();
let watching = false;
let shownUid = null;

// ---------- helpers

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') Object.assign(node.style, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const button = (text, onclick, cls = 'er-btn', props = {}) => el('button', { type: 'button', class: cls, text, onclick, ...props });

function message({ title, lines, actions = [] }) {
  hideTip();
  root.replaceChildren(el('section', { class: 'er-card er-message' }, el('h2', { text: title, tabindex: '-1', id: 'erHeading' }), lines.map((text) => el('p', { text })), el('div', { class: 'er-note', id: 'erNote', role: 'alert' }), el('div', { class: 'er-actions' }, actions)));
  document.getElementById('erHeading').focus({ preventScroll: true });
}
const homeLink = () => el('a', { class: 'er-btn', href: 'dashboard.html', text: 'Go to the Dashboard' });

// ---------- access

function forget() {
  data = null;
  realData = null;
  shownUid = null;
  filters = blankFilters();
  root.replaceChildren();
}

const isAdminUser = (user) => !!user && user.emailVerified === true && ADMIN_EMAILS.includes(user.email);

function showSignIn() {
  message({
    title: 'Teacher sign-in',
    lines: ['The evaluation results can be seen by authorized teachers only. Please sign in with your HCDC account.'],
    actions: [button('Sign in with Google', async () => {
      try {
        const fb = await firebase();
        await fb.signInWithPopup(fb.auth, fb.provider);
        start();
      } catch (err) {
        console.error('Sign-in failed:', err);
        document.getElementById('erNote').textContent = err.code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.' : 'Sign-in was not completed. Please try again.';
      }
    }, 'er-btn er-main'), homeLink()]
  });
}

function showDenied() {
  forget();
  message({ title: 'Access denied', lines: ['This page is for authorized teachers only. Your account does not have access to the evaluation results.'], actions: [homeLink()] });
}

async function start() {
  forget();
  root.replaceChildren(el('p', { class: 'er-loading', role: 'status', text: 'Checking your access…' }));
  let fb;
  try {
    fb = await firebase();
    await fb.auth.authStateReady();
  } catch (err) {
    console.error('Could not reach Firebase:', err);
    message({ title: 'The results could not be opened', lines: ['The portal could not be reached. Check your connection, then try again.'], actions: [button('Try Again', start, 'er-btn er-main')] });
    return;
  }
  if (!watching) {
    watching = true;
    // Signed out or switched accounts, in this tab or another: wipe and recheck.
    fb.auth.onAuthStateChanged((user) => { if (shownUid && (!user || user.uid !== shownUid)) start(); });
  }
  const user = fb.auth.currentUser;
  if (!user) return showSignIn();
  if (!isAdminUser(user)) return showDenied();
  await load(fb, user);
}

async function load(fb, user) {
  root.replaceChildren(el('p', { class: 'er-loading', role: 'status', text: 'Loading responses…' }));
  try {
    const [docs, meta] = await Promise.all([
      fb.getDocs(fb.collection(fb.db, 'evaluationResponses')),
      fb.getDoc(fb.doc(fb.db, 'evaluationMeta', `v${FORM_VERSION}`))
    ]);
    const now = fb.auth.currentUser;
    if (!now || now.uid !== user.uid) return start();
    data = { ...sortOut(docs.docs.map((d) => ({ ...d.data(), id: d.id }))), counted: meta.exists() ? meta.data().count : 0, sample: false, at: new Date() };
    shownUid = user.uid;
    render();
  } catch (err) {
    console.error('Could not load responses:', err);
    const denied = err && err.code === 'permission-denied';
    const lines = denied ? ['The database refused to give the responses to this account. If you are an authorized teacher, the evaluation’s security rules may not be deployed yet.']
      : err && err.code === 'resource-exhausted' ? ['The database has reached its limit for today. Please try again later.']
        : ['The responses could not be loaded. Check your connection, then try again.'];
    message({ title: 'The results could not be loaded', lines, actions: [button('Try Again', start, 'er-btn er-main'), sampleButton(), homeLink()] });
    shownUid = user.uid;
  }
}

// ---------- sample data

function sampleButton() {
  return button('Try with sample data', async () => {
    const { sampleResponses } = await import('./evaluationSample.js');
    realData = data && !data.sample ? data : realData;
    data = { ...sortOut(sampleResponses()), sample: true, at: new Date() };
    data.counted = data.valid.length;
    filters = blankFilters();
    render();
  });
}

function leaveSample() {
  filters = blankFilters();
  if (realData) { data = realData; realData = null; render(); } else start();
}

// ---------- filters

function filterWords() {
  const out = [];
  if (filters.from !== null) out.push(`from ${dayToDate(filters.from)}`);
  if (filters.to !== null) out.push(`to ${dayToDate(filters.to)}`);
  for (const b of BACKGROUND) {
    if (filters[b.id]) out.push(`${FILTER_LABEL[b.id]}: ${filters[b.id] === NOT_STATED ? 'Not stated' : b.options.find(([v]) => v === filters[b.id])[1]}`);
  }
  return out.join('; ');
}
const FILTER_LABEL = { device: 'Device', category: 'Respondent', gameExperience: 'Game experience' };

function setPeriod(period) {
  const today = todayDay();
  filters.period = period;
  if (period !== 'custom') {
    filters.from = { today, week: today - 6, month: today - 29 }[period] ?? null;
    filters.to = filters.from === null ? null : today;
  }
}

function select(id, label, options, value, onchange) {
  const s = el('select', { id, onchange: (e) => { onchange(e.target.value); render(id); } }, options.map(([v, t]) => el('option', { value: v, text: t })));
  s.value = value;
  return el('div', { class: 'er-filter' }, el('label', { for: id, text: label }), s);
}

function dateBox(id, label, key) {
  return el('div', { class: 'er-filter' }, el('label', { for: id, text: label }), el('input', { type: 'date', id, value: filters[key] === null ? '' : dayToDate(filters[key]), onchange: (e) => { const d = e.target.value ? dateToDay(e.target.value) : null; filters[key] = Number.isFinite(d) ? d : null; render(id); } }));
}

function filterBar(shown) {
  const active = filterWords();
  const backwards = filters.from !== null && filters.to !== null && filters.from > filters.to;
  return el('section', { class: 'er-card er-filters', 'aria-label': 'Filters' },
    el('div', { class: 'er-filter-row' },
      select('fPeriod', 'Date', [['all', 'All dates'], ['today', 'Today'], ['week', 'Last 7 days'], ['month', 'Last 30 days'], ['custom', 'Custom…']], filters.period, setPeriod),
      filters.period === 'custom' && dateBox('fFrom', 'From', 'from'),
      filters.period === 'custom' && dateBox('fTo', 'To', 'to'),
      ...['category', 'device', 'gameExperience'].map((id) => {
        const b = BACKGROUND.find((x) => x.id === id);
        return select(`f_${id}`, FILTER_LABEL[id], [['', 'Everyone'], ...b.options, [NOT_STATED, 'Not stated']], filters[id], (v) => { filters[id] = v; });
      }),
      button('Clear filters', () => { filters = blankFilters(); render('fPeriod'); }, 'er-btn', { disabled: !active && filters.period === 'all' })),
    el('p', { class: 'er-scope', role: 'status', id: 'erScope', text: backwards ? 'The “From” date is after the “To” date, so nothing matches.' : active ? `Showing ${shown} of ${plural(data.valid.length, 'valid submission')} (${active}). Everything below, and the exports, use these filters.` : `Showing all ${plural(data.valid.length, 'valid submission')}.` }),
    shown > 0 && shown < SMALL_GROUP && el('p', { class: 'er-warn', text: `Only ${plural(shown, 'person')} in this view`.replace('persons', 'people') + '. Averages this small can mislead, and answers could point to someone.' }));
}

// ---------- tooltip (mouse and keyboard)

let tipTarget = null;
function hideTip() { tip.hidden = true; tipTarget = null; }
function showTip(target, title, rows) {
  tipTarget = target;
  tip.replaceChildren(el('strong', { text: title }), el('ul', {}, rows.map((r) => el('li', {}, r.key && el('i', { class: `er-key k${r.key}` }), el('b', { text: r.value }), el('span', { text: r.label })))));
  placeTip();
}
function placeTip() {
  const box = tipTarget.getBoundingClientRect();
  tip.hidden = box.bottom < 0 || box.top > window.innerHeight; // its bar scrolled out of view
  const t = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(box.left + box.width / 2 - t.width / 2, document.documentElement.clientWidth - t.width - 8))}px`;
  tip.style.top = `${box.top - t.height - 8 > 8 ? box.top - t.height - 8 : box.bottom + 8}px`;
}
const tipProps = (title, rows) => ({ tabindex: '0', onmouseenter: (e) => showTip(e.currentTarget, title, rows), onfocus: (e) => showTip(e.currentTarget, title, rows), onmouseleave: hideTip, onblur: hideTip });

// ---------- charts

const sampleTag = () => data.sample && el('span', { class: 'er-sample-tag', text: 'SAMPLE' });
const cardHead = (title, sub) => el('div', { class: 'er-card-head' }, el('h2', {}, title, ' ', sampleTag()), sub && el('p', { text: sub }));

/** Average on the 1-5 scale. The scale starts at 1, its lowest value, so the axis says so. */
function meanBars(rows) {
  return el('div', { class: 'er-means' },
    rows.map((r) => {
      const text = r.mean === null ? `${r.label}: no valid ratings` : `${r.label}: average ${fixed(r.mean)}, from ${plural(r.n, 'valid rating')}`;
      return el('div', { class: 'er-mean-row' },
        el('span', { class: 'er-mean-label', text: r.label }),
        el('div', { class: 'er-mean-plot', role: 'img', 'aria-label': text, ...tipProps(r.label, [{ value: fixed(r.mean), label: 'average (1–5)' }, { value: String(r.n), label: 'valid ratings' }, { value: String(r.na), label: 'not applicable' }]) },
          el('i', { class: 'er-mean-bar', style: { width: r.mean === null ? '0' : `${((r.mean - 1) / 4) * 100}%` } }),
          el('span', { class: 'er-mean-value', style: { left: r.mean === null ? '0' : `${((r.mean - 1) / 4) * 100}%` }, text: fixed(r.mean) })));
    }),
    el('div', { class: 'er-mean-row er-axis', 'aria-hidden': 'true' }, el('span', { class: 'er-mean-label' }), el('div', { class: 'er-mean-ticks' }, [1, 2, 3, 4, 5].map((v) => el('span', { style: { left: `${((v - 1) / 4) * 100}%` }, text: String(v) })))));
}

/** Share of each rating, centred on the middle of "Neither": disagree left, agree right. */
function divergingBar(title, s) {
  const pct = percentages(s);
  const rows = SCALE.map(({ value, label }) => ({ key: value, value: `${s.counts[value]} (${pct[value]}%)`, label }));
  const aria = s.n ? `${title}. ${SCALE.map(({ value, label }) => `${label} ${s.counts[value]}, ${pct[value]}%`).join('; ')}. ${plural(s.n, 'valid rating')}, ${s.na} not applicable.` : `${title}. No valid ratings.`;
  const share = (v) => (s.n ? (s.counts[v] / s.n) * 100 : 0);
  const left = 50 - (share(1) + share(2) + share(3) / 2) / 2;
  return el('div', { class: 'er-div', role: 'img', 'aria-label': aria, ...tipProps(title, [...rows, { value: String(s.na), label: NA_LABEL }]) },
    el('span', { class: 'er-div-mid' }),
    el('div', { class: 'er-div-bar', style: { left: `${left}%`, width: s.n ? '50%' : '0' } }, [1, 2, 3, 4, 5].filter((v) => s.counts[v]).map((v) => el('i', { class: `k${v}`, style: { flexGrow: String(s.counts[v]) } }))));
}

const legend = () => el('ul', { class: 'er-legend', 'aria-label': 'Colour key' }, [1, 2, 3, 4, 5].map((v) => el('li', {}, el('i', { class: `er-swatch k${v}` }), `${v} ${SCALE.find((s) => s.value === v).label}`)));

/** One-hue bars for plain counts. */
function countBars(rows, unit) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return el('ul', { class: 'er-counts' }, rows.map((r) => el('li', {},
    el('span', { class: 'er-count-label', text: r.label }),
    el('div', { class: 'er-count-plot', 'aria-hidden': 'true' }, el('i', { style: { width: `${(r.count / max) * 100}%` } })),
    el('span', { class: 'er-count-value', text: String(r.count) }, el('span', { class: 'er-sr', text: ` ${unit}` })))));
}

function table(caption, head, rows) {
  return el('div', { class: 'er-table-wrap', tabindex: '0', role: 'region', 'aria-label': caption }, el('table', {}, el('caption', { text: caption }), el('thead', {}, el('tr', {}, head.map((h) => el('th', { scope: 'col', text: h })))), el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c, i) => (i === 0 ? el('th', { scope: 'row', text: c }) : el('td', { text: String(c) }))))))));
}
const STAT_HEAD = ['Average', 'SD', 'Valid ratings', 'N/A', '5', '4', '3', '2', '1'];
const statCells = (s) => [fixed(s.mean), fixed(s.sd), s.n, s.na, ...[5, 4, 3, 2, 1].map((v) => s.counts[v])];
const details = (summary, ...body) => el('details', {}, el('summary', { text: summary }), ...body);

// ---------- sections

function tiles(summary, comments) {
  const { overall } = summary;
  const tile = (label, value, sub) => el('div', { class: 'er-tile' }, el('span', { class: 'er-tile-label', text: label }), el('strong', { text: value }), el('span', { class: 'er-tile-sub', text: sub }));
  return el('section', { class: 'er-tiles', 'aria-label': 'Summary' },
    tile('Valid submissions', String(summary.total), summary.total === data.valid.length ? 'in total' : `of ${data.valid.length} in total`),
    tile('Overall average', fixed(overall.mean), overall.n ? `out of 5, from ${plural(overall.n, 'valid rating')}` : 'no valid ratings yet'),
    tile('Not applicable', String(overall.na), 'answers left out of every average'),
    tile('Written comments', String(comments), `across the ${FEEDBACK.questions.length} questions`));
}

function dimensionCard(summary) {
  const rows = [...summary.sections.map((s) => ({ label: s.title, ...s })), { label: 'Overall', ...summary.overall }];
  return el('section', { class: 'er-card' }, cardHead('Average by dimension', 'Average of every valid rating in the dimension. The scale runs from 1 (Strongly Disagree) to 5 (Strongly Agree). Not Applicable answers are left out.'),
    meanBars(rows), details('Show as a table', table('Average by dimension', ['Dimension', ...STAT_HEAD], rows.map((r) => [r.label, ...statCells(r)]))));
}

function distributionCard(summary) {
  const rows = [...summary.sections.map((s) => ({ label: s.title, s })), { label: 'Overall', s: summary.overall }];
  return el('section', { class: 'er-card' }, cardHead('How the ratings are spread', 'Share of valid ratings. Disagreement goes left of the centre line, agreement right. Point at a bar, or Tab to it, for the numbers.'), legend(),
    el('div', { class: 'er-dist' }, rows.map(({ label, s }) => el('div', { class: 'er-dist-row' }, el('span', { class: 'er-mean-label', text: label }), divergingBar(label, s)))));
}

function itemCard(s) {
  return el('section', { class: 'er-card' }, cardHead(s.title, `Average ${fixed(s.mean)} from ${plural(s.n, 'valid rating')}.`), legend(),
    el('ol', { class: 'er-items' }, s.items.map((q) => el('li', {}, el('p', { class: 'er-item-text', text: q.text }),
      el('div', { class: 'er-item-nums' }, el('strong', { text: fixed(q.mean) }), el('span', { text: `n = ${q.n}` }), el('span', { text: `SD ${fixed(q.sd)}` }), q.na ? el('span', { text: `N/A ${q.na}` }) : null),
      divergingBar(q.text, q)))),
    details('Show as a table', table(s.title, ['Statement', ...STAT_HEAD], s.items.map((q) => [q.text, ...statCells(q)]))));
}

function profileCard(summary) {
  return el('section', { class: 'er-card' }, cardHead('Who answered', '“Not stated” can only come from the first responses, before these questions were required.'), el('div', { class: 'er-profile' }, summary.profile.map((p) => el('div', {}, el('h3', { text: p.label }), countBars(p.rows, 'submissions')))));
}

const quote = (c) => el('li', {}, el('blockquote', { text: c.text }), c.question && el('span', { class: 'er-quote-from', text: c.question }));

function themesCard(summary) {
  const all = summary.comments.flatMap((q) => q.rows.map((text) => ({ question: q.text, text })));
  const t = findThemes(all);
  const sub = 'Grouped automatically by keyword (English, Bisaya, Tagalog). A count is how many comments mention the topic, not whether they praise it, and one comment can be in several. Open a theme to read the comments.';
  if (!all.length) return el('section', { class: 'er-card' }, cardHead('Common themes in comments', sub), el('p', { class: 'er-empty', text: 'No comments in this view.' }));
  const max = Math.max(1, ...t.themes.map((x) => x.comments.length));
  return el('section', { class: 'er-card' }, cardHead('Common themes in comments', sub),
    el('p', { class: 'er-scope', text: `${plural(t.total, 'comment')}: ${t.grouped} with content, ${t.empty} that only said “none”, “wala” or similar (left out).` }),
    el('div', { class: 'er-themes' }, t.themes.map((x) => el('details', {}, el('summary', {}, el('span', { class: 'er-count-label', text: x.label }), el('span', { class: 'er-count-plot', 'aria-hidden': 'true' }, el('i', { style: { width: `${(x.comments.length / max) * 100}%` } })), el('span', { class: 'er-count-value', text: String(x.comments.length) }, el('span', { class: 'er-sr', text: x.comments.length === 1 ? ' comment' : ' comments' }))), el('ul', { class: 'er-quotes' }, x.comments.map(quote))))),
    t.other.length ? details(`No theme matched (${t.other.length})`, el('ul', { class: 'er-quotes' }, t.other.map(quote))) : null,
    t.words.length ? el('div', {}, el('h3', { text: 'Words used in two or more comments' }), el('ul', { class: 'er-words' }, t.words.map((w) => el('li', { text: `${w.word} (${w.count})` })))) : null);
}

function commentsCard(summary) {
  return el('section', { class: 'er-card' }, cardHead('All comments', 'In the order they were submitted, exactly as written.'), summary.comments.map((q) => details(`${q.text} (${q.rows.length})`, q.rows.length ? el('ul', { class: 'er-quotes' }, q.rows.map((text) => quote({ text }))) : el('p', { class: 'er-empty', text: 'No comments in this view.' }))));
}

function toolbar(rows, summary) {
  const filterText = filterWords();
  const opts = { sample: data.sample, filterText, filtered: !!filterText };
  const none = rows.length === 0;
  return el('div', { class: 'er-toolbar' },
    button('⬇ Raw responses (CSV)', () => download(exportName('responses', opts), rawCsv(rows, opts)), 'er-btn er-main', { disabled: none, id: 'erRaw' }),
    button('⬇ Averages (CSV)', () => download(exportName('averages', opts), summaryCsv(summary, opts)), 'er-btn', { disabled: none, id: 'erAvg' }),
    button('📄 Research report', () => showReport(rows, opts), 'er-btn', { disabled: rows.length < MIN_REPORT, id: 'erReport', title: rows.length < MIN_REPORT ? `Needs at least ${MIN_REPORT} submissions` : null }),
    !data.sample && button('↻ Refresh', start),
    data.sample ? button('Leave sample data', leaveSample, 'er-btn', { id: 'erLeave' }) : sampleButton(),
    el('span', { class: 'er-at', text: data.sample ? 'Sample data' : `Loaded ${data.at.toLocaleString('en-PH', { timeZone: 'Asia/Manila', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` }));
}

// ---------- research report (evaluationReport.js writes it, this draws it)

function reportNode(rows, opts) {
  return el('article', { class: 'er-report', id: 'erReportBody' }, buildReport(rows, opts).map((b, i) => {
    if (b.h) return el(i === 0 ? 'h2' : b.h === 1 ? 'h3' : 'h4', { text: b.text, class: i === 0 ? 'er-report-title' : null });
    if (b.p) return el('p', { text: b.p });
    if (b.list) return el('ul', {}, b.list.map((text) => el('li', { text })));
    return table(b.table.caption, b.table.head, b.table.rows);
  }));
}

// Word opens an HTML file saved as .doc; every bit of text is escaped by the DOM.
function reportDoc(node, sample) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('*').forEach((x) => { for (const a of [...x.attributes]) x.removeAttribute(a.name); });
  copy.querySelectorAll('table').forEach((t) => { t.setAttribute('border', '1'); t.setAttribute('cellpadding', '4'); t.setAttribute('cellspacing', '0'); });
  return `\uFEFF<html><head><meta charset="utf-8"><title>${sample ? 'SAMPLE - NOT REAL' : 'Evaluation report'}</title><style>body{font:11pt Calibri,sans-serif}table{border-collapse:collapse;font-size:9.5pt}caption{text-align:left;font-weight:bold}</style></head><body>${copy.innerHTML}</body></html>`;
}

function showReport(rows, opts) {
  hideTip();
  const node = reportNode(rows, opts);
  root.replaceChildren(...[
    data.sample && el('p', { class: 'er-sample', role: 'status', text: 'SAMPLE DATA — this report is built from invented answers. None of it comes from a real person.' }),
    el('div', { class: 'er-toolbar' },
      button('← Back to results', () => render('erReport'), 'er-btn', { id: 'erBack' }),
      button('🖨 Print or save as PDF', () => window.print(), 'er-btn er-main'),
      button('⬇ Word document', () => download(exportName('report', opts, new Date(), 'doc'), reportDoc(node, data.sample), 'application/msword'), 'er-btn', { id: 'erDoc' })),
    el('p', { class: 'er-warn er-noprint', text: 'A draft written from the numbers by fixed rules. Please check it, and add your own interpretation, related literature and quotations, before using it as research.' }),
    el('section', { class: 'er-card' }, node)
  ].filter(Boolean));
  window.scrollTo(0, 0);
  document.getElementById('erBack').focus({ preventScroll: true });
}

function render(focusId) {
  hideTip();
  const rows = applyFilters(data.valid, filters);
  const summary = summarize(rows);
  const comments = summary.comments.reduce((n, q) => n + q.rows.length, 0);
  const extra = data.invalid + data.valid.length - data.counted;
  root.replaceChildren(...[
    data.sample && el('p', { class: 'er-sample', role: 'status', text: 'SAMPLE DATA — every number and comment below is invented for testing. None of it comes from a real person, and none of it is saved.' }),
    data.invalid > 0 && el('p', { class: 'er-warn', text: `${plural(data.invalid, 'stored record')} did not pass the validity check and ${data.invalid === 1 ? 'is' : 'are'} left out of everything below.` }),
    extra < 0 && el('p', { class: 'er-warn', text: `The database has counted ${plural(data.counted, 'submission')}, but only ${data.invalid + data.valid.length} could be read. Some may have been deleted. Press Refresh to check again.` }),
    toolbar(rows, summary),
    filterBar(rows.length),
    tiles(summary, comments),
    ...(rows.length ? [dimensionCard(summary), distributionCard(summary), ...summary.sections.map(itemCard), profileCard(summary), themesCard(summary), commentsCard(summary)]
      : [el('section', { class: 'er-card er-message' }, el('h2', { text: data.valid.length ? 'No submissions match these filters' : 'No submissions yet' }), el('p', { text: data.valid.length ? 'Change or clear the filters to see results.' : 'Results will appear here once someone submits the evaluation form.' }))])
  ].filter(Boolean));
  if (typeof focusId === 'string') document.getElementById(focusId)?.focus({ preventScroll: true });
}

// ---------- go

// Tabbing to a bar scrolls it into view; its tooltip must follow, not vanish.
window.addEventListener('scroll', () => { if (tipTarget && tipTarget === document.activeElement) placeTip(); else hideTip(); }, { passive: true });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
// Coming back with the Back button can show the page as it was left: recheck.
window.addEventListener('pageshow', (e) => { if (e.persisted) start(); });

start();
