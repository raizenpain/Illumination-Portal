// ============================================
// USER EVALUATION — the dashboard's invitation popup (Jornie, 2026-12-01).
//
// Shown on every visit, right after the patch notes, until the student has
// submitted the form. It stops when:
//   - they have submitted (their receipt exists; after the reward is
//     claimed not even that is read);
//   - they chose "I do not want to take part" on the consent page, on this
//     device: the study is voluntary, so a no is respected. The link in
//     the footer stays;
//   - the evaluation has closed.
// A student who submitted but hasn't got the reward yet (the save failed)
// gets it here instead, with a thank-you popup.
//
// All CSS is injected from here (own .evp-* classes).
// ============================================

import * as fb from '../core/firebase.js';
import { DECLINED_KEY } from './evaluationDeclined.js';
import { EVALUATION_CLOSES_AT } from './evaluationSubmit.js';
import { REWARD_TICKETS, REWARD_PER_TYPE, REWARD_TYPES, CERTIFICATE_URL, hasSubmitted, claimReward } from './evaluationReward.js';

const CSS = `
@keyframes evpFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes evpRise { from { opacity: 0; transform: translateY(18px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes evpGlow { 0%, 100% { box-shadow: 0 0 14px rgba(251,191,36,.25); } 50% { box-shadow: 0 0 30px rgba(251,191,36,.55); } }
.evp-overlay { position: fixed; inset: 0; z-index: 10300; display: flex; align-items: center; justify-content: center; padding: 14px; box-sizing: border-box; background: radial-gradient(ellipse at 50% 0%, rgba(86,178,187,.22), transparent 55%), rgba(4,7,18,.93); font-family: 'Segoe UI', system-ui, sans-serif; animation: evpFade .35s ease; }
.evp-card { display: flex; flex-direction: column; width: min(540px, 100%); max-height: calc(100vh - 28px); max-height: calc(100dvh - 28px); overflow: hidden; box-sizing: border-box; text-align: center; color: #D7E3F0; background: radial-gradient(ellipse at 50% 0%, rgba(251,191,36,.16), transparent 55%), linear-gradient(170deg, #1D2233 0%, #0A0F22 100%); border: 1px solid rgba(251,191,36,.6); border-radius: 20px; box-shadow: 0 30px 80px rgba(0,0,0,.8), inset 0 0 50px rgba(0,0,0,.4); animation: evpRise .45s cubic-bezier(.2,.9,.3,1.1); }
.evp-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 26px 26px 8px; scrollbar-width: thin; scrollbar-color: #C9923A transparent; }
.evp-icon { font-size: 50px; line-height: 1; margin-bottom: 10px; }
.evp-kicker { margin: 0 0 6px; font: 700 12px 'Cinzel', Georgia, serif; letter-spacing: 3px; text-transform: uppercase; color: #9FDDE3; }
.evp-card h2 { margin: 0 0 12px; font: 700 27px/1.2 'Cinzel', Georgia, serif; color: #FFE2A8; text-wrap: balance; }
.evp-card h2:focus { outline: none; }
.evp-text { margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #D7E3F0; }
.evp-reward { margin: 0 0 16px; padding: 16px 14px; border: 1.5px solid #FBBF24; border-radius: 14px; background: linear-gradient(180deg, rgba(251,191,36,.2), rgba(251,191,36,.06)); animation: evpGlow 2.6s ease-in-out infinite; }
.evp-reward strong { display: block; font: 700 25px/1.25 'Cinzel', Georgia, serif; color: #FFE9B0; }
.evp-reward .evp-shards { margin-top: 8px; font-size: 19px; }
.evp-reward span { display: block; margin-top: 4px; font-size: 14px; color: #F3E3BD; }
.evp-reward .evp-plus { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(251,191,36,.35); font-size: 15px; font-weight: 700; color: #FFE9B0; }
.evp-note { margin: 0 0 14px; font-size: 13.5px; line-height: 1.55; color: #B7C3D9; }
.evp-foot { flex: none; display: flex; flex-direction: column; gap: 10px; padding: 12px 26px 22px; }
.evp-card .evp-btn, .evp-card .evp-btn:hover { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 50px; margin: 0; padding: 10px 18px; box-sizing: border-box; border: 1.5px solid #FBBF24; border-radius: 12px; background: #FBBF24; color: #1D2233; font: 700 16px 'Cinzel', Georgia, serif; text-decoration: none; cursor: pointer; }
.evp-card .evp-btn:hover { background: #FFD45A; }
.evp-card .evp-later, .evp-card .evp-later:hover { min-height: 44px; border-color: rgba(127,212,220,.5); background: transparent; color: #D7E3F0; font-size: 14px; }
.evp-card .evp-later:hover { background: rgba(86,178,187,.18); }
.evp-card .evp-btn:focus-visible { outline: 3px solid #7FD4DC; outline-offset: 2px; }
@media (max-width: 480px) { .evp-scroll { padding: 20px 18px 6px; } .evp-foot { padding: 10px 18px 16px; } .evp-card h2 { font-size: 23px; } .evp-icon { font-size: 40px; } .evp-reward strong { font-size: 21px; } .evp-reward .evp-shards { font-size: 17px; } }
/* A phone held sideways: buttons side by side, so the reward stays in view. */
@media (max-height: 480px) {
  .evp-card { width: min(640px, 100%); }
  .evp-scroll { padding: 14px 20px 4px; }
  .evp-icon, .evp-kicker { display: none; }
  .evp-card h2 { margin-bottom: 6px; font-size: 20px; }
  .evp-text { margin-bottom: 8px; font-size: 14px; line-height: 1.45; }
  .evp-reward { margin-bottom: 8px; padding: 8px 12px; }
  .evp-reward strong { font-size: 18px; }
  .evp-reward .evp-shards { margin-top: 2px; font-size: 16px; }
  .evp-reward .evp-plus { margin-top: 4px; padding-top: 4px; }
  .evp-foot { flex-direction: row; padding: 8px 20px 12px; }
  .evp-card .evp-btn, .evp-card .evp-btn:hover, .evp-card .evp-later, .evp-card .evp-later:hover { min-height: 44px; padding: 6px 10px; font-size: 14px; }
}
/* Very short (a browser zoomed far in): the whole card scrolls. */
@media (max-height: 300px) { .evp-card { display: block; overflow-y: auto; } .evp-scroll { overflow: visible; } }
@media (prefers-reduced-motion: reduce) { .evp-overlay, .evp-card, .evp-reward { animation: none; } }
`;

function el(tag, cls, text, ...children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  node.append(...children);
  return node;
}

/** Resolves when the popup is closed. `go` is a link that leaves the page. */
function open({ icon, kicker, title, body, go, close }) {
  return new Promise((resolve) => {
    if (!document.getElementById('evpStyles')) {
      const style = el('style', '', CSS);
      style.id = 'evpStyles';
      document.head.append(style);
    }
    const before = document.activeElement;
    const heading = el('h2', '', title);
    heading.id = 'evpHeading';
    heading.tabIndex = -1;
    const iconEl = el('div', 'evp-icon', icon);
    iconEl.setAttribute('aria-hidden', 'true');
    const link = el('a', 'evp-btn', go.text);
    link.href = go.href;
    const later = el('button', 'evp-btn evp-later', close);
    later.type = 'button';
    const card = el('div', 'evp-card', '', el('div', 'evp-scroll', '', iconEl, el('p', 'evp-kicker', kicker), heading, ...body), el('div', 'evp-foot', '', link, later));
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'evpHeading');
    const overlay = el('div', 'evp-overlay', '', card);

    const done = () => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (before && before.focus) before.focus({ preventScroll: true });
      resolve();
    };
    // Tab stays inside the popup; Escape is "later".
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); done(); } else if (e.key === 'Tab') {
        const stops = [link, later];
        const at = stops.indexOf(document.activeElement);
        e.preventDefault();
        stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      }
    };
    later.onclick = done;
    document.addEventListener('keydown', onKey, true);
    document.body.append(overlay);
    heading.focus({ preventScroll: true });
  });
}

function rewardBox(prefix = '') {
  return el('div', 'evp-reward', '',
    el('strong', '', `🎟️ ${prefix}${REWARD_TICKETS} Tickets`),
    el('span', '', `${REWARD_PER_TYPE} of each of the four kinds`),
    el('strong', 'evp-shards', `♻️ ${prefix}${REWARD_PER_TYPE} Ember Shards`),
    el('span', 'evp-plus', '📜 A Certificate of Participation'));
}

/**
 * onReward() runs when the reward was added to `data` here, so the
 * dashboard can redraw the wallet and the certificate shelf.
 */
export async function maybeShowEvaluationPopup({ email, data, isAdmin = false, onReward = () => {} }) {
  if (data && data.evaluationReward === true) return;
  await fb.auth.authStateReady();
  const user = fb.auth.currentUser;
  // The popup acts for the account Firebase knows, so both must agree.
  if (!user || !email || String(user.email).toLowerCase() !== email.toLowerCase()) return;

  if (await hasSubmitted(fb)) {
    if (isAdmin) return; // teachers have no student record to reward
    let result;
    try {
      result = await claimReward(fb);
    } catch (err) {
      console.error('The evaluation reward could not be saved yet:', err);
      return; // tried again on the next visit
    }
    if (result !== 'claimed') return;
    data.evaluationReward = true;
    data.tickets = { ...(data.tickets || {}) };
    for (const type of REWARD_TYPES) data.tickets[type] = (data.tickets[type] || 0) + REWARD_PER_TYPE;
    onReward();
    await open({
      icon: '🕯️', kicker: 'Evaluation submitted', title: 'Thank you for your voice!',
      body: [el('p', 'evp-text', 'Your reward for taking the evaluation has been added.'), rewardBox('+')],
      go: { text: 'View my certificate', href: CERTIFICATE_URL }, close: 'Continue'
    });
    return;
  }

  if (Date.now() >= new Date(EVALUATION_CLOSES_AT).getTime()) return;
  try { if (localStorage.getItem(DECLINED_KEY) === user.uid) return; } catch (_) { /* show it */ }
  await open({
    icon: '🪶', kicker: 'Portal evaluation', title: 'Your Voice Lights the Way',
    body: [
      el('p', 'evp-text', 'Help us improve the Illumination Portal. Tell us about your experience and your formation in an evaluation of about 15 to 20 minutes.'),
      rewardBox(),
      el('p', 'evp-note', `The reward is the same whatever answers you give. Taking part is voluntary, and your name is not saved with your answers. Open until December 20, 2026, 11:59 PM.${isAdmin ? ' (Rewards are for students only.)' : ''}`)
    ],
    go: { text: 'Take the Evaluation', href: 'evaluation.html' }, close: 'Maybe later'
  });
}
