// ============================================
// EVALUATION RESULTS — CSV exports (they open in Excel and Google Sheets).
//
// rawCsv()      one row per submission, every answer as given. "N/A" is
//               written as text, which spreadsheet averages skip.
// summaryCsv()  one row per statement, dimension and overall. Its id and
//               statement columns are also the key to rawCsv's headings.
//
// A spreadsheet runs any cell that starts with = + - @ as a formula, so a
// comment written that way could do something when the file is opened.
// Such text gets a leading apostrophe.
// ============================================

import { BACKGROUND, SECTIONS, FEEDBACK } from './evaluationQuestions.js';
import { QUESTIONS, dayToDate, fixed } from './evaluationStats.js';

function cell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  let text = String(value);
  if (/^[\s]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// The BOM makes Excel read the file as UTF-8 (ñ, emoji).
const csv = (rows) => `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
const kind = (sample) => (sample ? 'SAMPLE - NOT REAL' : 'REAL');

export function rawCsv(rows, { sample = false } = {}) {
  const optionLabel = (b, v) => (v === undefined ? '' : b.options.find(([value]) => value === v)[1]);
  return csv([
    ['data', 'response_no', 'date', 'form_version', 'consent_version', ...BACKGROUND.map((b) => b.id), ...QUESTIONS.map((q) => q.id), ...FEEDBACK.questions.map((f) => f.id)],
    ...rows.map((r) => [
      kind(sample), Number(r.id), dayToDate(r.day), r.formVersion, r.consentVersion,
      ...BACKGROUND.map((b) => optionLabel(b, r.background[b.id])),
      ...QUESTIONS.map((q) => (r.ratings[q.id] === null ? 'N/A' : r.ratings[q.id])),
      ...FEEDBACK.questions.map((f) => r.feedback[f.id] ?? '')
    ])
  ]);
}

export function summaryCsv(summary, { sample = false, filterText = '' } = {}) {
  const line = (level, id, dimension, statement, s) => [kind(sample), level, id, dimension, statement, s.n, s.na, s.mean === null ? '' : Number(fixed(s.mean, 4)), s.sd === null ? '' : Number(fixed(s.sd, 4)), s.counts[5], s.counts[4], s.counts[3], s.counts[2], s.counts[1], summary.total, filterText];
  return csv([
    ['data', 'level', 'id', 'dimension', 'statement', 'valid_ratings', 'not_applicable', 'average', 'standard_deviation', 'strongly_agree_5', 'agree_4', 'neither_3', 'disagree_2', 'strongly_disagree_1', 'submissions', 'filter'],
    ...summary.sections.flatMap((s) => [
      ...s.items.map((q) => line('statement', q.id, s.title, q.text, q)),
      line('dimension', s.id, s.title, `All statements in ${s.title}`, s)
    ]),
    line('overall', 'overall', 'All dimensions', `All ${SECTIONS.reduce((n, s) => n + s.questions.length, 0)} statements`, summary.overall)
  ]);
}

export function exportName(what, { sample = false, filtered = false } = {}, now = new Date(), type = 'csv') {
  const date = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  return `${sample ? 'SAMPLE-NOT-REAL-' : ''}reed101-evaluation-${what}${filtered ? '-filtered' : ''}-${date}.${type}`;
}

export function download(name, text, mime = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
