// ============================================
// USER EVALUATION FORM (evaluation.html) — one section per step, a review
// step, then submission. Questions live in evaluationQuestions.js; what
// happens to a finished form lives in evaluationSubmit.js.
//
// An HCDC account is needed, so each one answers once, but no name, email
// or student ID is asked for or attached to the answers. The
// portal's writing rules apply to the comments (evaluationComments.js,
// noCopyPaste.js), without the 30-day lock.
//
// The draft is kept in sessionStorage, so a refresh loses nothing but a
// closed tab leaves nothing behind on a shared computer. It belongs to one
// account: anyone else who signs in on the same tab starts empty.
//
// Everything is built with textContent/DOM nodes, never innerHTML: a
// respondent's own words are shown back on the review step.
// ============================================

import { FORM_VERSION, SCALE, NA_VALUE, NA_LABEL, BACKGROUND, SECTIONS, FEEDBACK, FEEDBACK_MAX } from './evaluationQuestions.js';
import { CONSENT_VERSION, CONSENT_SECTIONS, CONSENT_CHECKS } from './evaluationConsent.js';
import { earlierWriting } from '../core/contentFilter.js';
import { blockPasteInto } from '../core/noCopyPaste.js'; // also switches on the no-copy guard
import { commentProblem } from './evaluationComments.js';
import { DECLINED_KEY } from './evaluationDeclined.js';
import { REWARD_TICKETS, REWARD_PER_TYPE, CERTIFICATE_URL, claimReward } from './evaluationReward.js';
import { checkSession, signInHcdc, submitEvaluation } from './evaluationSubmit.js';

const DRAFT_KEY = `evaluation_draft_v${FORM_VERSION}`;
const SESSION_TIMEOUT_MS = 15000;
const SUBMIT_TIMEOUT_MS = 90000;

const root = document.getElementById('evRoot');
const progressWrap = document.getElementById('evProgress');
const statusEl = document.getElementById('evStatus');

const STEPS = [
  { id: 'consent', title: 'Informed Consent', short: 'Informed Consent' },
  { id: 'start', title: 'Before You Begin', short: 'Start' },
  ...SECTIONS.map((s) => ({ id: s.id, title: s.title, short: s.title, section: s })),
  { id: FEEDBACK.id, title: FEEDBACK.title, short: FEEDBACK.title },
  { id: 'review', title: 'Review Your Answers', short: 'Review' }
];
const stepOf = (id) => STEPS.findIndex((s) => s.id === id);
const RATED = SECTIONS.flatMap((s) => s.questions);

// ---------- storage (blocked in some private windows; the form still works)

function read(store, key) {
  try { return JSON.parse(window[store].getItem(key)); } catch (_) { return null; }
}
function write(store, key, value) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, JSON.stringify(value));
  } catch (_) { /* keep going without it */ }
}

function withTimeout(promise, ms) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// `tried`: a submission was sent whose result is unknown or failed.
const blankState = (uid) => ({ uid, tried: false, step: 0, furthest: 0, consent: {}, ratings: {}, background: {}, feedback: {} });

// Only answers the form could have produced are taken from a saved draft.
function loadState(uid) {
  const state = blankState(uid);
  const saved = read('sessionStorage', DRAFT_KEY);
  if (!saved || typeof saved !== 'object' || saved.uid !== uid) return state;
  state.tried = saved.tried === true;
  for (const c of CONSENT_CHECKS) if ((saved.consent || {})[c.id] === true) state.consent[c.id] = true;
  for (const q of RATED) {
    const v = (saved.ratings || {})[q.id];
    if (SCALE.some((s) => s.value === v) || (q.na && v === NA_VALUE)) state.ratings[q.id] = v;
  }
  for (const b of BACKGROUND) {
    const v = (saved.background || {})[b.id];
    if (b.options.some(([value]) => value === v)) state.background[b.id] = v;
  }
  for (const f of FEEDBACK.questions) {
    const v = (saved.feedback || {})[f.id];
    if (typeof v === 'string') state.feedback[f.id] = v.slice(0, FEEDBACK_MAX);
  }
  const inRange = (n) => Number.isInteger(n) && n >= 0 && n < STEPS.length;
  if (inRange(saved.furthest)) state.furthest = saved.furthest;
  if (inRange(saved.step)) state.step = Math.min(saved.step, state.furthest);
  return state;
}

let state = blankState(null);
let submitting = false;
let student = null; // their record, or null (teachers, staff)
const saveDraft = () => write('sessionStorage', DRAFT_KEY, state);

// ---------- small helpers

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter(Boolean));
  return node;
}

const consented = () => CONSENT_CHECKS.every((c) => state.consent[c.id]);
const missingIn = (section) => section.questions.filter((q) => !(q.id in state.ratings));
const ratingLabel = (v) => (v === NA_VALUE ? NA_LABEL : `${v} — ${SCALE.find((s) => s.value === v).label}`);

// ---------- progress

function renderProgress() {
  const total = BACKGROUND.length + RATED.length + FEEDBACK.questions.length;
  const done = BACKGROUND.filter((b) => state.background[b.id]).length + RATED.filter((q) => q.id in state.ratings).length + FEEDBACK.questions.filter((f) => state.feedback[f.id]).length;
  const pct = Math.round((done / total) * 100);
  const bar = el('div', { class: 'ev-bar', role: 'progressbar', 'aria-label': 'Questions answered', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(done), 'aria-valuetext': `${done} of ${total} answered` }, el('i'));
  bar.firstChild.style.width = `${pct}%`;
  progressWrap.replaceChildren(
    el('div', { class: 'ev-progress-text' },
      el('span', { text: `Step ${state.step + 1} of ${STEPS.length}` }),
      el('span', { text: `${done} of ${total} answered` })),
    bar,
    el('nav', { class: 'ev-steps', 'aria-label': 'Form sections' }, el('ol', {}, ...STEPS.map((s, i) => {
      const complete = s.section ? missingIn(s.section).length === 0 : s.id === 'consent' ? consented() : s.id === 'start' ? BACKGROUND.every((b) => state.background[b.id]) : s.id === FEEDBACK.id ? FEEDBACK.questions.every((f) => state.feedback[f.id]) : i < state.furthest;
      return el('li', {}, el('button', {
        type: 'button', class: `ev-step${complete ? ' is-complete' : ''}`, 'data-step': String(i),
        'aria-current': i === state.step ? 'step' : null, disabled: i > state.furthest || submitting || (i > 0 && !consented()),
        'aria-label': `Step ${i + 1}: ${s.short}${complete ? ', complete' : ''}`, title: s.short,
        onclick: () => goTo(i), text: complete && i !== state.step ? '✓' : String(i + 1)
      }));
    })))
  );
  progressWrap.hidden = false;
}

// ---------- questions

function ratingQuestion(q, number) {
  const choices = [...SCALE.map((s) => ({ value: s.value, label: s.label, mark: String(s.value) })), ...(q.na ? [{ value: NA_VALUE, label: NA_LABEL, mark: 'N/A' }] : [])];
  const group = el('fieldset', { class: 'ev-question', id: `q_${q.id}`, role: 'radiogroup', 'aria-required': 'true', 'aria-labelledby': `l_${q.id}` },
    el('legend', { id: `l_${q.id}` }, el('span', { class: 'ev-num', text: `${number}.` }), ` ${q.text}`));
  group.append(el('div', { class: `ev-choices${q.na ? ' has-na' : ''}` }, ...choices.map((c) => {
    const input = el('input', { type: 'radio', name: q.id, value: String(c.value), id: `${q.id}_${c.value}`, onchange: () => {
      state.ratings[q.id] = c.value;
      group.querySelectorAll('.ev-choice').forEach((label) => label.classList.toggle('is-picked', label.contains(input)));
      saveDraft();
      clearError(q);
      renderProgress();
    } });
    input.checked = state.ratings[q.id] === c.value;
    return el('label', { class: `ev-choice${c.value === NA_VALUE ? ' is-na' : ''}${input.checked ? ' is-picked' : ''}`, for: `${q.id}_${c.value}` }, input,
      el('span', { class: 'ev-mark', text: c.mark, 'aria-hidden': c.value === NA_VALUE ? 'true' : null }), el('span', { class: 'ev-label', text: c.label }));
  })));
  return group;
}

function showError(q) {
  const group = document.getElementById(`q_${q.id}`);
  if (!group || group.querySelector('.ev-error')) return;
  group.classList.add('has-error');
  group.setAttribute('aria-invalid', 'true');
  group.setAttribute('aria-describedby', `e_${q.id}`);
  group.append(el('p', { class: 'ev-error', id: `e_${q.id}`, text: `Please choose a rating${q.na ? `, or “${NA_LABEL}”` : ''}.` }));
}

function clearError(q) {
  const group = document.getElementById(`q_${q.id}`);
  if (!group) return;
  group.classList.remove('has-error');
  group.removeAttribute('aria-invalid');
  group.removeAttribute('aria-describedby');
  group.querySelector('.ev-error')?.remove();
  document.querySelector(`.ev-summary li[data-q="${q.id}"]`)?.remove();
  const summary = document.querySelector('.ev-summary');
  if (summary && !summary.querySelector('li')) summary.remove();
}

/** Marks every unanswered question on this step; true if there are none. */
function validateStep() {
  if (STEPS[state.step].id === 'consent') return validateConsent();
  if (STEPS[state.step].id === 'start') return validateBackground();
  if (STEPS[state.step].id === FEEDBACK.id) return validateComments();
  const { section } = STEPS[state.step];
  if (!section) return true;
  const missing = missingIn(section);
  document.querySelector('.ev-summary')?.remove();
  if (!missing.length) return true;
  missing.forEach(showError);
  const summary = el('div', { class: 'ev-summary', tabindex: '-1', role: 'alert' },
    el('p', { text: missing.length === 1 ? 'One question still needs an answer:' : `${missing.length} questions still need an answer:` }),
    el('ul', {}, ...missing.map((q) => el('li', { 'data-q': q.id }, el('a', { href: `#q_${q.id}`, text: `${section.questions.indexOf(q) + 1}. ${q.text}`, onclick: (e) => {
      e.preventDefault();
      const group = document.getElementById(`q_${q.id}`);
      group.scrollIntoView({ block: 'center' });
      group.querySelector('input').focus({ preventScroll: true });
    } })))));
  root.querySelector('.ev-heading').after(summary);
  summary.focus();
  summary.scrollIntoView({ block: 'center' });
  return false;
}

// ---------- steps

function heading(title, intro) {
  return el('div', { class: 'ev-heading' }, el('h2', { tabindex: '-1', id: 'evHeading', text: title }), intro && el('p', { text: intro }));
}

function consentStep() {
  return [
    heading('Informed Consent', 'Please read this before you decide.'),
    el('div', { class: 'ev-panel' }, ...CONSENT_SECTIONS.flatMap(([title, text]) => [el('h3', { text: title }), el('p', { text })])),
    el('fieldset', { class: 'ev-question', id: 'evConsent' }, el('legend', { text: 'Your consent' }),
      ...CONSENT_CHECKS.map((c) => {
        const box = el('input', { type: 'checkbox', id: `k_${c.id}`, required: true, onchange: (e) => {
          if (e.target.checked) { state.consent[c.id] = true; e.target.removeAttribute('aria-invalid'); e.target.removeAttribute('aria-describedby'); } else delete state.consent[c.id];
          if (consented()) { document.getElementById('evConsentError')?.remove(); document.getElementById('evConsent').classList.remove('has-error'); }
          saveDraft();
          renderProgress();
        } });
        box.checked = !!state.consent[c.id];
        return el('label', { class: 'ev-check', for: `k_${c.id}` }, box, el('span', { text: c.text }));
      })),
    el('p', { class: 'ev-decline' }, el('button', { type: 'button', class: 'ev-link', id: 'evDecline', text: 'I do not want to take part', onclick: decline }))
  ];
}

function validateConsent() {
  if (consented()) return true;
  const group = document.getElementById('evConsent');
  document.getElementById('evConsentError')?.remove();
  group.classList.add('has-error');
  group.append(el('p', { class: 'ev-error', id: 'evConsentError', role: 'alert', text: 'To continue, please check the box. If you do not agree, choose “I do not want to take part”.' }));
  const missing = CONSENT_CHECKS.filter((c) => !state.consent[c.id]).map((c) => document.getElementById(`k_${c.id}`));
  missing.forEach((box) => { box.setAttribute('aria-invalid', 'true'); box.setAttribute('aria-describedby', 'evConsentError'); });
  missing[0].focus();
  return false;
}

function decline() {
  // So the dashboard popup stops asking on this device (evaluationPopup.js).
  try { localStorage.setItem(DECLINED_KEY, state.uid); } catch (_) { /* it will ask again */ }
  write('sessionStorage', DRAFT_KEY, null);
  state = blankState(state.uid);
  screen({ icon: '🕯️', title: 'Thank you for considering it', lines: ['You chose not to take part. Nothing was saved, and this does not affect your portal progress.'], button: { text: 'Go back to the consent page', onclick: start } });
}

function startStep() {
  return [
    heading('Before You Begin'),
    el('div', { class: 'ev-panel' },
      el('p', { text: `This form asks for your honest opinion of the Illumination Portal, so it can be improved. It has ${RATED.length} statements to rate and ${FEEDBACK.questions.length} questions to answer in your own words, and takes about 15 to 20 minutes.` }),
      el('ul', { class: 'ev-list' },
        el('li', { text: 'There are no right or wrong answers. Nothing you choose here affects your grade, or the progress and achievements you have in the portal. The thank-you reward is the same whatever you answer.' }),
        el('li', { text: 'You sign in with your HCDC account so that each person answers only once. Your name, email and student ID are not saved with your answers.' }),
        el('li', { text: `Rate each statement from 5 (Strongly Agree) to 1 (Strongly Disagree). Choose “${NA_LABEL}”, where it is offered, for anything you have not used or would rather not answer.` }),
        el('li', { text: 'Every question needs an answer. If you have nothing to say on a written question, type “None”.' }),
        el('li', { text: 'You can go back and change any answer before you submit.' }))),
    el('div', { class: 'ev-panel' },
      el('h3', { text: 'About you' }),
      ...BACKGROUND.map((b) => {
        const select = el('select', { id: `b_${b.id}`, required: true, onchange: (e) => {
          if (e.target.value) state.background[b.id] = e.target.value; else delete state.background[b.id];
          clearBackgroundError(b.id);
          saveDraft();
          renderProgress();
        } }, el('option', { value: '', text: 'Choose an answer' }), ...b.options.map(([value, text]) => el('option', { value, text })));
        select.value = state.background[b.id] || '';
        return el('div', { class: 'ev-field', id: `g_${b.id}` }, el('label', { for: `b_${b.id}`, text: b.label }), select);
      }))
  ];
}

function sectionStep(section) {
  return [heading(section.title, `${section.intro} Every statement needs an answer.`), ...section.questions.map((q, i) => ratingQuestion(q, i + 1))];
}

function feedbackStep() {
  return [heading(FEEDBACK.title, FEEDBACK.intro), ...FEEDBACK.questions.map((f) => {
    const count = el('p', { class: 'ev-count', id: `c_${f.id}` });
    const area = el('textarea', { id: `f_${f.id}`, rows: '4', required: true, maxlength: String(FEEDBACK_MAX), 'aria-describedby': `c_${f.id}` });
    const showCount = () => { count.textContent = `${area.value.length} of ${FEEDBACK_MAX} characters`; };
    area.value = state.feedback[f.id] || '';
    // Before our own listener, so a refused paste is undone before it is kept.
    blockPasteInto(area, () => { count.textContent = 'Pasting isn’t allowed here. Please type your comment yourself.'; });
    area.addEventListener('input', () => {
      if (area.value.trim()) state.feedback[f.id] = area.value; else delete state.feedback[f.id];
      clearCommentError(f.id);
      saveDraft();
      showCount();
      renderProgress();
    });
    showCount();
    return el('div', { class: 'ev-question ev-field', id: `w_${f.id}` }, el('label', { for: `f_${f.id}`, text: f.text }), area, count);
  })];
}

function clearBackgroundError(id) {
  document.getElementById(`y_${id}`)?.remove();
  const select = document.getElementById(`b_${id}`);
  select.removeAttribute('aria-invalid');
  select.removeAttribute('aria-describedby');
}

function validateBackground() {
  BACKGROUND.forEach((b) => clearBackgroundError(b.id));
  const missing = BACKGROUND.filter((b) => !state.background[b.id]);
  if (!missing.length) return true;
  for (const b of missing) {
    const select = document.getElementById(`b_${b.id}`);
    document.getElementById(`g_${b.id}`).append(el('p', { class: 'ev-error', id: `y_${b.id}`, role: 'alert', text: 'Please choose an answer.' }));
    select.setAttribute('aria-invalid', 'true');
    select.setAttribute('aria-describedby', `y_${b.id}`);
  }
  document.getElementById(`b_${missing[0].id}`).focus();
  return false;
}

function clearCommentError(id) {
  const box = document.getElementById(`w_${id}`);
  if (!box) return;
  box.classList.remove('has-error');
  box.querySelector('.ev-error')?.remove();
  const area = document.getElementById(`f_${id}`);
  area.removeAttribute('aria-invalid');
  area.setAttribute('aria-describedby', `c_${id}`);
}

const badComments = () => {
  const previous = student ? earlierWriting(student) : [];
  return FEEDBACK.questions.map((f) => ({ id: f.id, problem: (state.feedback[f.id] || '').trim() ? commentProblem(state.feedback[f.id], previous) : { message: 'Please answer this question. If you have nothing to say, type “None”.' } })).filter((x) => x.problem);
};

/** Marks every comment that breaks a writing rule; true if there are none. */
function validateComments() {
  FEEDBACK.questions.forEach((f) => clearCommentError(f.id));
  const bad = badComments();
  if (!bad.length) return true;
  for (const { id, problem } of bad) {
    const area = document.getElementById(`f_${id}`);
    document.getElementById(`w_${id}`).classList.add('has-error');
    document.getElementById(`w_${id}`).append(el('p', { class: 'ev-error', id: `x_${id}`, role: 'alert', text: problem.message }));
    area.setAttribute('aria-invalid', 'true');
    area.setAttribute('aria-describedby', `x_${id} c_${id}`);
  }
  document.getElementById(`f_${bad[0].id}`).focus();
  // No cooldown here, unlike the rest of the portal (Jornie, 2026-12-01):
  // a research answer is refused until reworded, never punished.
  return false;
}

function reviewStep() {
  const card = (title, step, rows) => el('section', { class: 'ev-panel', 'aria-label': title },
    el('div', { class: 'ev-review-head' }, el('h3', { text: title }), el('button', { type: 'button', class: 'ev-link', 'aria-label': `Edit ${title}`, text: 'Edit', onclick: () => goTo(step) })),
    el('dl', { class: 'ev-review' }, ...rows.map(([q, a, blank]) => el('div', {}, el('dt', { text: q }), el('dd', { class: blank ? 'is-blank' : null, text: a })))));
  return [
    heading('Review Your Answers', 'Check your answers below. Choose Edit to change anything, then submit.'),
    card('About you', stepOf('start'), BACKGROUND.map((b) => {
      const hit = b.options.find(([v]) => v === state.background[b.id]);
      return [b.label, hit ? hit[1] : 'Not answered yet', !hit];
    })),
    ...SECTIONS.map((s) => card(s.title, stepOf(s.id), s.questions.map((q) => (q.id in state.ratings ? [q.text, ratingLabel(state.ratings[q.id]), false] : [q.text, 'Not answered yet', true])))),
    card(FEEDBACK.title, stepOf(FEEDBACK.id), FEEDBACK.questions.map((f) => [f.text, state.feedback[f.id] || 'Not answered yet', !state.feedback[f.id]]))
  ];
}

function buttons() {
  const last = state.step === STEPS.length - 1;
  return el('div', { class: 'ev-actions' },
    state.step > 0 && el('button', { type: 'button', class: 'ev-btn ev-btn-quiet', id: 'evBack', text: '← Back', onclick: () => goTo(state.step - 1) }),
    el('button', { type: 'submit', class: 'ev-btn ev-btn-main', id: 'evNext', text: last ? 'Submit Evaluation' : state.step === 0 ? 'I Agree — Continue →' : state.step === STEPS.length - 2 ? 'Review Answers →' : 'Next →' }));
}

function render({ focus = true } = {}) {
  const step = STEPS[state.step];
  const body = step.id === 'consent' ? consentStep() : step.section ? sectionStep(step.section) : step.id === 'start' ? startStep() : step.id === FEEDBACK.id ? feedbackStep() : reviewStep();
  const form = el('form', { novalidate: true, id: 'evForm', 'aria-labelledby': 'evHeading', onsubmit: (e) => { e.preventDefault(); next(); } }, ...body,
    el('div', { class: 'ev-fail', id: 'evFail', role: 'alert' }), buttons());
  root.replaceChildren(form);
  statusEl.textContent = '';
  renderProgress();
  if (focus) {
    window.scrollTo(0, 0);
    document.getElementById('evHeading').focus({ preventScroll: true });
  }
}

function goTo(i) {
  if (submitting) return;
  state.step = i;
  state.furthest = Math.max(state.furthest, i);
  saveDraft();
  render();
}

function next() {
  if (submitting) return;
  if (!validateStep()) return;
  if (state.step < STEPS.length - 1) goTo(state.step + 1);
  else submit();
}

// ---------- submission

function buildPayload() {
  const ratings = {};
  for (const q of RATED) ratings[q.id] = state.ratings[q.id] === NA_VALUE ? null : state.ratings[q.id]; // null = N/A, no score
  const feedback = {};
  for (const [k, v] of Object.entries(state.feedback)) feedback[k] = v.trim();
  return { formVersion: FORM_VERSION, consentVersion: CONSENT_VERSION, background: { ...state.background }, ratings, feedback };
}

function failMessage(err) {
  const code = err && err.code;
  if (code === 'closed') return 'The evaluation has closed, so your form could not be submitted.';
  if (code === 'signin') return 'You have been signed out. Your answers are still here. Reload this page to sign in again, then submit.';
  if (code === 'account-changed') return 'A different account is now signed in on this device. Reload this page to continue with that account, or sign back in with yours first.';
  if (code === 'permission-denied') return 'The portal did not accept this form. Your answers are still here. Please reload the page and try again; if it happens again, tell your teacher.';
  if (code === 'resource-exhausted') return 'The portal has reached its limit for today. Your answers are still here while this tab stays open. Please try again later.';
  if (code === 'timeout') return 'This is taking too long, and we could not confirm that your form was saved. Your answers are still here. Please try again; it will not be saved twice.';
  if (code === 'busy') return 'Many people are submitting right now, so your form is not saved yet. Your answers are still here. Please try again in a minute.';
  if (code === 'offline' || code === 'unavailable') return 'You appear to be offline, so your form could not be submitted. Your answers are still here. Check your connection, then try again.';
  return 'Something went wrong and your form could not be submitted. Your answers are still here. Please try again.';
}

async function submit() {
  if (submitting) return;
  // A step button can skip ahead of an unanswered section; send them to it.
  if (!consented()) { goTo(0); validateStep(); return; }
  if (BACKGROUND.some((b) => !state.background[b.id])) { goTo(stepOf('start')); validateStep(); return; }
  const gap = STEPS.findIndex((s) => s.section && missingIn(s.section).length);
  if (gap !== -1) { goTo(gap); validateStep(); return; }

  if (badComments().length) { goTo(stepOf(FEEDBACK.id)); validateStep(); return; }

  submitting = true;
  const btn = document.getElementById('evNext');
  const back = document.getElementById('evBack');
  const fail = document.getElementById('evFail');
  const label = btn.textContent;
  fail.replaceChildren();
  btn.setAttribute('aria-disabled', 'true'); // not `disabled`, which would drop keyboard focus
  btn.classList.add('is-busy');
  btn.textContent = 'Submitting…';
  back.disabled = true;
  root.querySelectorAll('.ev-link').forEach((b) => { b.disabled = true; });
  root.firstChild.setAttribute('aria-busy', 'true');
  renderProgress();
  statusEl.textContent = 'Submitting your evaluation, please wait.';

  const triedBefore = state.tried;
  state.tried = true;
  saveDraft();
  try {
    const { already } = await withTimeout(submitEvaluation(buildPayload(), state.uid), SUBMIT_TIMEOUT_MS);
    submitting = false;
    write('sessionStorage', DRAFT_KEY, null);
    if (already) renderAlreadyDone(triedBefore);
    else renderDone();
  } catch (err) {
    console.error('Evaluation could not be submitted:', err);
    submitting = false;
    btn.removeAttribute('aria-disabled');
    btn.classList.remove('is-busy');
    btn.textContent = label;
    back.disabled = false;
    root.querySelectorAll('.ev-link').forEach((b) => { b.disabled = false; });
    root.firstChild.removeAttribute('aria-busy');
    renderProgress();
    statusEl.textContent = '';
    fail.replaceChildren(el('p', { text: failMessage(err) }));
  }
}

// ---------- screens other than the form

function screen({ icon, title, lines, button, home = true }) {
  progressWrap.hidden = true;
  statusEl.textContent = '';
  const note = el('div', { class: 'ev-fail', id: 'evFail', role: 'alert' });
  root.replaceChildren(el('div', { class: 'ev-panel ev-end' },
    el('div', { class: 'ev-end-icon', text: icon, 'aria-hidden': 'true' }),
    el('h2', { id: 'evHeading', tabindex: '-1', text: title }),
    ...lines.map((text) => el('p', { text })),
    note,
    el('div', { class: 'ev-actions' },
      button && el('button', { type: 'button', class: 'ev-btn ev-btn-main', id: 'evAction', text: button.text, onclick: () => button.onclick(note) }),
      home && el('a', { class: `ev-btn ${button ? 'ev-btn-quiet' : 'ev-btn-main'}`, href: 'dashboard.html', text: 'Go to the Dashboard' }))));
  window.scrollTo(0, 0);
  document.getElementById('evHeading').focus({ preventScroll: true });
}

/** Adds the student's reward and says so under the thank-you. Safe to run again: it is only ever given once. */
async function giveReward() {
  const spot = root.querySelector('.ev-end .ev-actions');
  if (!spot) return;
  const note = el('div', { class: 'ev-reward', role: 'status' }, el('p', { text: 'Adding your reward…' }));
  spot.before(note);
  let result;
  try {
    result = await withTimeout(import('../core/firebase.js').then(claimReward), SUBMIT_TIMEOUT_MS);
  } catch (err) {
    console.error('The reward could not be added yet:', err);
    note.replaceChildren(el('p', { text: 'Your evaluation is saved, but your reward could not be added yet. It will be added the next time you open your dashboard.' }));
    return;
  }
  if (result === 'none') { note.remove(); return; }
  note.replaceChildren(
    el('strong', { text: result === 'claimed' ? `🎟️ +${REWARD_TICKETS} Tickets · ♻️ +${REWARD_PER_TYPE} Ember Shards` : '🎟️ Reward received' }),
    el('p', { text: result === 'claimed' ? `${REWARD_PER_TYPE} of each of the four kinds of tickets and ${REWARD_PER_TYPE} Ember Shards have been added, and you have earned a Certificate of Participation.` : `You already received your ${REWARD_TICKETS} tickets, ${REWARD_PER_TYPE} Ember Shards and your Certificate of Participation.` }),
    el('a', { class: 'ev-btn ev-btn-quiet', href: CERTIFICATE_URL, text: '📜 View my certificate' }));
}

function renderDone() {
  screen({ icon: '🕯️', title: 'Thank you!', lines: ['Your evaluation has been saved.'] });
  giveReward();
}

function renderAlreadyDone(afterRetry = false) {
  if (afterRetry) screen({ icon: '🕯️', title: 'Thank you!', lines: ['Your earlier attempt had gone through, so your evaluation is already saved. Changes made after that attempt are not included.'] });
  else screen({ icon: '🕯️', title: 'Already submitted', lines: ['This account has already submitted an evaluation. Each account can answer once.'] });
  giveReward();
}

function renderSignIn() {
  screen({
    icon: '🗝️', title: 'Sign in to begin', home: false,
    lines: ['Please sign in with your HCDC account, so that each person answers only once. Your name and email are not saved with your answers.'],
    button: { text: 'Sign in with Google', onclick: async (note) => {
      const btn = document.getElementById('evAction');
      if (btn.getAttribute('aria-disabled')) return;
      btn.setAttribute('aria-disabled', 'true');
      note.replaceChildren();
      try {
        await signInHcdc();
        start();
        return;
      } catch (err) {
        console.error('Evaluation sign-in failed:', err);
        btn.removeAttribute('aria-disabled');
        const text = err.code === 'wrong-account' ? 'Please use your @hcdc.edu.ph account.'
          : err.code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window. Allow pop-ups for this site, then try again.'
            : ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(err.code) ? 'The sign-in window was closed before finishing. Please try again.'
              : 'Sign-in did not work. Check your connection, then try again.';
        note.replaceChildren(el('p', { text }));
      }
    } }
  });
}

// ---------- start

async function start() {
  progressWrap.hidden = true;
  root.replaceChildren(el('p', { class: 'ev-loading', role: 'status', text: 'Loading the form…' }));
  let session;
  try {
    session = await withTimeout(checkSession(), SESSION_TIMEOUT_MS);
  } catch (err) {
    console.error('Evaluation could not start:', err);
    screen({ icon: '⚠️', title: 'The form could not be opened', lines: ['The portal could not be reached. Check your connection, then try again.'], button: { text: 'Try Again', onclick: start } });
    return;
  }
  if (session.state === 'closed') screen({ icon: '🕯️', title: 'The evaluation has closed', lines: ['Thank you for your interest. Answers are no longer being collected.'] });
  else if (session.state === 'signin') renderSignIn();
  else if (session.state === 'done') {
    const saved = read('sessionStorage', DRAFT_KEY);
    const afterRetry = !!saved && saved.uid === session.uid && saved.tried === true;
    write('sessionStorage', DRAFT_KEY, null);
    renderAlreadyDone(afterRetry);
  } else {
    student = session.student;
    state = loadState(session.uid);
    render({ focus: false });
  }
}

start();
