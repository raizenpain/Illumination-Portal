// ============================================
// EVALUATION RESULTS — the arithmetic. Pure functions, no page, no
// database, so every number on the results page can be tested.
//
//   - "Not Applicable" is stored as null and never enters an average, a
//     standard deviation, a percentage or a valid count. It is only
//     counted, on its own.
//   - An average is the sum of valid ratings divided by how many there
//     are. A dimension's average (and the overall one) pools every valid
//     rating in it, so a statement few people could rate doesn't weigh as
//     much as one everybody rated.
//   - SD is the sample standard deviation (n - 1); needs two ratings.
// ============================================

import { CONSENT_VERSION } from './evaluationConsent.js';
import { FORM_VERSION, SECTIONS, BACKGROUND, FEEDBACK, FEEDBACK_MAX } from './evaluationQuestions.js';

export const QUESTIONS = SECTIONS.flatMap((s) => s.questions.map((q) => ({ ...q, section: s.id })));
export const NOT_STATED = 'not_stated';
const DAY_MS = 86400000;

/** A response's stored day number (Philippine calendar) as YYYY-MM-DD, and back. */
export const dayToDate = (day) => new Date(day * DAY_MS).toISOString().slice(0, 10);
export const dateToDay = (text) => Math.floor(Date.parse(`${text}T00:00:00Z`) / DAY_MS);
export const todayDay = (now = Date.now()) => Math.floor((now + 8 * 3600000) / DAY_MS);

const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Is this stored document a complete, valid submission? The rules only let
 * such documents in; this is the second check, so that anything changed by
 * hand in the Firebase console can never slip into an average.
 */
export function isValidResponse(r) {
  if (!isMap(r) || r.formVersion !== FORM_VERSION || !(Number.isInteger(r.consentVersion) && r.consentVersion >= 1 && r.consentVersion <= CONSENT_VERSION)) return false;
  if (!Number.isInteger(r.day) || r.day < 20000 || r.day > 40000) return false;
  if (!isMap(r.ratings) || Object.keys(r.ratings).length !== QUESTIONS.length) return false;
  for (const q of QUESTIONS) {
    if (!(q.id in r.ratings)) return false;
    const v = r.ratings[q.id];
    if (v === null ? !q.na : !(Number.isInteger(v) && v >= 1 && v <= 5)) return false;
  }
  if (!isMap(r.background) || !isMap(r.feedback)) return false;
  // Everything is required from consent version 2 on.
  if (r.consentVersion >= 2 && (Object.keys(r.background).length !== BACKGROUND.length || Object.keys(r.feedback).length !== FEEDBACK.questions.length)) return false;
  for (const [k, v] of Object.entries(r.background)) {
    const b = BACKGROUND.find((x) => x.id === k);
    if (!b || !b.options.some(([value]) => value === v)) return false;
  }
  for (const [k, v] of Object.entries(r.feedback)) {
    if (!FEEDBACK.questions.some((f) => f.id === k) || typeof v !== 'string' || !v.length || [...v].length > FEEDBACK_MAX) return false;
  }
  return true;
}

/** Splits raw documents into { valid, invalid }, valid ones in number order. */
export function sortOut(rows) {
  const valid = rows.filter(isValidResponse).sort((a, b) => Number(a.id) - Number(b.id));
  return { valid, invalid: rows.length - valid.length };
}

/** filters: { from, to } as day numbers or null, and { device, category, gameExperience } as a value, NOT_STATED or ''. */
export function applyFilters(rows, filters = {}) {
  return rows.filter((r) => {
    if (filters.from != null && r.day < filters.from) return false;
    if (filters.to != null && r.day > filters.to) return false;
    return BACKGROUND.every((b) => !filters[b.id] || (r.background[b.id] || NOT_STATED) === filters[b.id]);
  });
}

/** Statistics for a list of ratings, where null means Not Applicable. */
export function describe(values) {
  const valid = values.filter((v) => v !== null && v !== undefined);
  const n = valid.length;
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const v of valid) { counts[v] += 1; sum += v; }
  const mean = n ? sum / n : null;
  const sd = n > 1 ? Math.sqrt(valid.reduce((t, v) => t + (v - mean) ** 2, 0) / (n - 1)) : null;
  return { n, na: values.length - n, mean, sd, counts };
}

/** Share of each rating, e.g. { 5: '14.6', ... }. Rounded one by one, so they may add to 99.9 or 100.1. */
export function percentages({ n, counts }) {
  return Object.fromEntries([1, 2, 3, 4, 5].map((v) => [v, n ? ((counts[v] / n) * 100).toFixed(1) : '0.0']));
}

/** Everything the results page shows about a set of valid responses. */
export function summarize(rows) {
  const column = (id) => rows.map((r) => r.ratings[id]);
  const sections = SECTIONS.map((s) => ({
    id: s.id,
    title: s.title,
    items: s.questions.map((q) => ({ ...q, ...describe(column(q.id)) })),
    ...describe(s.questions.flatMap((q) => column(q.id)))
  }));
  const profile = BACKGROUND.map((b) => ({
    id: b.id,
    label: b.label,
    rows: [...b.options, [NOT_STATED, 'Not stated']].map(([value, label]) => ({ value, label, count: rows.filter((r) => (r.background[b.id] || NOT_STATED) === value).length }))
  }));
  const comments = FEEDBACK.questions.map((f) => ({ id: f.id, text: f.text, rows: rows.filter((r) => r.feedback[f.id]).map((r) => r.feedback[f.id]) }));
  return { total: rows.length, overall: describe(QUESTIONS.flatMap((q) => column(q.id))), sections, profile, comments };
}

export const fixed = (x, digits = 2) => (x === null || x === undefined ? '—' : x.toFixed(digits));
