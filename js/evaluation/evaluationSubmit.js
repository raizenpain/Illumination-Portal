// ============================================
// USER EVALUATION FORM — sign-in check and saving (Phase 2).
//
// One submission per HCDC account, saved to Firestore in one transaction:
//   evaluationReceipts/{uid}_v1   "this account has answered", nothing else
//   evaluationMeta/v1             { count }
//   evaluationResponses/{count}   the answers: no name, email, uid or time,
//                                 only the day
// All three are saved or none is. firestore.rules (USER EVALUATION) checks
// every value again and is what really enforces one per account; the
// checks here only give a clear message sooner.
//
// The receipt also makes trying again safe: if an answer did reach the
// database but the reply got lost, the next attempt finds the receipt
// instead of saving a second copy.
//
// firebase.js is imported on demand, so the page can still say what went
// wrong when Firebase can't be reached.
// ============================================

import { FORM_VERSION } from './evaluationQuestions.js';

// Mirrored in firestore.rules (evaluationOpen). Closes with the portal.
export const EVALUATION_CLOSES_AT = '2026-12-21T00:00:00+08:00';
const CLOSE_MS = new Date(EVALUATION_CLOSES_AT).getTime();

const HCDC_EMAIL = /^[^@\s]+@hcdc\.edu\.ph$/i;
/** How long to keep queueing behind other people's submissions. Shorter than SUBMIT_TIMEOUT_MS in evaluation.js. */
const QUEUE_MS = 75000;

const firebase = () => import('../core/firebase.js');
const coded = (code) => Object.assign(new Error(code), { code });
const isClosed = () => Date.now() >= CLOSE_MS;
const receiptOf = (fb, uid) => fb.doc(fb.db, 'evaluationReceipts', `${uid}_v${FORM_VERSION}`);
/** The calendar day in Philippine time, as giftDayNow() in firestore.rules. */
const today = () => Math.floor((Date.now() + 8 * 60 * 60 * 1000) / 86400000);

async function currentUser(fb) {
  await fb.auth.authStateReady();
  const user = fb.auth.currentUser;
  return user && HCDC_EMAIL.test(user.email || '') ? user : null;
}

/** { state: 'closed' | 'signin' | 'done' | 'ready', uid, student }. `student` is their own record, or null. Rejects if it can't be checked. */
export async function checkSession() {
  if (isClosed()) return { state: 'closed' };
  const fb = await firebase();
  const user = await currentUser(fb);
  if (!user) return { state: 'signin' };
  const [receipt, record] = await Promise.all([fb.getDoc(receiptOf(fb, user.uid)), fb.getDoc(fb.doc(fb.db, 'students', user.email))]);
  return { state: receipt.exists() ? 'done' : 'ready', uid: user.uid, student: record.exists() ? record.data() : null };
}

/** Opens Google sign-in. Rejects with code 'wrong-account', or Firebase's own code. */
export async function signInHcdc() {
  const fb = await firebase();
  const { user } = await fb.signInWithPopup(fb.auth, fb.provider);
  if (!HCDC_EMAIL.test(user.email || '')) {
    await fb.signOut(fb.auth);
    throw coded('wrong-account');
  }
}

/**
 * Saves the form for the account that started it (`uid`).
 * Resolves to { already }: true if this account's answers were there before.
 * Rejects with code 'closed', 'offline', 'signin', 'account-changed',
 * 'busy', or Firebase's own code.
 */
export async function submitEvaluation(payload, uid) {
  if (isClosed()) throw coded('closed');
  if (navigator.onLine === false) throw coded('offline');
  const fb = await firebase();
  const user = await currentUser(fb);
  if (!user) throw coded('signin');
  if (user.uid !== uid) throw coded('account-changed');
  const receiptRef = receiptOf(fb, uid);
  const metaRef = fb.doc(fb.db, 'evaluationMeta', `v${FORM_VERSION}`);

  const started = Date.now();
  let refusals = 0; // in a row, with nobody else submitting
  let spread = 1500; // ms; grows, so a big crowd thins itself out
  for (;;) {
    let seen = null; // the count this attempt was based on
    try {
      // Read outside the transaction on purpose: reading the counter inside
      // it made a whole class submitting at once lock each other out. The
      // rules re-check both at the moment of saving, so nothing is lost.
      const [receipt, meta] = await Promise.all([fb.getDoc(receiptRef), fb.getDoc(metaRef)]);
      if (receipt.exists()) return { already: true };
      seen = meta.exists() ? meta.data().count : 0;
      const count = seen + 1;
      // A transaction rather than a batch: it never waits in an offline queue.
      await fb.runTransaction(fb.db, async (tx) => {
        tx.set(fb.doc(fb.db, 'evaluationResponses', String(count)), { ...payload, day: today() });
        tx.set(metaRef, { count });
        tx.set(receiptRef, { submitted: true });
      }, { maxAttempts: 1 });
      return { already: false };
    } catch (err) {
      // Two people submitting in the same instant want the same number.
      // The one who loses is refused ("permission-denied", since the count
      // no longer fits) and only needs to queue again. If the count has NOT
      // moved, it is a real refusal: one more try, then say so.
      if (!['permission-denied', 'aborted', 'failed-precondition', 'already-exists'].includes(err.code)) throw err;
      if (Date.now() - started > QUEUE_MS) throw coded('busy');
      if (err.code === 'permission-denied' && seen !== null) {
        const meta = await fb.getDoc(metaRef);
        const moved = (meta.exists() ? meta.data().count : 0) !== seen;
        refusals = moved ? 0 : refusals + 1;
        if (refusals >= 2) throw err;
      }
      await new Promise((r) => setTimeout(r, 200 + Math.random() * spread));
      spread = Math.min(spread * 1.6, 12000);
    }
  }
}
