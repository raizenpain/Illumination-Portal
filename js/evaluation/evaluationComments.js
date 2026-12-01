// ============================================
// USER EVALUATION FORM — the portal's writing rules, for the comment boxes
// (Jornie, 2026-12-01). The same checks as a season task (season.js), minus the cooldown:
// forbidden words (the coursework list, disguises included), keyboard
// mashing, text lifted from an AI assistant, AI-style writing.
//
// Left out on purpose:
//   - isOffTopic(): it wants the question's own words in the answer, so
//     honest feedback ("loading is slow") would be refused;
//   - the 30-day cooldown: the comment only has to be reworded;
//   - a minimum length: an answer is required, but “None” is one;
//   - recordMistake(): the consent page promises that answers don't affect
//     progress and achievements.
// ============================================

import { findBannedWord, looksLikeGibberish, looksLikeAssistantPaste, ASSISTANT_PASTE_MESSAGE, findAIWritingSigns, aiWritingMessage } from '../core/contentFilter.js';

/** What is wrong with a comment, as { message, word? }, or null. `word` is set for a forbidden word. */
export function commentProblem(text, previous = []) {
  const value = String(text || '').trim();
  if (!value) return null;
  const word = findBannedWord(value, { coursework: true });
  if (word) return { word, message: `Your comment contains a word that isn’t allowed here: “${word}”. Please reword that part and try again.` };
  // The mashing check only knows Latin letters, so an emoji-only comment is left alone.
  if (/[a-zA-Z]/.test(value) && looksLikeGibberish(value)) return { message: 'That doesn’t look like a real comment. Please write real words, or type “None”.' };
  if (looksLikeAssistantPaste(value)) return { message: ASSISTANT_PASTE_MESSAGE };
  const signs = findAIWritingSigns(value, { personal: true, previous });
  if (signs) return { message: aiWritingMessage(signs) };
  return null;
}
