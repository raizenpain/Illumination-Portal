// ============================================
// USER EVALUATION — the thank-you for a submitted form (students only):
// 200 tickets (50 of each of the four kinds), 50 Ember Shards and a
// certificate of participation. Set by Jornie on 2026-12-01.
//
// Claimed once, from the form's thank-you screen or, if that didn't work,
// on the next dashboard visit. Both write students/{email}:
//   tickets            +50 of each, Ember Shards (scrap_ticket) included
//   evaluationReward   true  (what certificates.js reads)
// firestore.rules (evaluationRewardHonest) allows that write once, with
// exactly these amounts, and only if the account's receipt exists. Keep
// the 50 in sync there.
//
// The record says only THAT the student answered. Nothing here ever
// touches the answers.
// ============================================

import { FORM_VERSION } from './evaluationQuestions.js';

export const REWARD_PER_TYPE = 50;
export const REWARD_TYPES = ['quiz_ticket', 'task_ticket', 'journal_ticket', 'recitation_ticket', 'scrap_ticket'];
export const REWARD_TICKETS = REWARD_PER_TYPE * (REWARD_TYPES.length - 1); // the four kinds, without the shards
export const CERTIFICATE_URL = 'season-completion.html?season=evaluation';

/** Has the signed-in account submitted the form? Costs one read. */
export async function hasSubmitted(fb) {
  const snap = await fb.getDoc(fb.doc(fb.db, 'evaluationReceipts', `${fb.auth.currentUser.uid}_v${FORM_VERSION}`));
  return snap.exists();
}

/** 'claimed' now, 'already' before, or 'none' (no student record, e.g. a teacher). Rejects if it can't be saved yet. */
export async function claimReward(fb) {
  const ref = fb.doc(fb.db, 'students', fb.auth.currentUser.email);
  let result = 'none';
  await fb.runTransaction(fb.db, async (tx) => {
    const snap = await tx.get(ref);
    result = 'none';
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.evaluationReward === true) { result = 'already'; return; }
    const update = { evaluationReward: true };
    for (const type of REWARD_TYPES) update[`tickets.${type}`] = ((data.tickets || {})[type] || 0) + REWARD_PER_TYPE;
    tx.update(ref, update);
    result = 'claimed';
  });
  return result;
}
