// ============================================
// EVALUATION RESULTS — SAMPLE DATA, for trying out the results page.
//
// Everything here is INVENTED. It says nothing about the portal or about
// any student. It is built in memory only when a teacher presses "Try with
// sample data", is never written to the database, is never mixed with real
// responses, and is labelled on screen and in every exported file.
// ============================================

import { CONSENT_VERSION } from './evaluationConsent.js';
import { FORM_VERSION, BACKGROUND } from './evaluationQuestions.js';
import { QUESTIONS, todayDay } from './evaluationStats.js';

const COMMENTS = {
  fb_helpful: ['[Sample] The quizzes.', '[Sample] The game chapters, they are fun.', '[Sample] Lingaw ang mga dula.', '[Sample] None'],
  fb_difficult: ['[Sample] Loading was slow on my phone.', '[Sample] Lisod ang exam.', '[Sample] I was confused by the menu.'],
  fb_technical: ['[Sample] The page froze once.', '[Sample] Text too small on the screen.'],
  fb_change: ['[Sample] Shorter waiting time.', '[Sample] More games, please.', '[Sample] Paspas unta ang loading.'],
  fb_life: ['[Sample] I pray more often.', '[Sample] I became more patient.'],
  fb_other: ['[Sample] Wala na.', '[Sample] I learned many Bible topics.']
};

const LEVELS = { usability: 3.9, game: 4.1, learning: 4.0, personal: 3.7, faith: 3.9, god: 3.5, human: 3.8, moral: 3.8, holistic: 3.6, technical: 3.1, satisfaction: 4.0 };

export function sampleResponses(count = 48) {
  let seed = 7; // fixed, so the sample is the same every time
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  return Array.from({ length: count }, (_, i) => {
    const r = { id: String(i + 1), formVersion: FORM_VERSION, consentVersion: CONSENT_VERSION, day: todayDay() - Math.floor(rnd() * 12), background: {}, ratings: {}, feedback: {} };
    for (const b of BACKGROUND) r.background[b.id] = pick(b.options)[0];
    // Each made-up person leans a little high or low, and each dimension has
    // a made-up level, so the analysis has something to find.
    const lean = (rnd() - 0.5) * 1.6;
    QUESTIONS.forEach((q, k) => {
      const rating = Math.round(LEVELS[q.section] + lean + ((k * 7) % 5 - 2) * 0.12 + (rnd() - 0.5) * 2.2);
      r.ratings[q.id] = q.na && rnd() < 0.15 ? null : Math.max(1, Math.min(5, rating));
    });
    for (const [k, list] of Object.entries(COMMENTS)) r.feedback[k] = rnd() < 0.6 ? pick(list) : '[Sample] None';
    return r;
  });
}
