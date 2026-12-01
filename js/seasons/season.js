import { db, doc, getDoc, updateDoc, increment, arrayUnion } from '../core/firebase.js';
import { requireLogin } from '../core/auth.js';
import { SEASON_CONTENT, mergeSeasonContent } from './seasonContent.js';
import { CHAPTER_LESSONS } from './chapterLessons.js';
import { ADMIN_EMAILS } from '../core/admins.js';
import { logActivity } from '../core/activity.js';
import { taskBadgeId, chapterBadgeId, seasonBadgeId } from './seasonBadges.js';
import { findBannedWord, looksLikeGibberish, isOffTopic, looksLikeAssistantPaste, ASSISTANT_PASTE_MESSAGE, findAIWritingSigns, aiWritingMessage, earlierWriting } from '../core/contentFilter.js';
import { startCooldown } from '../core/cooldown.js';
import { getRankProgress, getSeasonStars, RANK_TIERS, starIndexOfChapter } from '../core/rank.js';
import { ensureRankPopup, openRankPopup, renderStarPopup, renderRankPopup, renderChampionPopup, renderNoticePopup } from '../core/rankPopup.js';
import { TICKET_INFO } from '../dashboard/ticketTrader.js';
import { legendaryExamOpen, runLegendaryGate } from '../dashboard/legendaryCountdown.js';
import { blockPasteInto } from '../core/noCopyPaste.js';
import { pendingRevisions, isRevisionPending, isSameAnswer, pendingReflectionRevisions, revisionReason, reasonsText, wordCount, wordsToGo, minWordsText, MIN_WORDS, seasonsSealed } from './revisionNotice.js';

const { email, name } = requireLogin();
const isSeasonPreviewAdmin = ADMIN_EMAILS.includes(email);

const params = new URLSearchParams(window.location.search);
const seasonId = params.get('season');

const NODE_TYPE_ICON = { quiz: '📝', task: '🎯', journal: '📖', recitation: '🗣️', identification: '🔍', game: '⚔️' };
const NODE_TYPE_HEADING_ICON = { quiz: '📝', task: '🎯', journal: '📖', recitation: '🗣️', identification: '🔍', game: '⚔️' };

const seasonShell = document.getElementById('seasonShell');
const seasonNameEl = document.getElementById('seasonName');
const seasonSubtitleEl = document.getElementById('seasonSubtitle');
const seasonModuleLabel = document.getElementById('seasonModuleLabel');
const ticketBar = document.getElementById('ticketBar');
const chapterTitleEl = document.getElementById('chapterTitle');
const chapterBasedOnEl = document.getElementById('chapterBasedOn');
const chapterProgressEl = document.getElementById('chapterProgress');
const seasonPathEl = document.getElementById('seasonPath');
const prevChapterBtn = document.getElementById('prevChapterBtn');
const nextChapterBtn = document.getElementById('nextChapterBtn');

const nodeModal = document.getElementById('nodeModal');
const nodeModalBox = document.getElementById('nodeModalBox');

let studentData = {};
let content = null;
let chapterIndex = 0;

if (!seasonId || !SEASON_CONTENT[seasonId]) {
  window.location.href = 'dashboard.html';
} else {
  init();
}

async function init() {
  const studentRef = doc(db, 'students', email);
  const snap = await getDoc(studentRef);
  studentData = snap.exists() ? snap.data() : {};

  // Gate checks use the JS defaults (not admin overrides) so entering a
  // season never requires an extra fetch of the PRIOR season's override
  // doc. Fine while overrides are rare/empty (M4 hasn't shipped yet);
  // if an admin later removes/adds nodes in a prior season, revisit this.
  if (!isSeasonUnlocked(seasonId, studentData)) {
    window.location.href = 'dashboard.html';
    return;
  }

  // Finished the whole portal: the seasons are sealed (revisionNotice.js).
  if (!isSeasonPreviewAdmin && seasonsSealed(studentData)) {
    window.location.href = 'dashboard.html';
    return;
  }

  // A reflection sent back by the teacher closes every season until it
  // is rewritten, which happens on the dashboard (see revisionNotice.js).
  if (!isSeasonPreviewAdmin && pendingReflectionRevisions(studentData).length) {
    window.location.href = 'dashboard.html';
    return;
  }

  const overrideSnap = await getDoc(doc(db, 'settings', `seasonContent_${seasonId}`));
  const override = overrideSnap.exists() ? overrideSnap.data() : null;
  content = mergeSeasonContent(seasonId, override);

  seasonShell.dataset.theme = content.theme;
  seasonNameEl.textContent = content.seasonName;
  seasonSubtitleEl.textContent = content.subtitle;
  seasonModuleLabel.textContent = content.moduleAlignment;

  // Resume at the first chapter that isn't fully complete yet.
  chapterIndex = content.chapters.findIndex((ch) => !isChapterComplete(ch, studentData));
  if (chapterIndex === -1) chapterIndex = content.chapters.length - 1;

  renderChapter();
  announceRevisions();

  prevChapterBtn.onclick = () => {
    if (chapterIndex > 0) { chapterIndex--; renderChapter(); }
  };
  nextChapterBtn.onclick = () => {
    if (chapterIndex < content.chapters.length - 1) { chapterIndex++; renderChapter(); }
  };
}

// ================================
// GATING / COMPLETION (derived, nothing stored redundantly —
// mirrors the existing isPrelimSeasonDone() pattern in rank.js)
// ================================

function isSeasonUnlocked(id, data) {
  if (isSeasonPreviewAdmin) return true; // Dungeon Master accounts can preview any season for testing
  if (id === 'midterm') return !!data.midtermUnlocked;
  if (id === 'semifinal') return isSeasonComplete('midterm', data) && !!data.semifinalUnlocked;
  if (id === 'final') return isSeasonComplete('semifinal', data) && !!data.finalUnlocked;
  return false;
}

function isSeasonComplete(id, data) {
  const seasonDefaults = SEASON_CONTENT[id];
  if (!seasonDefaults) return false;
  return seasonDefaults.chapters.every((ch) => isChapterComplete(ch, data));
}

function isChapterComplete(chapter, data) {
  const completed = data.completedNodes || {};
  return chapter.nodes.every((n) => !!completed[n.nodeId]);
}

// ================================
// RENDERING
// ================================

function renderChapter() {
  const chapter = content.chapters[chapterIndex];
  chapterTitleEl.textContent = chapter.chapterTitle;
  chapterBasedOnEl.textContent = chapter.basedOn;
  chapterProgressEl.textContent = `Chapter ${chapterIndex + 1} of ${content.chapters.length}`;

  prevChapterBtn.disabled = chapterIndex === 0;
  nextChapterBtn.disabled = chapterIndex === content.chapters.length - 1;

  // Chapters before this one must be fully done for THIS chapter's nodes
  // to be interactive — chapters themselves are always freely browsable
  // for preview (per the spec's "preview or advance" language), only the
  // nodes inside a not-yet-reached chapter render locked.
  const priorChaptersComplete = content.chapters
    .slice(0, chapterIndex)
    .every((ch) => isChapterComplete(ch, studentData));

  // The Final Exam stays locked until the Legendary Key is turned
  // (legendaryCountdown.js), however the student got to this chapter.
  const examLocked = seasonId === 'final' && chapterIndex === content.chapters.length - 1 &&
    !isSeasonPreviewAdmin && priorChaptersComplete && !isChapterComplete(chapter, studentData) &&
    !legendaryExamOpen(email, studentData);
  if (examLocked) runLegendaryGate().catch((err) => console.error('Legendary countdown failed to open:', err));

  const completedNodes = studentData.completedNodes || {};

  seasonPathEl.innerHTML = '';

  chapter.nodes.forEach((node, i) => {
    const completed = !!completedNodes[node.nodeId];
    const priorNodeDone = i === 0 || !!completedNodes[chapter.nodes[i - 1].nodeId];
    const available = !completed && priorChaptersComplete && priorNodeDone && !examLocked;
    const state = completed ? 'completed' : available ? 'available' : 'locked';

    const nodeEl = document.createElement('button');
    nodeEl.type = 'button';
    nodeEl.className = `path-node state-${state}`;
    nodeEl.disabled = state !== 'available';

    // Sent back by the teacher to be rewritten (see revisionNotice.js).
    const toRevise = state === 'available' && isRevisionPending(studentData, node.nodeId);
    const icon = completed ? '🚩' : state === 'locked' ? '🔒' : toRevise ? '✏️' : NODE_TYPE_ICON[node.type];
    nodeEl.innerHTML = `
      <span class="path-node-icon">${icon}</span>
      <span class="path-node-label">${toRevise ? 'Revise: ' : ''}${node.title}</span>
    `;

    if (state === 'available') {
      nodeEl.onclick = () => openNodeModal(node);
    }

    seasonPathEl.appendChild(nodeEl);

    if (i < chapter.nodes.length - 1) {
      const connector = document.createElement('div');
      connector.className = `path-connector${completed ? ' is-lit' : ''}`;
      seasonPathEl.appendChild(connector);
    }
  });

  renderTicketBar(chapter);
}

function renderTicketBar(chapter) {
  const completedNodes = studentData.completedNodes || {};
  const required = {};
  const current = {};

  Object.keys(TICKET_INFO).forEach((key) => { required[key] = 0; current[key] = 0; });

  const add = (into, rewards) => Object.entries(rewards).forEach(([k, n]) => { into[k] = (into[k] || 0) + n; });
  chapter.nodes.forEach((node) => {
    const rewards = nodeTicketRewards(node, chapter);
    add(required, rewards);
    if (completedNodes[node.nodeId]) add(current, rewards);
  });
  const bonus = chapterBonusFor(chapter);
  add(required, bonus);
  if (isChapterComplete(chapter, studentData)) add(current, bonus);

  const scrapTotal = (studentData.tickets && studentData.tickets.scrap_ticket) || 0;

  ticketBar.innerHTML = '';

  Object.entries(TICKET_INFO).forEach(([key, info]) => {
    const slot = document.createElement('div');
    slot.className = 'ticket-slot';
    const countText = key === 'scrap_ticket' ? `${scrapTotal}` : `${current[key]}/${required[key]}`;
    slot.innerHTML = `
      <span class="ticket-slot-icon">${info.icon}</span>
      <span class="ticket-slot-count">${countText}</span>
    `;
    slot.title = info.label;
    ticketBar.appendChild(slot);
  });
}

// ================================
// NODE MODAL — one modal, content swapped per node type
// ================================

// A game node (the Semifinal boss battle, the Final Season's Red Sea
// crossing, Sinai ascent, David's duel, the Temple wall, the siege of Jerusalem and Nehemiah's night ride) runs full-screen instead of the modal, and is completed only
// by winning. Loaded on demand so no one downloads a game they can't play.
const GAME_MODULES = {
  shadowBoss: () => import('../games/shadowBoss.js').then((m) => m.playShadowBoss),
  redSea: () => import('../games/redSea.js').then((m) => m.playRedSea),
  sinaiAscent: () => import('../games/sinaiAscent.js').then((m) => m.playSinaiAscent),
  davidGoliath: () => import('../games/davidGoliath.js').then((m) => m.playDavidGoliath),
  templeBuilder: () => import('../games/templeBuilder.js').then((m) => m.playTempleBuilder),
  jerusalemSiege: () => import('../games/jerusalemSiege.js').then((m) => m.playJerusalemSiege),
  nightRide: () => import('../games/nightRide.js').then((m) => m.playNightRide)
};
let gameRunning = false;

// The chapter a task belongs to. Not content.chapters[chapterIndex]: that
// is only the chapter on screen, which the arrows can change while a game
// is loading (a Red Sea win was credited to the chapter before it).
const chapterOfNode = (node) => content.chapters.find((ch) => ch.nodes.some((n) => n.nodeId === node.nodeId)) || content.chapters[chapterIndex];

async function playGameNode(node) {
  if (gameRunning) return;
  gameRunning = true;
  try {
    const chapter = chapterOfNode(node);
    const total = { ...nodeTicketRewards(node, chapter) };
    Object.entries(chapterBonusFor(chapter)).forEach(([k, n]) => { total[k] = (total[k] || 0) + n; });
    const rewards = ALL_TICKET_TYPES.filter((t) => total[t]).map((t) => `${TICKET_INFO[t].icon} +${total[t]} ${TICKET_INFO[t].label}`);
    const loader = GAME_MODULES[node.game];
    if (!loader) throw new Error(`Unknown game: ${node.game}`);
    const play = await loader();
    const result = await play({ rewards });
    if (result === 'win') await awardNode(node);
  } catch (err) {
    console.error('Game node failed:', err);
    alert('The battle could not be saved. Please check your connection and try again.');
  } finally {
    gameRunning = false;
  }
}

function openNodeModal(node) {
  if (node.type === 'game') { playGameNode(node); return; }
  nodeModal.classList.remove('hidden');

  if (node.type === 'quiz' || node.type === 'identification') renderQuizModal(node);
  else if (['journal', 'recitation', 'task'].includes(node.type)) renderTextModal(node, { minWords: MIN_WORDS.season });
}

function closeNodeModal() {
  nodeModal.classList.add('hidden');
  nodeModalBox.innerHTML = '';
}

function modalCloseButtonHtml() {
  return `<button class="back-btn" id="nodeModalCloseBtn">Close</button>`;
}

function wireCloseButton() {
  const btn = document.getElementById('nodeModalCloseBtn');
  if (btn) btn.onclick = closeNodeModal;
}

// --- Quiz ---

function quizCooldownKey(node) {
  return `season_quiz_cooldown_${node.nodeId}_${email}`;
}

function isQuizOnCooldown(node) {
  const end = parseInt(localStorage.getItem(quizCooldownKey(node)) || '0');
  return end > Date.now();
}

// A quiz still needs every answer right, but after a wrong submit the
// student is shown which questions to fix (Jornie, 2026-11-27: students
// were stuck, since one wrong answer out of ten looked exactly like ten
// and the retry came back reshuffled). The attempt is kept on this
// device -- the order it was shown in, the answers given, the positions
// that were wrong -- so the retry comes back in the same order with the
// right answers still ticked and the wrong ones marked. Cleared on a pass.
function quizRetryKey(node) {
  return `season_quiz_retry_${node.nodeId}_${email}`;
}

/** The saved attempt for this quiz, or null if there is none or it no
 *  longer fits the quiz (e.g. its questions were edited since). */
function loadQuizRetry(node) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(quizRetryKey(node)) || 'null'); } catch (e) { return null; }
  const qs = node.questions || [];
  const isPerm = (arr, n) => Array.isArray(arr) && arr.length === n && new Set(arr).size === n && arr.every((i) => Number.isInteger(i) && i >= 0 && i < n);
  if (!saved || !isPerm(saved.qOrder, qs.length) || !Array.isArray(saved.choiceOrders) || !Array.isArray(saved.wrong)) return null;
  const choicesFit = saved.qOrder.every((qi, pos) => isPerm(saved.choiceOrders[pos], qs[qi].choices.length));
  return choicesFit ? saved : null;
}

function saveQuizRetry(node, attempt) {
  try { localStorage.setItem(quizRetryKey(node), JSON.stringify(attempt)); } catch (e) { /* storage blocked: the retry just reshuffles */ }
}

function clearQuizRetry(node) {
  try { localStorage.removeItem(quizRetryKey(node)); } catch (e) { /* nothing to clear */ }
}

const listNumbers = (nums) => nums.length <= 1 ? `${nums[0]}` : `${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;

// Fisher-Yates — used to reshuffle question order on every render, so
// two students (or the same student retrying after a cooldown) don't
// see item 1 land on the same question, discouraging "the answer to
// number 3 is B" answer-sharing.
function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Feeds the "no mistakes" leaderboard filter (see leaderboard.js) — a
// running count on the student's own record, never reset, never shown
// to the student directly. Fire-and-forget: a failed write here should
// never block the retry/cooldown flow the student is actually waiting on.
function recordMistake() {
  updateDoc(doc(db, 'students', email), { mistakeCount: increment(1) })
    .catch((err) => console.error('Failed to record mistake:', err));
}

function renderQuizModal(node) {
  if (isQuizOnCooldown(node)) {
    renderQuizCooldown(node);
    return;
  }

  // A shuffled-order copy, not node.questions directly — awardNode()
  // and the cooldown helpers only ever read nodeId/ticketReward/type/
  // title, so this shallow copy flows through them safely. Question
  // order was already shuffled here; each question's own CHOICE order
  // was not, so the correct answer always sat in the same position for
  // a given question regardless of question order -- easy to memorize
  // by position alone without reading the question. Now shuffles each
  // question's choices too, remapping correctIndex to wherever the
  // originally-correct choice landed, so handleQuizSubmit's grading
  // (which just compares against q.correctIndex) keeps working
  // unchanged against the new positions.
  //
  // A retry after a wrong submit reuses the saved layout instead (see
  // quizRetryKey), so the student can fix just the marked questions.
  const source = node.source || node;
  const retry = loadQuizRetry(source);
  const qOrder = retry ? retry.qOrder : shuffleArray(source.questions.map((_, i) => i));
  const choiceOrders = retry ? retry.choiceOrders : qOrder.map((qi) => shuffleArray(source.questions[qi].choices.map((_, i) => i)));
  const displayNode = {
    ...source,
    source,
    layout: { qOrder, choiceOrders },
    questions: qOrder.map((qi, pos) => {
      const q = source.questions[qi];
      const order = choiceOrders[pos];
      return { ...q, choices: order.map((i) => q.choices[i]), correctIndex: order.indexOf(q.correctIndex) };
    })
  };
  const wrongSet = new Set(retry ? retry.wrong : []);
  const keptAnswers = (retry && retry.answers) || {};
  const retryNote = retry
    ? `<p class="quiz-retry-note">✏️ <strong>${source.questions.length - wrongSet.size} of ${source.questions.length} correct.</strong> Your correct answers are kept. Fix the ${wrongSet.size === 1 ? 'question' : `${wrongSet.size} questions`} marked ✗, then submit again.</p>`
    : '';

  nodeModalBox.innerHTML = `
    <h2>${NODE_TYPE_HEADING_ICON[node.type]} ${node.title}</h2>
    <p class="reflection-hint">${node.prompt}</p>
    ${retryNote}
    <div id="seasonQuizContainer"></div>
    <p id="seasonQuizStatus" class="puzzle-status"></p>
    <div class="reflection-modal-actions">
      ${modalCloseButtonHtml()}
    </div>
  `;
  wireCloseButton();

  const quizContainer = document.getElementById('seasonQuizContainer');
  const statusEl = document.getElementById('seasonQuizStatus');

  displayNode.questions.forEach((q, index) => {
    const qDiv = document.createElement('div');
    const isWrong = wrongSet.has(index);
    const isKept = !!retry && !isWrong && Number.isInteger(keptAnswers[index]);
    qDiv.className = `quiz-question${isWrong ? ' quiz-question--wrong' : isKept ? ' quiz-question--right' : ''}`;

    const qText = document.createElement('div');
    qText.className = 'quiz-question-text';
    qText.textContent = `${index + 1}. ${q.text}`;
    if (isWrong || isKept) {
      const mark = document.createElement('span');
      mark.className = 'quiz-mark';
      mark.textContent = isWrong ? '✗ Fix this' : '✓';
      qText.appendChild(mark);
    }
    qDiv.appendChild(qText);

    const optionsDiv = document.createElement('div');
    optionsDiv.className = 'quiz-options';

    q.choices.forEach((choice, choiceIndex) => {
      const label = document.createElement('label');
      label.className = 'quiz-option';

      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = `season-question-${index}`;
      radio.value = choiceIndex;
      if (isKept && keptAnswers[index] === choiceIndex) radio.checked = true;

      label.appendChild(radio);
      label.append(choice);
      optionsDiv.appendChild(label);
    });

    qDiv.appendChild(optionsDiv);
    quizContainer.appendChild(qDiv);
  });

  const submitBtn = document.createElement('button');
  submitBtn.className = 'submit-quiz-btn';
  submitBtn.textContent = 'Submit Answers';
  submitBtn.onclick = () => handleQuizSubmit(displayNode, statusEl, submitBtn);
  quizContainer.appendChild(submitBtn);
}

async function handleQuizSubmit(node, statusEl, submitBtn) {
  if (submitBtn.disabled) return;

  if (node.questions.length === 0) {
    statusEl.textContent = 'This quiz has no questions yet — please let your teacher know.';
    return;
  }

  let allAnswered = true;
  const answers = {};
  const wrong = [];

  node.questions.forEach((q, index) => {
    const selected = document.querySelector(`input[name="season-question-${index}"]:checked`);
    if (!selected) { allAnswered = false; return; }
    const choice = parseInt(selected.value);
    answers[index] = choice;
    if (choice !== q.correctIndex) wrong.push(index);
  });
  const allCorrect = wrong.length === 0;

  if (!allAnswered) {
    statusEl.textContent = 'Please answer every question before submitting.';
    return;
  }

  submitBtn.disabled = true;

  if (allCorrect) {
    statusEl.textContent = '🎉 Correct! Ticket awarded.';
    clearQuizRetry(node.source || node);
    await awardNode(node.source || node);
    setTimeout(closeNodeModal, 1200);
  } else {
    recordMistake();
    // Only the right answers are kept; the wrong ones come back blank.
    const kept = Object.fromEntries(Object.entries(answers).filter(([i]) => !wrong.includes(Number(i))));
    saveQuizRetry(node.source || node, { ...node.layout, answers: kept, wrong });
    const cooldownEnd = Date.now() + 30 * 1000;
    localStorage.setItem(quizCooldownKey(node), cooldownEnd);
    renderQuizCooldown(node.source || node);
  }
}

function renderQuizCooldown(node) {
  const retry = loadQuizRetry(node.source || node);
  const total = (node.questions || []).length;
  const scoreHtml = retry && retry.wrong.length
    ? `<p class="quiz-retry-note"><strong>${total - retry.wrong.length} of ${total} correct.</strong> Fix question${retry.wrong.length === 1 ? '' : 's'} ${listNumbers(retry.wrong.map((i) => i + 1))}. Your correct answers will be kept, and the questions will stay in the same order.</p>`
    : '';
  nodeModalBox.innerHTML = `
    <h2>${NODE_TYPE_HEADING_ICON[node.type]} ${node.title}</h2>
    ${scoreHtml}
    <p class="puzzle-status" id="seasonQuizCooldownText"></p>
    <div class="reflection-modal-actions">
      ${modalCloseButtonHtml()}
    </div>
  `;
  wireCloseButton();

  const cooldownText = document.getElementById('seasonQuizCooldownText');

  const tick = () => {
    if (!nodeModalBox.contains(cooldownText)) return;

    const end = parseInt(localStorage.getItem(quizCooldownKey(node)) || '0');
    const remaining = end - Date.now();

    if (remaining <= 0) {
      renderQuizModal(node);
      return;
    }

    cooldownText.textContent = `⏳ Not quite right — try again in ${Math.ceil(remaining / 1000)}s`;
    setTimeout(tick, 250);
  };

  tick();
}

// --- Journal / Recitation (written response) ---

function renderTextModal(node, { minWords }) {
  const icon = NODE_TYPE_HEADING_ICON[node.type];
  const revising = isRevisionPending(studentData, node.nodeId);
  const earlierAnswer = (studentData.nodeSubmissions || {})[node.nodeId];

  nodeModalBox.innerHTML = `
    <h2>${icon} ${node.title}</h2>
    <p class="reflection-hint">${node.prompt}</p>
    ${revising ? `<p class="reflection-hint revision-note">✏️ Your teacher has asked you to rewrite this answer in your own words. <span id="seasonRevisionReason"></span>No tickets are taken away, and none are added.</p>` : ''}
    <textarea id="seasonTextInput" class="reflection-textarea" placeholder="Write your response here…"></textarea>
    <p class="reflection-hint" id="seasonTextHint">Write at least ${minWords} words in your own words — pasting is disabled.</p>
    <div class="reflection-modal-actions">
      ${modalCloseButtonHtml()}
      <button class="submit-quiz-btn" id="seasonTextSubmitBtn">Submit</button>
    </div>
  `;
  wireCloseButton();

  const textarea = document.getElementById('seasonTextInput');
  const hint = document.getElementById('seasonTextHint');
  // The reason is the teacher's own words: set as text, never as markup.
  const reasonEl = document.getElementById('seasonRevisionReason');
  if (reasonEl) { const reason = revisionReason(studentData, node.nodeId); reasonEl.textContent = reason ? `Why: ${reason} ` : ''; }

  blockPasteInto(textarea, () => {
    hint.textContent = "Pasting isn't allowed here — please write it yourself.";
  });

  const textSubmitBtn = document.getElementById('seasonTextSubmitBtn');
  textSubmitBtn.onclick = async () => {
    if (textSubmitBtn.disabled) return;

    const text = textarea.value.trim();

    if (wordCount(text) < minWords) {
      hint.textContent = `Please write at least ${minWords} words — ${wordsToGo(text, minWords)}. Explain your answer fully.`;
      return;
    }

    const bannedWord = findBannedWord(text, { coursework: true });
    if (bannedWord) {
      hint.textContent = `Your response contains a word that isn't allowed here: "${bannedWord}". Please reword that part and try again.`;
      recordMistake();
      startCooldown({ email, word: bannedWord, where: 'your written response' });
      return;
    }

    if (looksLikeGibberish(text)) {
      hint.textContent = "That doesn't look like a real written response — please write in complete sentences.";
      recordMistake();
      return;
    }

    if (looksLikeAssistantPaste(text)) {
      hint.textContent = ASSISTANT_PASTE_MESSAGE;
      recordMistake();
      return;
    }

    // Journals are personal writing; tasks and recitations may be impersonal.
    const aiSigns = findAIWritingSigns(text, { personal: node.type === 'journal', previous: earlierWriting(studentData, earlierAnswer) });
    if (aiSigns) {
      hint.textContent = aiWritingMessage(aiSigns);
      return;
    }

    if (isOffTopic(text, node.prompt, node.title)) {
      hint.textContent = "Your response doesn't seem to address the question — make sure you're actually answering what's asked.";
      recordMistake();
      return;
    }

    if (revising && isSameAnswer(text, earlierAnswer)) {
      hint.textContent = 'This is the same as your earlier answer. Please write a new one in your own words.';
      return;
    }

    textSubmitBtn.disabled = true;
    if (revising) await reviseNode(node, text);
    else await awardNode(node, text);
    closeNodeModal();
  };
}

// ================================
// REVISIONS — a rewrite the teacher asked for (see revisionNotice.js).
// The task was already paid for, so this only saves the new answer,
// marks the task done again and closes the request: no tickets, no
// badges, no star or rank popups.
// ================================

function announceRevisions() {
  if (isSeasonPreviewAdmin) return;
  const here = content.chapters.flatMap((ch) => ch.nodes).filter((n) => isRevisionPending(studentData, n.nodeId));
  if (!here.length) return;
  queuePopup({
    kind: 'notice',
    kicker: '✦ A Note from Your Teacher ✦',
    sub: content.seasonName,
    icon: '✏️',
    eyebrow: here.length === 1 ? 'One answer to revise' : `${here.length} answers to revise`,
    heading: 'Please Revise Your Work',
    detail: [
      `Your teacher has asked you to rewrite ${here.length === 1 ? 'this answer' : 'these answers'} in your own words, in at least ${minWordsText(here.length, 0)}.`,
      reasonsText(studentData, here.map((n) => n.nodeId)),
      'Tap the task marked ✏️ to begin. Your tickets and rewards stay as they are; the chapters after it reopen as soon as you finish.'
    ].filter(Boolean).join(' '),
    rewards: here.map((n) => `<span class="popup-reward-icon">✏️</span> ${n.title}`)
  });
}

async function reviseNode(node, text) {
  await updateDoc(doc(db, 'students', email), {
    [`completedNodes.${node.nodeId}`]: true,
    [`nodeSubmissions.${node.nodeId}`]: text,
    [`revisionRequests.${node.nodeId}`]: false
  });
  studentData.completedNodes = { ...(studentData.completedNodes || {}), [node.nodeId]: true };
  studentData.nodeSubmissions = { ...(studentData.nodeSubmissions || {}), [node.nodeId]: text };
  studentData.revisionRequests = { ...(studentData.revisionRequests || {}), [node.nodeId]: false };

  const left = pendingRevisions(studentData).length;
  queuePopup({
    kind: 'notice',
    kicker: '✦ Answer Revised ✦',
    sub: content.seasonName,
    icon: '✅',
    eyebrow: 'Thank you',
    heading: node.title,
    detail: left ? `Your new answer is saved. ${left} more to revise.` : 'Your new answer is saved, and the way forward is open again.'
  });

  // Carry on from the next thing that still needs doing.
  const next = content.chapters.findIndex((ch) => !isChapterComplete(ch, studentData));
  if (next !== -1) chapterIndex = next;
  renderChapter();
}

// ================================
// ACHIEVEMENT POPUPS — queued so a node that also completes its
// chapter and/or season gets a popup for each, one after another,
// same pattern as app.js's piece-collection popups.
// ================================

const popupQueue = [];
let popupBusy = false;

function queuePopup(popup) {
  popupQueue.push(popup);
  processPopupQueue();
}

// Resolvers waiting for the queue to run dry (the season-complete
// redirect waits on this, so it never cuts a popup short).
const popupsDoneWaiters = [];

function whenPopupsDone() {
  if (!popupBusy && popupQueue.length === 0) return Promise.resolve();
  return new Promise((resolve) => popupsDoneWaiters.push(resolve));
}

function processPopupQueue() {
  if (popupBusy) return;
  if (popupQueue.length === 0) {
    popupsDoneWaiters.splice(0).forEach((resolve) => resolve());
    return;
  }
  popupBusy = true;

  const item = popupQueue.shift();

  if (item.kind === 'star' || item.kind === 'rank' || item.kind === 'champion' || item.kind === 'notice') {
    ensureRankPopup();
    if (item.kind === 'star') renderStarPopup(item);
    else if (item.kind === 'rank') renderRankPopup(item);
    else if (item.kind === 'notice') renderNoticePopup(item);
    else renderChampionPopup(item);

    // Waits for Continue (no auto-close: it was too fast to read).
    openRankPopup().then(() => {
      popupBusy = false;
      setTimeout(processPopupQueue, 250);
    });
    return;
  }

  const { heading = 'Achievement Unlocked!', title, text, icon = '🏅' } = item;
  const popup = document.getElementById('achievementPopup');
  document.getElementById('achievementHeading').textContent = heading;
  document.getElementById('achievementTitle').textContent = title;
  document.getElementById('achievementText').textContent = text;
  popup.querySelector('.achievement-icon').textContent = icon;

  popup.classList.remove('hidden');
  setTimeout(() => {
    popup.classList.add('hidden');
    popupBusy = false;
    setTimeout(processPopupQueue, 300);
  }, 3000);
}

function showChampionPopup(info) {
  queuePopup({ kind: 'champion', ...info });
}

function showAchievement(title, text, icon) {
  queuePopup({ title, text, icon });
}

// Catechism Moments use the dark popup and wait for Continue — they're
// meant to be read and prayed over, not flashed for 3 seconds.
function showLesson(lesson) {
  queuePopup({ kind: 'notice', kicker: '✦ Catechism Moment ✦', sub: '', icon: '✝️', eyebrow: '', heading: lesson.title, detail: lesson.text, lesson: true });
}

function showStarPopup(info) {
  queuePopup({ kind: 'star', ...info });
}

function showRankPopup(info) {
  queuePopup({ kind: 'rank', ...info });
}

// ================================
// AWARD — ticket + node completion, achievement badges, "boss
// moment" activity posts, and a certificate redirect on season completion
// ================================

// Per-node ticket amount, scaled by season (and, in Semifinal, by
// whether the node is a quiz/identification vs a written response —
// they share the ticketReward field, quiz_ticket, so that's what
// distinguishes them here).
function ticketAmountFor(node) {
  if (seasonId === 'midterm') return 3;
  if (seasonId === 'semifinal') return node.ticketReward === 'quiz_ticket' ? 5 : 3;
  if (seasonId === 'final') return 5;
  return 1;
}

// The Semifinal and Final comprehensive-exam capstone chapters award
// no per-node tickets (see their nodes' missing ticketReward) — instead
// they pay out a one-time bonus of every ticket type on full-chapter
// completion, handled below via chapterJustCompleted. (final_ch11's
// amount is no longer used: see FINAL_CHAPTER_TOTAL.)
const CAPSTONE_BONUS = { semifinal_ch7: 2, final_ch11: 8 };

// Jornie 2026-10-05: every task in EVERY chapter (the exam chapters too)
// gives +10 of every ticket type on top of its usual ticket, so a full
// Legendary chain (125 tokens) stays reachable. Finishing a normal
// chapter gives +5 of every type (shown on "A Star Ignites!"); the exam
// chapters keep their CAPSTONE_BONUS instead.
const TASK_BONUS = 10;
const NORMAL_CHAPTER_BONUS = 5;
const ALL_TICKET_TYPES = ['quiz_ticket', 'task_ticket', 'journal_ticket', 'recitation_ticket', 'scrap_ticket'];
const isNormalChapter = (chapter) => !(chapter.chapterId in CAPSTONE_BONUS);

/** Every ticket one task pays out, by type (the Ember Shard included). */
function nodeTicketRewards(node, chapter) {
  const rewards = {};
  const add = (type, n) => { rewards[type] = (rewards[type] || 0) + n; };
  if (node.ticketReward) add(node.ticketReward, ticketAmountFor(node));
  // Ember Shard: 1 on every task, even the no-ticket exam chapters, so
  // they still feed the Ember Shard catch-up trade.
  add('scrap_ticket', 1);
  ALL_TICKET_TYPES.forEach((type) => add(type, TASK_BONUS));
  return rewards;
}

// Short names for the one-line "Earned:" summary on the task popup.
const TICKET_SHORT = { quiz_ticket: 'Sigil', task_ticket: 'Seal', journal_ticket: 'Scroll', recitation_ticket: 'Herald', scrap_ticket: 'Ember Shard' };
const ticketSummary = (rewards) => ALL_TICKET_TYPES.filter((t) => rewards[t]).map((t) => `+${rewards[t]} ${TICKET_SHORT[t]}`).join(' · ');

// Jornie 2026-10-12: every Final Season chapter is worth 100 of each
// ticket in all. The tasks pay what they always did; finishing the
// chapter pays whatever is left to reach 100, so a chapter totals the
// same however many tasks it has (games and the exam chapter included).
// The exam chapter still gives no Ember Shards beyond its tasks' own.
const FINAL_CHAPTER_TOTAL = 100;

/** The one-time bonus for finishing a whole chapter, by type. */
function chapterBonusFor(chapter) {
  const rewards = {};
  if (seasonId === 'final') {
    const fromTasks = {};
    chapter.nodes.forEach((node) => {
      Object.entries(nodeTicketRewards(node, chapter)).forEach(([type, n]) => { fromTasks[type] = (fromTasks[type] || 0) + n; });
    });
    ALL_TICKET_TYPES.filter((type) => isNormalChapter(chapter) || type !== 'scrap_ticket').forEach((type) => {
      const left = FINAL_CHAPTER_TOTAL - (fromTasks[type] || 0);
      if (left > 0) rewards[type] = left;
    });
  } else if (isNormalChapter(chapter)) {
    // A chapter can set its own bonus (the Semifinal boss pays 20, so the
    // battle totals 30 of every ticket with its task reward).
    const bonus = Number.isFinite(chapter.chapterBonus) ? chapter.chapterBonus : NORMAL_CHAPTER_BONUS;
    ALL_TICKET_TYPES.forEach((type) => { rewards[type] = bonus; });
  } else {
    ['quiz_ticket', 'task_ticket', 'journal_ticket', 'recitation_ticket'].forEach((type) => { rewards[type] = CAPSTONE_BONUS[chapter.chapterId]; });
  }
  return rewards;
}

// Finishing an ENTIRE season is worth Artifact Unlock Tokens outright,
// on top of whatever tickets/tokens the student earned along the way.
// Set by Jornie on 2026-10-05 (were none / 1 / 1); Prelim has none.
const SEASON_COMPLETION_TOKEN_BONUS = { midterm: 5, semifinal: 11, final: 26 };

async function awardNode(node, submissionText) {
  const studentRef = doc(db, 'students', email);

  // Local projection used only to DECIDE what just happened (chapter/
  // season completion, which achievements are new, rank before/after)
  // — never written to Firestore directly. The actual write below uses
  // per-field increment()/arrayUnion() so a concurrent write from
  // another tab (a trade, another node, etc.) can never clobber it.
  const ticketDeltas = {};
  const addTicketDelta = (type, amount) => {
    ticketDeltas[type] = (ticketDeltas[type] || 0) + amount;
  };

  const tickets = { ...(studentData.tickets || {}) };
  const chapter = chapterOfNode(node);
  const taskRewards = nodeTicketRewards(node, chapter);
  Object.entries(taskRewards).forEach(([type, amount]) => {
    tickets[type] = (tickets[type] || 0) + amount;
    addTicketDelta(type, amount);
  });

  const completedNodes = { ...(studentData.completedNodes || {}), [node.nodeId]: true };
  const checkData = { ...studentData, completedNodes };

  const nodeSubmissions = { ...(studentData.nodeSubmissions || {}) };
  if (submissionText) {
    nodeSubmissions[node.nodeId] = submissionText;
  }

  const chapterJustCompleted = isChapterComplete(chapter, checkData);
  const seasonJustCompleted = content.chapters.every((ch) => isChapterComplete(ch, checkData));

  const chapterBonus = chapterJustCompleted ? chapterBonusFor(chapter) : {};
  Object.entries(chapterBonus).forEach(([type, amount]) => {
    tickets[type] = (tickets[type] || 0) + amount;
    addTicketDelta(type, amount);
  });

  const rankBefore = getRankProgress(studentData);
  const rankAfter = getRankProgress(checkData);

  const achievements = [...(studentData.achievements || [])];
  const newAchievementIds = [];
  let championPopup = null;

  const taskId = taskBadgeId(node.nodeId);
  if (!achievements.includes(taskId)) {
    achievements.push(taskId);
    newAchievementIds.push(taskId);
    showAchievement(node.title, `Task completed — ${content.seasonName}\nEarned: ${ticketSummary(taskRewards)}`, NODE_TYPE_ICON[node.type]);
  }

  const chId = chapterBadgeId(chapter.chapterId);
  if (chapterJustCompleted && !achievements.includes(chId)) {
    achievements.push(chId);
    newAchievementIds.push(chId);
    showAchievement(chapter.chapterTitle, `Chapter completed — ${content.seasonName}`, '🏁');

    const lesson = CHAPTER_LESSONS[chapter.chapterId];
    if (lesson) {
      showLesson(lesson);
    }
  }

  let unlockTokens = studentData.unlockTokens || 0;
  let unlockTokenDelta = 0;

  const seId = seasonBadgeId(seasonId);
  if (seasonJustCompleted && !achievements.includes(seId)) {
    achievements.push(seId);
    newAchievementIds.push(seId);
    const tokenBonus = SEASON_COMPLETION_TOKEN_BONUS[seasonId];
    if (tokenBonus) {
      unlockTokens += tokenBonus;
      unlockTokenDelta += tokenBonus;
    }
    // Queued after the star / rank popups below, so it's the last word
    // before the certificate.
    championPopup = { seasonName: content.seasonName, subtitle: content.subtitle, tokenBonus: tokenBonus || 0 };
  }

  const update = {
    [`completedNodes.${node.nodeId}`]: true
  };
  Object.entries(ticketDeltas).forEach(([type, amount]) => {
    update[`tickets.${type}`] = increment(amount);
  });
  if (newAchievementIds.length > 0) {
    update.achievements = arrayUnion(...newAchievementIds);
  }
  if (submissionText) {
    update[`nodeSubmissions.${node.nodeId}`] = submissionText;
  }
  if (unlockTokenDelta > 0) {
    update.unlockTokens = increment(unlockTokenDelta);
  }

  await updateDoc(studentRef, update);

  studentData.tickets = tickets;
  studentData.completedNodes = completedNodes;
  studentData.achievements = achievements;
  studentData.nodeSubmissions = nodeSubmissions;
  studentData.unlockTokens = unlockTokens;

  if (chapterJustCompleted) {
    // A game chapter is won, not just finished: it gets its own line in
    // Community Activity, with the game's own icon, instead of the plain
    // chapter one. (Every game chapter is a single game node.)
    logActivity(node.type === 'game' ? {
      email, name, type: 'game',
      title: `Conquered the game "${chapter.chapterTitle}" in ${content.seasonName}`,
      icon: chapter.clearedIcon || '⚔️'
    } : {
      email, name, type: 'season',
      title: `Completed "${chapter.chapterTitle}" in ${content.seasonName}`,
      icon: '🏁'
    });

    const chapterRewards = Object.entries(chapterBonus).map(([type, amount]) => ({ icon: TICKET_INFO[type].icon, label: TICKET_INFO[type].label, amount }));
    if (chapter.noStar) {
      // A game chapter earns no star: a "chapter cleared" notice instead.
      queuePopup({
        kind: 'notice',
        kicker: '✦ Chapter Cleared ✦',
        sub: `${chapter.chapterTitle} — ${content.seasonName}`,
        icon: chapter.clearedIcon || '⚔️',
        eyebrow: chapter.clearedLabel || 'Challenge Complete',
        heading: chapter.chapterTitle,
        detail: 'No star for this challenge, but the way forward is open, and the rewards are yours.',
        rewards: chapterRewards.map((r) => `<span class="popup-reward-icon">${r.icon}</span> +${r.amount} ${r.label}`)
      });
    } else {
      showStarPopup({
        rank: rankBefore.rank,
        stars: getSeasonStars(seasonId, checkData),
        // Star position counts only star chapters (a noStar game chapter
        // before the exam would otherwise shift it by one).
        justEarnedIndex: starIndexOfChapter(seasonId, chapter.chapterId),
        subtitle: `${chapter.chapterTitle} — ${content.seasonName}`,
        rewards: chapterRewards
      });
    }
  }

  if (rankAfter.rank !== rankBefore.rank) {
    logActivity({
      email, name, type: 'rank',
      title: `Reached ${rankAfter.rank} Rank`,
      icon: '⭐'
    });

    const nextTier = RANK_TIERS.find((t) => t.rank === rankAfter.rank);
    showRankPopup({ rank: rankAfter.rank, seasonName: nextTier ? nextTier.seasonName : null });
  }

  if (seasonJustCompleted) {
    logActivity({
      email, name, type: 'season',
      title: `Completed ${content.seasonName} — ${content.subtitle}`,
      icon: '👑'
    });

    if (championPopup) showChampionPopup(championPopup);
    // On to the certificate once every popup has been read and closed.
    whenPopupsDone().then(() => {
      setTimeout(() => { window.location.href = `season-completion.html?season=${seasonId}`; }, 400);
    });
  }

  renderChapter();
}
