export type AnalyticsPrimitive = string | number | boolean | null;
export type AnalyticsProperties = Record<string, AnalyticsPrimitive | undefined>;

export type AcquisitionSource = string;
export type ShareDestination = 'copy' | 'whatsapp' | 'native' | 'download' | 'other';
export type WorkoutSessionProgressBucket = 'none' | 'under_25' | '25_49' | '50_74' | '75_99' | 'all_sets';

export interface GrowthEventMap {
  visitor_started: { source?: string; language?: string };
  article_cta_click: { articleSlug: string; language: 'tr' | 'en' | 'es'; destination: string };
  affiliate_link_click: { placement: string; productId: string; language?: 'tr' | 'en' | 'es'; store?: string };
  signup_started: SignupProperties;
  signup_completed: SignupProperties;
  guest_started: { language?: 'tr' | 'en' | 'es' };
  guest_saved: { language?: 'tr' | 'en' | 'es'; surface?: string };
  guest_save_failed: { language?: 'tr' | 'en' | 'es'; reason?: string };
  login_completed: { method?: string };
  onboarding_started: { source?: string; goalType?: string };
  onboarding_step_completed: { stepName: string; stepNumber: number; goalType?: string };
  onboarding_completed: { goalType?: string; environment?: string };
  plan_generation_started: { goalType?: string; environment?: string; language?: string };
  plan_generated: { goalType?: string; environment?: string; language?: string };
  workout_started: { module?: string; source?: string };
  workout_day_viewed: { module?: string; source?: string };
  workout_completed: { module?: string; source?: string };
  support_link_click: { placement: string; language?: string };
  engagement_ask_shown: { kind: 'founder_note' | 'idea' | 'support' | 'review'; placement: string };
  idea_submitted: { placement: string; language?: string };
  founder_note_action: { action: 'idea' | 'review' | 'support' | 'close'; noteId: string };
  workout_session_started: { module?: string; source?: string; resumed?: boolean };
  workout_session_completed: { module?: string; mode?: 'guided' | 'quick'; durationBucket?: string; records?: boolean };
  workout_session_abandoned: { progressBucket: WorkoutSessionProgressBucket; exitMethod: 'button' | 'escape'; openBucket?: 'under_15s' | '15_59s' | '1_4m' | '5m_plus'; exercisesSeen?: number };
  workout_session_save_failed: { progressBucket: WorkoutSessionProgressBucket; reason: 'preparation' | 'save' };
  nutrition_logged: { source?: string; category?: string; photoAssisted?: boolean };
  water_logged: { source?: string; targetReached?: boolean };
  sleep_logged: { source?: string };
  meditation_completed: { source?: string };
  balance_score_viewed: { source?: string };
  balance_score_shared: ShareProperties;
  challenge_viewed: ChallengeProperties;
  challenge_joined: ChallengeProperties;
  challenge_day_completed: ChallengeProperties & { challengeDay?: number };
  challenge_completed: ChallengeProperties;
  challenge_shared: ChallengeProperties;
  invite_opened: { source?: string; referralCode?: string };
  invite_sent: ShareProperties & { referralCode?: string };
  invite_accepted: { source?: string; referralCode?: string };
  accountability_partner_connected: { source?: string };
  weekly_progress_viewed: { source?: string; period?: string };
  weekly_progress_shared: ShareProperties & { period?: string };
  creator_link_opened: { source?: string; creatorCode: string; campaign?: string };
  creator_signup_completed: SignupProperties & { creatorCode: string };
  referral_link_opened: { source?: string; referralCode: string; campaign?: string };
  referral_signup_completed: SignupProperties & { referralCode: string };
}

export interface ChallengeProperties {
  challengeId: string;
  challengeType: string;
  source?: string;
  referralCode?: string;
}

export interface ShareProperties {
  cardType: string;
  destination: ShareDestination;
  source?: string;
}

export interface SignupProperties {
  method?: string;
  acquisitionSource?: AcquisitionSource;
  referralCode?: string;
  creatorCode?: string;
  campaign?: string;
}

export type GrowthEventName = keyof GrowthEventMap;
export type GrowthEventProperties<T extends GrowthEventName> = GrowthEventMap[T];

