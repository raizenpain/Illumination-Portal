// ============================================
// USER EVALUATION FORM — the consent page (step 1).
//
// Every stored response carries the CONSENT_VERSION its writer agreed to,
// and firestore.rules refuses one without it. If the wording changes after
// anyone has answered, raise CONSENT_VERSION here and allow it in firestore.rules.
// ============================================

export const CONSENT_VERSION = 2; // 2 (2026-12-01): the writing rules below; every question required

export const CONSENT_SECTIONS = [
  ['What this study is about', 'You are invited to evaluate the HCDC Illumination Portal: how it works, how it supports learning, and whether it has helped your formation as a person and in faith.'],
  ['What you will do', 'You will rate statements about the portal and answer a few questions in your own words. Every question needs an answer, and “None” or “Not Applicable” is fine where it fits. It takes about 15 to 20 minutes, in one sitting. Each HCDC account can answer once.'],
  ['Your choice', 'Taking part is voluntary. You may decline, or stop at any time before you submit, without giving a reason. Your decision and your answers do not affect your grade, or the progress and achievements you have in the portal.'],
  ['Writing rules', 'You are free to criticize the portal honestly. The portal’s usual rules apply to the comments you write: no pasting, no AI-written text and no bad or forbidden words. A comment that breaks them must be reworded before you can continue. Your portal is not locked for it, and nothing is recorded.'],
  ['Thank-you reward', 'Students who submit the form receive 200 portal tickets (50 of each of the four kinds), 50 Ember Shards and a Certificate of Participation, once, whatever answers they give. If you decline or stop, you lose nothing you already have; you only do not receive this reward.'],
  ['Possible discomfort and benefit', 'Some statements are about personal topics such as your faith, your relationship with God and your moral life. You may choose “Not Applicable / Unable to Evaluate” for any of them. Your answers can help improve the portal for other students.'],
  ['Your privacy', 'Your name, email and student ID are not saved with your answers. A separate record notes only that your account has answered, so that no one answers twice. If you are a student, your portal record also shows that you received the reward, so your teachers can tell that you answered, but not what you answered. Your answers are confidential rather than fully anonymous: someone with full access to the database could possibly match the two. Please do not write names in your comments. Only the authorized teachers can read the answers.'],
  ['After you submit', 'Because your name is not attached, your answers usually cannot be found and removed after you submit them.'],
  ['Questions', 'For questions, contact Prof. Jornie Joy Hinay, Catechetical Studies Office.']
];

export const CONSENT_CHECKS = [
  { id: 'agree', text: 'I have read the information above, and I voluntarily agree to take part.' }
];
