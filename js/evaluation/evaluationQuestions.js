// ============================================
// USER EVALUATION FORM — the questionnaire itself (Phase 1, 2026-12).
// Wording only; evaluation.js draws it and evaluationSubmit.js sends it.
//
// Every statement names one real portal feature and one idea, so each can
// be answered on its own. Statements about something a respondent may not
// have reached (or, for a visiting evaluator, may not have) carry
// `na: true`, which adds "Not Applicable / Unable to Evaluate". That
// answer has no score: it is sent as null and must be left out of means.
//
// If a statement's MEANING changes, give it a new id and raise
// FORM_VERSION, so old and new answers are never averaged together.
// ============================================

export const FORM_VERSION = 1;
export const FORM_TITLE = 'Illumination Portal (ReEd101) — User Evaluation Form';

export const SCALE = [
  { value: 5, label: 'Strongly Agree' },
  { value: 4, label: 'Agree' },
  { value: 3, label: 'Neither Agree nor Disagree' },
  { value: 2, label: 'Disagree' },
  { value: 1, label: 'Strongly Disagree' }
];
export const NA_VALUE = 'na';
export const NA_LABEL = 'Not Applicable / Unable to Evaluate';

// Deliberately no name, email, student ID or section.
export const BACKGROUND = [
  {
    id: 'device',
    label: 'Which device do you use most often for the portal?',
    options: [['android_phone', 'Android phone'], ['iphone', 'iPhone'], ['tablet', 'Tablet or iPad'], ['laptop', 'Laptop'], ['desktop', 'Desktop computer'], ['other', 'Another device']]
  },
  {
    id: 'category',
    label: 'Which describes you best?',
    options: [['student_reed101', 'Student taking ReEd 101'], ['student_reed203', 'Student taking ReEd 203'], ['student_other', 'Other student'], ['faculty', 'Teacher or school staff'], ['it_evaluator', 'IT or game design evaluator'], ['other', 'Other']]
  },
  {
    id: 'gameExperience',
    label: 'Before using the portal, how often did you play digital games?',
    options: [['never', 'Never'], ['rarely', 'A few times a year'], ['monthly', 'A few times a month'], ['weekly', 'A few times a week'], ['daily', 'Every day or almost every day']]
  }
];

export const SECTIONS = [
  {
    id: 'usability',
    title: 'Usability and Navigation',
    intro: 'How you find your way around the dashboard and the seasons.',
    questions: [
      { id: 'us_find', text: 'I can find the part of the dashboard I am looking for.' },
      { id: 'us_next', text: 'The dashboard makes it clear what I should do next.' },
      { id: 'us_tour', text: 'The guided tour helped me learn how to use the dashboard.', na: true },
      { id: 'us_done', text: 'The season path shows clearly which tasks I have finished.', na: true },
      { id: 'us_chapters', text: 'Moving from one chapter to another in a season is easy.', na: true },
      { id: 'us_instructions', text: 'The instructions for the tasks are easy to understand.' },
      { id: 'us_return', text: 'I can easily return to the dashboard from other pages.' }
    ]
  },
  {
    id: 'game',
    title: 'Game Design and Engagement',
    intro: 'The games, rewards and ranks you meet along the journey.',
    questions: [
      { id: 'gd_puzzles', text: 'Collecting puzzle pieces in the Prelim Season kept me interested.', na: true },
      { id: 'gd_chapters', text: 'The game chapters, such as Crossing the Red Sea, are enjoyable to play.', na: true },
      { id: 'gd_difficulty', text: 'The difficulty of the game chapters is right for me.', na: true },
      { id: 'gd_sanctuarium', text: 'The games in the Sanctuarium, such as The Vigil, are enjoyable to play.', na: true },
      { id: 'gd_sidequests', text: 'The side quests, such as The Quiet Shore, add variety to the journey.', na: true },
      { id: 'gd_tickets', text: 'Earning tickets motivates me to finish my tasks.', na: true },
      { id: 'gd_rank', text: 'The rank system gives me a sense of progress.', na: true },
      { id: 'gd_crafting', text: 'Crafting artifacts gives me a goal to work toward.', na: true },
      { id: 'gd_waiting', text: 'The waiting times for a Legendary artifact are reasonable.', na: true },
      { id: 'gd_theme', text: 'The fantasy visual style suits the purpose of the portal.' }
    ]
  },
  {
    id: 'learning',
    title: 'Educational Content and Learning Support',
    intro: 'How the portal supports what you learn in your ReEd class.',
    questions: [
      { id: 'ed_match', text: 'The chapter topics match what we study in our ReEd class.', na: true },
      { id: 'ed_lessons', text: 'The short lessons shown after each chapter help me understand the topic.', na: true },
      { id: 'ed_quizzes', text: 'The quizzes help me check what I have learned.', na: true },
      { id: 'ed_retry', text: 'Seeing my wrong answers when I retry a quiz helps me correct my understanding.', na: true },
      { id: 'ed_journal', text: 'The journal tasks help me connect the lessons to my own life.', na: true },
      { id: 'ed_ownwords', text: 'Being asked to write in my own words helps me think through the lesson.', na: true },
      { id: 'ed_bible', text: 'The game chapters help me remember the Bible events they show.', na: true },
      { id: 'ed_chat', text: 'The class chat helps me learn together with my classmates.', na: true }
    ]
  },
  {
    id: 'personal',
    title: 'Personal Development',
    intro: 'How using the portal may have helped you grow as a person.',
    questions: [
      { id: 'pd_self', text: 'Using the portal has helped me know myself better.', na: true },
      { id: 'pd_discipline', text: 'Using the portal has helped me become more disciplined.', na: true },
      { id: 'pd_persevere', text: 'Using the portal has helped me keep going when something is difficult.', na: true }
    ]
  },
  {
    id: 'faith',
    title: 'Faith Development',
    intro: 'How using the portal may have helped your faith. Choose N/A for anything you would rather not answer.',
    questions: [
      { id: 'fd_understand', text: 'Using the portal has helped me understand my faith better.', na: true },
      { id: 'fd_stronger', text: 'Using the portal has helped me grow stronger in my faith.', na: true },
      { id: 'fd_live', text: 'Using the portal has helped me live out my faith in daily life.', na: true }
    ]
  },
  {
    id: 'god',
    title: 'Relationship with God',
    intro: 'How using the portal may have affected your closeness to God. Choose N/A for anything you would rather not answer.',
    questions: [
      { id: 'rg_closer', text: 'Using the portal has helped me feel closer to God.', na: true },
      { id: 'rg_pray', text: 'Using the portal has helped me pray more often.', na: true },
      { id: 'rg_trust', text: 'Using the portal has helped me trust God more.', na: true }
    ]
  },
  {
    id: 'human',
    title: 'Becoming More Human',
    intro: 'How using the portal may have changed the way you see and treat people.',
    questions: [
      { id: 'bh_dignity', text: 'Using the portal has helped me recognize the dignity of every person.', na: true },
      { id: 'bh_compassion', text: 'Using the portal has helped me become more compassionate toward others.', na: true },
      { id: 'bh_freedom', text: 'Using the portal has helped me use my freedom more responsibly.', na: true }
    ]
  },
  {
    id: 'moral',
    title: 'Ethical and Moral Growth',
    intro: 'How using the portal may have helped you choose what is good.',
    questions: [
      { id: 'em_discern', text: 'Using the portal has helped me tell right from wrong more clearly.', na: true },
      { id: 'em_others', text: 'Using the portal has helped me think about how my choices affect others.', na: true },
      { id: 'em_act', text: 'Using the portal has helped me do what is right even when it is difficult.', na: true }
    ]
  },
  {
    id: 'holistic',
    title: 'Holistic Formation',
    intro: 'How the portal may have helped you grow as a whole person.',
    questions: [
      { id: 'hf_mind', text: 'Using the portal has helped me think more critically.', na: true },
      { id: 'hf_emotions', text: 'Using the portal has helped me handle my emotions better.', na: true },
      { id: 'hf_relate', text: 'Using the portal has helped me relate better with others.', na: true },
      { id: 'hf_serve', text: 'Using the portal has helped me become more willing to serve others.', na: true },
      { id: 'hf_whole', text: 'The portal supports my formation as a whole person.', na: true },
      { id: 'hf_purpose', text: 'I see the portal mainly as a tool for my formation.', na: true }
    ]
  },
  {
    id: 'technical',
    title: 'Technical Performance and Accessibility',
    intro: 'How well the portal works on the device you use.',
    questions: [
      { id: 'tp_signin', text: 'I can sign in to the portal without difficulty.', na: true },
      { id: 'tp_speed', text: 'The pages load within a reasonable time.' },
      { id: 'tp_errors', text: 'The portal runs without errors when I use it.' },
      { id: 'tp_saved', text: 'My progress is saved correctly.', na: true },
      { id: 'tp_screen', text: 'The pages fit the screen of my device.' },
      { id: 'tp_text', text: 'The text is comfortable to read.' },
      { id: 'tp_buttons', text: 'The buttons are easy to select on my device.' },
      { id: 'tp_controls', text: 'The game controls respond accurately on my device.', na: true },
      { id: 'tp_motion', text: 'The animations are comfortable to watch.', na: true }
    ]
  },
  {
    id: 'satisfaction',
    title: 'Overall User Satisfaction',
    intro: 'Your experience of the portal as a whole.',
    questions: [
      { id: 'st_overall', text: 'Overall, I am satisfied with the Illumination Portal.' },
      { id: 'st_expect', text: 'The portal met my expectations.' },
      { id: 'st_time', text: 'The time I spent on the portal was worthwhile.' },
      { id: 'st_again', text: 'I would use a portal like this in another subject.' },
      { id: 'st_recommend', text: 'I would recommend the portal to other students.' }
    ]
  }
];

export const FEEDBACK_MAX = 1000;
export const FEEDBACK = {
  id: 'feedback',
  title: 'Open-Ended Feedback and Suggestions',
  intro: 'Please answer every question. If you have nothing to say, type “None”. Please do not include names, emails or student IDs, yours or anyone else’s. Type in your own words: pasting is not allowed. A comment with a bad or forbidden word must be reworded before you can continue.',
  questions: [
    { id: 'fb_helpful', text: 'Which part of the portal was most useful to you, if any?' },
    { id: 'fb_difficult', text: 'Which part of the portal was most difficult or frustrating, if any?' },
    { id: 'fb_technical', text: 'Please describe any technical problem you experienced.' },
    { id: 'fb_change', text: 'What one change would you make to the portal?' },
    { id: 'fb_life', text: 'How has the portal affected your faith or your life, if at all?' },
    { id: 'fb_other', text: 'Do you have any other comments?' }
  ]
};
