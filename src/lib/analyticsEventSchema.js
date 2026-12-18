// Registered by src/data/articleCtaCheck.js. Until then no article CTA event is
// accepted, so an unverified slug or destination can never be recorded.
let articleCtaCheck = null;
export function setArticleCtaCheck(check) {
  articleCtaCheck = typeof check === 'function' ? check : null;
}

const COMMON = ['source', 'language', 'goalType', 'module'];
const SIGNUP = ['method', 'acquisitionSource', 'referralCode', 'creatorCode', 'campaign'];
const CHALLENGE = ['challengeId', 'challengeType', 'source', 'referralCode'];
const SHARE = ['cardType', 'destination', 'source'];

export const GROWTH_EVENT_SCHEMAS = Object.freeze({
  visitor_started: { allowed: ['source', 'language'] },
  email_reminder_prompt_view: { allowed: ['language'] },
  email_reminder_choice: { allowed: ['language', 'result'], required: ['result'] },
  article_cta_click: { allowed: ['articleSlug', 'language', 'destination'], required: ['articleSlug', 'language', 'destination'] },
  affiliate_link_click: { allowed: ['placement', 'productId', 'language', 'store'], required: ['placement', 'productId'] },
  support_link_click: { allowed: ['placement', 'language'], required: ['placement'] },
  engagement_ask_shown: { allowed: ['kind', 'placement'], required: ['kind', 'placement'] },
  idea_submitted: { allowed: ['placement', 'language'], required: ['placement'] },
  founder_note_action: { allowed: ['action', 'noteId'], required: ['action', 'noteId'] },
  signup_started: { allowed: SIGNUP },
  signup_completed: { allowed: SIGNUP },
  guest_started: { allowed: ['language'] },
  guest_saved: { allowed: ['language', 'surface'] },
  guest_save_failed: { allowed: ['language', 'reason'] },
  login_completed: { allowed: ['method'] },
  onboarding_started: { allowed: ['source', 'goalType'] },
  onboarding_step_completed: { allowed: ['stepName', 'stepNumber', 'goalType'], required: ['stepName', 'stepNumber'] },
  onboarding_completed: { allowed: ['goalType', 'environment'] },
  plan_generation_started: { allowed: ['goalType', 'environment', 'language'] },
  plan_generated: { allowed: ['goalType', 'environment', 'language'] },
  workout_started: { allowed: ['module', 'source'] },
  workout_day_viewed: { allowed: ['module', 'source'] },
  workout_completed: { allowed: ['module', 'source'] },
  workout_session_started: { allowed: ['module', 'source', 'resumed', 'starter'] },
  workout_session_completed: { allowed: ['module', 'mode', 'durationBucket', 'records'] },
  workout_session_abandoned: { allowed: ['progressBucket', 'exitMethod', 'openBucket', 'exercisesSeen'], required: ['progressBucket', 'exitMethod'] },
  workout_session_save_failed: { allowed: ['progressBucket', 'reason'], required: ['progressBucket', 'reason'] },
  nutrition_logged: { allowed: ['source', 'category', 'photoAssisted'] },
  water_logged: { allowed: ['source', 'targetReached'] },
  sleep_logged: { allowed: ['source'] },
  meditation_completed: { allowed: ['source'] },
  balance_score_viewed: { allowed: ['source'] },
  balance_score_shared: { allowed: SHARE, required: ['cardType', 'destination'] },
  challenge_viewed: { allowed: CHALLENGE, required: ['challengeId', 'challengeType'] },
  challenge_joined: { allowed: CHALLENGE, required: ['challengeId', 'challengeType'] },
  challenge_day_completed: { allowed: [...CHALLENGE, 'challengeDay'], required: ['challengeId', 'challengeType'] },
  challenge_completed: { allowed: CHALLENGE, required: ['challengeId', 'challengeType'] },
  challenge_shared: { allowed: CHALLENGE, required: ['challengeId', 'challengeType'] },
  invite_opened: { allowed: ['source', 'referralCode'] },
  invite_sent: { allowed: [...SHARE, 'referralCode'], required: ['cardType', 'destination'] },
  invite_accepted: { allowed: ['source', 'referralCode'] },
  accountability_partner_connected: { allowed: ['source'] },
  weekly_progress_viewed: { allowed: ['source', 'period'] },
  weekly_progress_shared: { allowed: [...SHARE, 'period'], required: ['cardType', 'destination'] },
  creator_link_opened: { allowed: ['source', 'creatorCode', 'campaign'], required: ['creatorCode'] },
  creator_signup_completed: { allowed: SIGNUP, required: ['creatorCode'] },
  referral_link_opened: { allowed: ['source', 'referralCode', 'campaign'], required: ['referralCode'] },
  referral_signup_completed: { allowed: SIGNUP, required: ['referralCode'] },
});

export const GROWTH_EVENT_NAMES = Object.freeze(Object.keys(GROWTH_EVENT_SCHEMAS));

export function validateGrowthEvent(eventName, properties = {}) {
  const schema = GROWTH_EVENT_SCHEMAS[eventName];
  if (!schema) return { valid: true, properties };
  const filtered = Object.fromEntries(Object.entries(properties)
    .filter(([key]) => schema.allowed.includes(key)));
  let valid = (schema.required || []).every((key) => (
    filtered[key] !== undefined && filtered[key] !== null && filtered[key] !== ''
  ));
  if (eventName === 'article_cta_click' && valid) valid = Boolean(articleCtaCheck?.(filtered));
  if (eventName === 'workout_session_abandoned' || eventName === 'workout_session_save_failed') {
    valid = valid
      && ['none', 'under_25', '25_49', '50_74', '75_99', 'all_sets'].includes(filtered.progressBucket)
      && (eventName === 'workout_session_abandoned'
        ? ['button', 'escape'].includes(filtered.exitMethod)
          && (filtered.openBucket === undefined || ['under_15s', '15_59s', '1_4m', '5m_plus'].includes(filtered.openBucket))
          && (filtered.exercisesSeen === undefined || (Number.isInteger(filtered.exercisesSeen) && filtered.exercisesSeen >= 1 && filtered.exercisesSeen <= 20))
        : ['preparation', 'save'].includes(filtered.reason));
  }
  return { valid, properties: filtered };
}

