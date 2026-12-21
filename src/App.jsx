import { useState, useEffect, useLayoutEffect, useMemo, Component, lazy, Suspense, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from './i18n/LanguageContext';
import { PLAN_VERSION } from './data/planVersion';
import { TURKISH_SEO_SLUGS } from './data/turkishSeoSlugs';

const TURKISH_TEXT = /[çğıöşüÇĞİÖŞÜ]/;

// The plan engine is ~220 kB; load it only when a plan must be generated so
// landing and SEO pages stay light.
const loadPlanEngine = () => import('./data/planGenerator');
import { getSession, onAuthStateChange, loadPlan, recordActivityDay, savePlan, signOut as authSignOut, startGuestSession } from './lib/dataService';
import { isSupabaseReady } from './lib/supabase';
import { Dumbbell, Flame, Brain, Leaf, Target, Wrench } from 'lucide-react';
import { ToastProvider } from './components/ToastProvider';
import OfflineBanner from './components/OfflineBanner';
import InstallPrompt from './components/InstallPrompt';
import {
  clearAnalyticsIdentity,
  identifyUser,
  initAnalytics,
  trackEvent,
  trackGeneratePlan,
  trackPageView,
  trackPendingAuthCompletion,
  trackPlanCreated,
  trackReferral,
  trackSignUp,
} from './lib/analytics';
import AnalyticsConsent from './components/AnalyticsConsent';
import PasswordRecoveryPrompt from './components/PasswordRecoveryPrompt';
import { captureAcquisitionContext } from './lib/acquisition';
import { takeCoachReturn } from './lib/coaching';

// ── Lazy-loaded pages (P2-1: Code Splitting) ─────────────
const LandingPage = lazy(() => import('./components/LandingPage'));
const AuthScreen = lazy(() => import('./components/AuthScreen'));
const Onboarding = lazy(() => import('./components/Onboarding'));
const Dashboard = lazy(() => import('./components/Dashboard'));
const CoachPage = lazy(() => import('./components/CoachPage'));
const OnboardingTour = lazy(() => import('./components/OnboardingTour'));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./components/TermsOfService'));
const AdminPanel = lazy(() => import('./components/admin/AdminPanel'));
const SeoLandingPage = lazy(() => import('./components/SeoLandingPage'));
const InternationalLandingPage = lazy(() => import('./components/InternationalLandingPage'));
const ContactPage = lazy(() => import('./components/ContactPage'));
const SupportResolutionNotice = lazy(() => import('./components/SupportResolutionNotice'));
const BlogIndex = lazy(() => import('./components/BlogIndex'));
const ReviewsPage = lazy(() => import('./components/ReviewsPage'));
const BlogArticle = lazy(() => import('./components/BlogArticle'));
const EditorialPolicy = lazy(() => import('./components/EditorialPolicy'));
const FounderPage = lazy(() => import('./components/FounderPage'));
const PricingPage = lazy(() => import('./components/PricingPage'));
const RefundPolicy = lazy(() => import('./components/RefundPolicy'));
const PayPage = lazy(() => import('./components/PayPage'));

const SEO_PAGE_SLUGS = TURKISH_SEO_SLUGS;

function isPublicContentPath(pathname) {
  if (pathname === '/coach') return true;
  return ['/privacy', '/terms', '/contact', '/blog', '/en/blog', '/es/blog', '/editorial-policy', '/reviews', '/en/reviews', '/es/opiniones', '/fiyatlandirma', '/iade-politikasi', '/pay'].includes(pathname)
    || pathname.startsWith('/blog/')
    || pathname.startsWith('/en/blog/') || pathname.startsWith('/es/blog/')
    || pathname === '/en' || pathname.startsWith('/en/')
    || pathname === '/es' || pathname.startsWith('/es/')
    || SEO_PAGE_SLUGS.some((slug) => pathname === `/${slug}`);
}

// ── Error Boundary (P1-3) ────────────────────────────────────
class ErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[App] Unhandled render error', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const lang = (() => { try { return localStorage.getItem('shredmatrix_lang') || 'tr'; } catch { return 'tr'; } })();
      const titles = { tr: 'Bir hata oluştu', en: 'Something went wrong', es: 'Algo salió mal' };
      const descriptions = {
        tr: 'Uygulama bu ekranı güvenli biçimde tamamlayamadı. Yenileyerek tekrar deneyin.',
        en: 'The app could not safely complete this screen. Refresh and try again.',
        es: 'La aplicación no pudo completar esta pantalla de forma segura. Actualiza e inténtalo de nuevo.',
      };
      const buttons = { tr: 'Sayfayı Yenile', en: 'Refresh Page', es: 'Actualizar Página' };
      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
          <div className="text-center max-w-md">
            <div className="text-6xl mb-4">⚠️</div>
            <h1 className="text-2xl font-bold text-white mb-3 font-outfit">{titles[lang] || titles.en}</h1>
            <p className="text-slate-400 mb-6 text-sm">{descriptions[lang] || descriptions.en}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-6 py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-xl font-bold font-outfit hover:from-orange-600 hover:to-amber-600 transition-all cursor-pointer"
            >
              {buttons[lang] || buttons.en}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Goal Theme Configs ───────────────────────────────────
const GOAL_THEMES = {
  muscle: {
    icon: Dumbbell,
    gradient: 'from-orange-600 via-amber-500 to-yellow-400',
    glow: 'rgba(255, 109, 0, 0.4)',
    orb1: 'bg-orange-500/20',
    orb2: 'bg-amber-400/15',
    orb3: 'bg-yellow-500/10',
    bar: 'from-orange-500 to-amber-400',
    iconColor: 'text-orange-400',
    dotColor: 'bg-orange-500',
  },
  fat_loss: {
    icon: Flame,
    gradient: 'from-red-500 via-orange-500 to-amber-400',
    glow: 'rgba(239, 68, 68, 0.4)',
    orb1: 'bg-red-500/20',
    orb2: 'bg-orange-500/15',
    orb3: 'bg-amber-400/10',
    bar: 'from-red-500 to-orange-400',
    iconColor: 'text-red-400',
    dotColor: 'bg-red-500',
  },
  meditation: {
    icon: Brain,
    gradient: 'from-indigo-500 via-purple-500 to-violet-400',
    glow: 'rgba(139, 92, 246, 0.4)',
    orb1: 'bg-indigo-500/20',
    orb2: 'bg-purple-500/15',
    orb3: 'bg-violet-400/10',
    bar: 'from-indigo-500 to-purple-400',
    iconColor: 'text-purple-400',
    dotColor: 'bg-purple-500',
  },
  yoga: {
    icon: Leaf,
    gradient: 'from-teal-500 via-emerald-500 to-green-400',
    glow: 'rgba(20, 184, 166, 0.4)',
    orb1: 'bg-teal-500/20',
    orb2: 'bg-emerald-500/15',
    orb3: 'bg-green-400/10',
    bar: 'from-teal-500 to-emerald-400',
    iconColor: 'text-emerald-400',
    dotColor: 'bg-emerald-500',
  },
  pilates: {
    icon: Target,
    gradient: 'from-pink-500 via-rose-500 to-fuchsia-400',
    glow: 'rgba(236, 72, 153, 0.4)',
    orb1: 'bg-pink-500/20',
    orb2: 'bg-rose-500/15',
    orb3: 'bg-fuchsia-400/10',
    bar: 'from-pink-500 to-rose-400',
    iconColor: 'text-pink-400',
    dotColor: 'bg-pink-500',
  },
  reformer: {
    icon: Wrench,
    gradient: 'from-cyan-500 via-blue-500 to-indigo-400',
    glow: 'rgba(6, 182, 212, 0.4)',
    orb1: 'bg-cyan-500/20',
    orb2: 'bg-blue-500/15',
    orb3: 'bg-indigo-400/10',
    bar: 'from-cyan-500 to-blue-400',
    iconColor: 'text-cyan-400',
    dotColor: 'bg-cyan-500',
  },
};

// ── Loading Screen ───────────────────────────────────────
function LoadingScreen({ goal = 'muscle' }) {
  const { t } = useTranslation();
  const steps = t('loading.steps') || [];
  const safeSteps = Array.isArray(steps) && steps.length > 0 ? steps : ['Preparing your plan...'];
  const [currentStep, setCurrentStep] = useState(0);

  const theme = GOAL_THEMES[goal] || GOAL_THEMES.muscle;
  const GoalIcon = theme.icon;

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= safeSteps.length - 1) {
          clearInterval(interval);
          return prev;
        }
        return prev + 1;
      });
    }, 450);
    return () => clearInterval(interval);
  }, [safeSteps.length]);

  const progress = ((currentStep + 1) / safeSteps.length) * 100;
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center px-4 relative overflow-hidden">

      {/* ── Animated Background Orbs ── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <motion.div
          className={`absolute w-[500px] h-[500px] rounded-full ${theme.orb1} blur-[120px]`}
          animate={{
            x: ['-20%', '10%', '-20%'],
            y: ['-10%', '20%', '-10%'],
          }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          style={{ top: '-15%', left: '-10%' }}
        />
        <motion.div
          className={`absolute w-[400px] h-[400px] rounded-full ${theme.orb2} blur-[100px]`}
          animate={{
            x: ['10%', '-15%', '10%'],
            y: ['10%', '-10%', '10%'],
          }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          style={{ bottom: '-10%', right: '-5%' }}
        />
        <motion.div
          className={`absolute w-[300px] h-[300px] rounded-full ${theme.orb3} blur-[80px]`}
          animate={{
            x: ['-5%', '15%', '-5%'],
            y: ['15%', '-5%', '15%'],
          }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          style={{ top: '40%', left: '50%', transform: 'translateX(-50%)' }}
        />
      </div>

      {/* ── Floating Particles ── */}
      <div className="absolute inset-0 pointer-events-none">
        {Array.from({ length: 20 }).map((_, i) => (
          <motion.div
            key={i}
            className={`absolute w-1 h-1 rounded-full ${theme.dotColor}`}
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
            animate={{
              y: [0, -30 - Math.random() * 40, 0],
              opacity: [0, 0.6, 0],
              scale: [0, 1 + Math.random(), 0],
            }}
            transition={{
              duration: 3 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 3,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* ── Content ── */}
      <div className="relative z-10 flex flex-col items-center">

        {/* Goal Icon */}
        <motion.div
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.2 }}
          className="mb-6"
        >
          <div className="relative">
            {/* Pulsing ring */}
            <motion.div
              className="absolute inset-0 w-20 h-20 rounded-2xl border border-white/10"
              animate={{ scale: [1, 1.25, 1], opacity: [0.4, 0, 0.4] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            />
            <div
              className="w-20 h-20 rounded-2xl flex items-center justify-center backdrop-blur-sm border border-white/10"
              style={{
                background: 'rgba(15, 23, 42, 0.7)',
                boxShadow: `0 0 40px ${theme.glow}`,
              }}
            >
              <motion.div
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              >
                <GoalIcon size={36} className={theme.iconColor} strokeWidth={1.5} />
              </motion.div>
            </div>
          </div>
        </motion.div>

        {/* Title */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.6 }}
          className={`text-3xl md:text-4xl font-extrabold font-outfit tracking-tight text-center mb-2 bg-gradient-to-r ${theme.gradient} bg-clip-text text-transparent`}
        >
          FULL BALANCE
        </motion.h1>

        {/* Subtitle — Goal name */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-sm text-slate-400 font-outfit mb-8 tracking-wide"
        >
          {t(`loading.goalLabel.${goal}`) || goal}
        </motion.p>

        {/* Progress Bar */}
        <div className="w-64 sm:w-80 mb-5">
          <div className="h-1.5 rounded-full bg-slate-800/60 overflow-hidden backdrop-blur-sm">
            <motion.div
              className={`h-full rounded-full bg-gradient-to-r ${theme.bar}`}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            />
          </div>
        </div>

        {/* Step Text */}
        <AnimatePresence mode="wait">
          <motion.p
            key={currentStep}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="text-xs text-slate-500 font-outfit h-5"
          >
            {safeSteps[currentStep]}
          </motion.p>
        </AnimatePresence>

        {/* Loading Dots */}
        <div className="flex items-center gap-1.5 mt-5">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className={`w-1.5 h-1.5 rounded-full ${theme.dotColor}`}
              animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.3, 0.8] }}
              transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.15 }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Static SEO handoff ───────────────────────────────────
// Prerendered pages ship their content in #seo-static next to #root. While the
// app restores the session or loads a route chunk we keep that content on
// screen instead of a spinner, and remove it in the same commit that mounts
// the interactive page.
const hasStaticSeo = () => typeof document !== 'undefined' && Boolean(document.getElementById('seo-static'));

function StaticSeoCleanup() {
  useLayoutEffect(() => {
    document.getElementById('seo-static')?.remove();
  }, []);
  return null;
}

const removeStaticSeo = () => document.getElementById('seo-static')?.remove();

// ── Suspense fallback ────────────────────────────────────
function PageLoader() {
  if (hasStaticSeo()) return null;
  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
    </div>
  );
}

// ── Guest start: opens the questionnaire without a sign-up step ──
function GuestStarter({ onStart }) {
  useEffect(() => { onStart(); }, []);
  return <PageLoader />;
}

// ── Protected Route ──────────────────────────────────────
function ProtectedRoute({ user, plan, children, requirePlan = false }) {
  if (!user) return <Navigate to="/auth" replace />;
  if (requirePlan && !plan) return <Navigate to="/onboarding" replace />;
  return children;
}

// ── App Content (inside Router) ──────────────────────────
function AppContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const { lang } = useTranslation();
  const [user, setUser] = useState(null);
  const [plan, setPlan] = useState(null);
  const [pendingFormData, setPendingFormData] = useState(null);
  const [onboardingInitialData, setOnboardingInitialData] = useState(null);
  const [onboardingResetKey, setOnboardingResetKey] = useState(0);
  const [showTour, setShowTour] = useState(false);

  // Upgrade stale plans at load time
  const goalMap = {
    'Kas Gelişimi': 'muscle', 'Yağ Yakımı': 'fat_loss', 'Meditasyon': 'meditation',
    'Muscle Growth': 'muscle', 'Fat Loss': 'fat_loss', 'Meditation': 'meditation',
    'Crecimiento Muscular': 'muscle', 'Quema de Grasa': 'fat_loss', 'Meditación': 'meditation',
    'Yoga': 'yoga', 'Pilates': 'pilates', 'Reformer': 'reformer',
  };
  const upgradePlanIfNeeded = async (savedPlan, email) => {
    if ((savedPlan.planVersion || 0) < PLAN_VERSION) {
      const { generatePlan, localizePlan } = await loadPlanEngine();
      const userMetrics = {
        name: savedPlan.userName, age: savedPlan.userAge, gender: savedPlan.userGender,
        height: savedPlan.userHeight, weight: savedPlan.userWeight,
        bodyFatPercentage: savedPlan.userBodyFat, experience: savedPlan.userExperience,
        activityLevel: savedPlan.userActivityLevel, primaryGoal: goalMap[savedPlan.goal] || 'muscle',
        workSchedule: savedPlan.userWorkSchedule, budget: savedPlan.userBudget,
        trainingEnvironment: savedPlan.trainingEnvironment,
        healthConditions: savedPlan.healthConditions || ['none'],
        allergies: savedPlan.allergies || ['none'],
        focusAreas: savedPlan.focusAreas || [],
        trainingDaysPerWeek: savedPlan.trainingDaysPerWeek || null,
      };
      const targetLang = savedPlan.lang || lang || 'tr';
      const rawPlan = generatePlan(userMetrics, savedPlan.phase || 0, targetLang);
      const newPlan = { ...savedPlan, ...localizePlan(rawPlan, targetLang) };
      setPlan(newPlan);
      savePlan(newPlan, email).catch(() => {});
      return newPlan;
    }
    // Saved English/Spanish plans can still hold Turkish session names from
    // before a translation was added. Re-translate the visible text only; the
    // exercises and any adaptations stay exactly as saved.
    const planLang = savedPlan.lang || lang;
    if (planLang && planLang !== 'tr' && TURKISH_TEXT.test(JSON.stringify([savedPlan.workoutSplit || [], (savedPlan.dailyNutrition || []).map((day) => day.focus)]))) {
      const { localizePlan } = await loadPlanEngine();
      const { workoutSplit, dailyNutrition } = localizePlan(savedPlan, planLang);
      if (JSON.stringify([workoutSplit, dailyNutrition]) !== JSON.stringify([savedPlan.workoutSplit, savedPlan.dailyNutrition])) {
        const translated = { ...savedPlan, workoutSplit, ...(dailyNutrition ? { dailyNutrition } : {}) };
        setPlan(translated);
        savePlan(translated, email).catch(() => {});
        return translated;
      }
    }
    setPlan(savedPlan);
    return savedPlan;
  };
  const [isRestoring, setIsRestoring] = useState(true);

  // Restore session on mount
  useEffect(() => {
    captureAcquisitionContext(lang);
    initAnalytics(lang);
    const referralCode = new URLSearchParams(window.location.search).get('ref');
    if (referralCode && /^[A-Z0-9]{4,16}$/i.test(referralCode)) {
      try { localStorage.setItem('fb_referred_by', referralCode.toUpperCase()); } catch { /* Optional attribution. */ }
      trackReferral();
    }
    const creatorCode = new URLSearchParams(window.location.search).get('creator')
      || new URLSearchParams(window.location.search).get('creator_code');
    if (creatorCode && /^[A-Z0-9_-]{4,40}$/i.test(creatorCode)) {
      trackEvent('creator_link_opened', {
        creatorCode: creatorCode.toUpperCase(),
        source: 'creator_link',
      });
    }
    const restoreSession = async () => {
      const currentPath = window.location.pathname;
      const urlHash = window.location.hash;

      // ── Handle OAuth callback: if we landed on /auth with hash tokens ──
      // Supabase implicit flow returns tokens in URL hash (#access_token=...)
      // detectSessionInUrl should handle this, but we ensure it by calling getSession after a small delay
      if (currentPath === '/auth' && (urlHash.includes('access_token') || urlHash.includes('refresh_token'))) {
        // Give Supabase client time to detect and parse the URL hash
        await new Promise(r => setTimeout(r, 500));
      }

      try {
        const sessionData = await getSession();
        if (sessionData?.user) {
          const u = sessionData.user;
          identifyUser(u.id, lang);
          trackPendingAuthCompletion();
          const userData = { name: u.name, email: u.email, id: u.id, isGuest: Boolean(u.isGuest) };
          setUser(userData);
          try { localStorage.setItem('shredmatrix_user', JSON.stringify(userData)); } catch (err) { console.warn('[App]', err?.message || err); }
          const savedPlan = await loadPlan(u.email);
          const coachReturn = takeCoachReturn(currentPath);
          if (coachReturn) {
            if (savedPlan) await upgradePlanIfNeeded(savedPlan, u.email);
            navigate(coachReturn, { replace: true });
            setIsRestoring(false);
            return;
          }
          if (savedPlan) {
            await upgradePlanIfNeeded(savedPlan, u.email);
            if (!['/dashboard', '/admin'].includes(currentPath) && !isPublicContentPath(currentPath)) navigate('/dashboard', { replace: true });
          } else {
            if (!['/onboarding', '/loading', '/admin'].includes(currentPath) && !isPublicContentPath(currentPath)) navigate('/onboarding', { replace: true });
          }
        } else if (!isSupabaseReady()) {
          // Offline/local-only fallback when Supabase is not configured.
          try {
            const cachedUser = JSON.parse(localStorage.getItem('shredmatrix_user'));
            if (cachedUser?.email) {
              setUser(cachedUser);
              const savedPlan = await loadPlan(cachedUser.email);
              if (savedPlan) {
                await upgradePlanIfNeeded(savedPlan, cachedUser.email);
                if (!['/dashboard', '/admin'].includes(currentPath) && !isPublicContentPath(currentPath)) navigate('/dashboard', { replace: true });
              } else {
                if (!['/onboarding', '/loading', '/admin'].includes(currentPath) && !isPublicContentPath(currentPath)) navigate('/onboarding', { replace: true });
              }
            }
          } catch (err) { console.warn('[App]', err?.message || err); }
        } else {
          try { localStorage.removeItem('shredmatrix_user'); } catch (err) { console.warn('[App]', err?.message || err); }
        }
      } catch (err) {
        console.warn('[App]', err?.message || err);
      }
      setIsRestoring(false);
    };

    restoreSession();

    // Listen for auth state changes
    const subscription = onAuthStateChange((event, userData) => {
      if (event === 'SIGNED_IN' && userData) {
        identifyUser(userData.id, lang);
        const u = { name: userData.name, email: userData.email, id: userData.id, isGuest: Boolean(userData.isGuest) };
        setUser(u);
        try { localStorage.setItem('shredmatrix_user', JSON.stringify(u)); } catch (err) { console.warn('[App]', err?.message || err); }
      } else if (event === 'SIGNED_OUT') {
        clearAnalyticsIdentity();
        setUser(null);
        setPlan(null);
        try { localStorage.removeItem('shredmatrix_user'); } catch (err) { console.warn('[App]', err?.message || err); }
        navigate('/', { replace: true });
      }
    });

    return () => subscription?.unsubscribe?.();
  }, []);

  useEffect(() => {
    trackPageView(document.title, location.pathname);
  }, [location.pathname]);

  // Safety net for the prerendered block: the marketing hero must never sit
  // above a signed-in member's app, a non-home route, or a slow route chunk.
  useEffect(() => {
    if (user || location.pathname !== '/') removeStaticSeo();
  }, [user, location.pathname]);
  useEffect(() => {
    if (isRestoring) return undefined;
    const timer = setTimeout(removeStaticSeo, 4000);
    return () => clearTimeout(timer);
  }, [isRestoring]);

  useEffect(() => {
    if (!user?.id) return;
    recordActivityDay().catch((error) => console.warn('[Retention]', error?.message || error));
  }, [user?.id, location.pathname]);

  // Regenerate plan when language changes
  useEffect(() => {
    if (!plan || plan.lang === lang) return;
    let cancelled = false;
    const userMetrics = {
      name: plan.userName, age: plan.userAge, gender: plan.userGender,
      height: plan.userHeight, weight: plan.userWeight,
      bodyFatPercentage: plan.userBodyFat, experience: plan.userExperience,
      activityLevel: plan.userActivityLevel, primaryGoal: goalMap[plan.goal] || 'muscle',
      workSchedule: plan.userWorkSchedule, budget: plan.userBudget,
      trainingEnvironment: plan.trainingEnvironment,
      healthConditions: plan.healthConditions || ['none'],
      allergies: plan.allergies || ['none'],
      focusAreas: plan.focusAreas || [],
      trainingDaysPerWeek: plan.trainingDaysPerWeek || null,
    };
    loadPlanEngine().then(({ generatePlan, localizePlan }) => {
      if (cancelled) return;
      const rawPlan = generatePlan(userMetrics, plan.phase || 0, lang);
      // A language switch must not wipe the 28-day challenge, adaptation history or plan age.
      const newPlan = {
        ...localizePlan(rawPlan, lang),
        ...(plan.challenge28 ? { challenge28: plan.challenge28 } : {}),
        ...(plan.adaptationHistory ? { adaptationHistory: plan.adaptationHistory } : {}),
        ...(plan.createdAt ? { createdAt: plan.createdAt } : {}),
      };
      setPlan(newPlan);
      savePlan(newPlan, user?.email).catch(() => {});
    }).catch((error) => console.warn('[App]', error?.message || error));
    return () => { cancelled = true; };
  }, [lang]);

  const planBuildRef = useRef(false);
  // Handle loading → dashboard transition
  useEffect(() => {
    if (location.pathname === '/loading' && pendingFormData) {
      const timer = setTimeout(async () => {
        // The effect can re-run while the engine loads (a sign-in event replaces
        // `user`); build and save the plan once.
        if (planBuildRef.current) return;
        planBuildRef.current = true;
        const { generatePlan, localizePlan } = await loadPlanEngine().finally(() => { planBuildRef.current = false; });
        const rawPlan = generatePlan(pendingFormData, 0, lang);
        // Updating an existing plan keeps the member's 28-day challenge progress.
        const generatedPlan = {
          ...localizePlan(rawPlan, lang),
          ...(plan?.challenge28 ? { challenge28: plan.challenge28 } : {}),
        };
        setPlan(generatedPlan);

        // Save plan to Supabase/localStorage
        savePlan(generatedPlan, user?.email)
          .then(() => trackPlanCreated({
            language: generatedPlan.lang || lang,
            goal: generatedPlan.goal || 'unknown',
            environment: generatedPlan.trainingEnvironment || 'unknown',
          }))
          .catch(() => {});

        setPendingFormData(null);
        navigate('/dashboard', { replace: true });

        // The guide is available on demand from Profile; keep the first plan visible.
      }, 250);

      return () => clearTimeout(timer);
    }
  }, [location.pathname, pendingFormData, user, lang]);

  const handleAuth = async (userData) => {
    identifyUser(userData.id, lang);
    setUser(userData);
    // Persist user info as fallback (in case Supabase session isn't ready)
    try { localStorage.setItem('shredmatrix_user', JSON.stringify(userData)); } catch (err) { console.warn('[App]', err?.message || err); }
    try {
      const savedPlan = await loadPlan(userData.email);
      const coachReturn = location.pathname === '/coach' ? '/coach' + window.location.search : takeCoachReturn(location.pathname);
      if (coachReturn) {
        if (savedPlan) await upgradePlanIfNeeded(savedPlan, userData.email);
        try { sessionStorage.removeItem('fb_coach_return'); } catch { /* Optional return hint. */ }
        navigate(coachReturn, { replace: true });
        return;
      }
      if (savedPlan) {
        await upgradePlanIfNeeded(savedPlan, userData.email);
        if (location.pathname !== '/dashboard') navigate('/dashboard', { replace: true });
      } else {
        if (location.pathname !== '/onboarding') navigate('/onboarding', { replace: true });
      }
    } catch (err) { console.warn('[App]', err?.message || err);
      if (location.pathname !== '/onboarding') navigate('/onboarding', { replace: true });
    }
  };

  const handleSubmit = (formData) => {
    trackGeneratePlan({
      goalType: formData.primaryGoal,
      environment: formData.trainingEnvironment,
      language: lang,
    });
    setOnboardingInitialData(null);
    setPendingFormData(formData);
    navigate('/loading', { replace: true });
  };

  const handleBack = () => {
    if (plan) {
      setOnboardingInitialData({
        name: plan.userName,
        age: plan.userAge,
        gender: plan.userGender,
        height: plan.userHeight,
        weight: plan.userWeight,
        bodyFatPercentage: plan.userBodyFat,
        experience: plan.userExperience,
        activityLevel: plan.userActivityLevel,
        primaryGoal: goalMap[plan.goal] || 'muscle',
        trainingEnvironment: plan.trainingEnvironment,
        workSchedule: plan.userWorkSchedule || ['flexible'],
        budget: plan.userBudget || 'moderate',
        healthConditions: plan.healthConditions || ['none'],
        allergies: plan.allergies || ['none'],
        focusAreas: plan.focusAreas || [],
        trainingDaysPerWeek: plan.trainingDaysPerWeek || null,
      });
    }
    try { localStorage.removeItem('fb_onboarding_draft'); } catch (err) { console.warn('[App]', err?.message || err); }
    setOnboardingResetKey((key) => key + 1);
    navigate('/onboarding', { replace: true });
  };

  // A visitor who starts the questionnaire gets a guest account right away, so
  // the plan and logs are saved under their own id before they choose to sign up.
  const guestStartRef = useRef(false);
  const startGuest = async () => {
    if (guestStartRef.current) return;
    guestStartRef.current = true;
    try {
      const guest = await startGuestSession(lang);
      if (!guest?.id) throw new Error('guest_unavailable');
      identifyUser(guest.id, lang);
      trackEvent('guest_started', { language: lang });
      setUser({ name: '', email: '', id: guest.id, isGuest: true });
    } catch (err) {
      console.warn('[App] guest start failed', err?.message || err);
      // Hide the "no sign-up" button on the auth screen for this visit.
      try { sessionStorage.setItem('fb_guest_unavailable', '1'); } catch { /* Optional hint. */ }
      navigate('/auth?mode=register', { replace: true });
    } finally {
      guestStartRef.current = false;
    }
  };

  const handleAccountSaved = ({ email, name }) => {
    setUser((current) => {
      if (!current) return current;
      const next = { ...current, email, name: name || current.name, isGuest: false };
      try { localStorage.setItem('shredmatrix_user', JSON.stringify(next)); } catch { /* Optional cache. */ }
      return next;
    });
    trackSignUp('guest_upgrade');
  };

  const handleLogout = async () => {
    if (user?.isGuest) {
      const warning = lang === 'tr'
        ? 'Hesabını kaydetmeden çıkarsan planın ve kayıtların bu cihazdan silinir. Yine de çıkılsın mı?'
        : lang === 'es'
          ? 'Si sales sin guardar tu cuenta, perderás tu plan y tus registros. ¿Salir de todos modos?'
          : 'If you sign out without saving your account, your plan and logs will be lost. Sign out anyway?';
      if (!window.confirm(warning)) return;
    }
    await authSignOut();
    clearAnalyticsIdentity();
    setUser(null);
    setPlan(null);
    try { localStorage.removeItem('shredmatrix_user'); } catch (err) { console.warn('[App]', err?.message || err); }
    navigate('/', { replace: true });
  };

  const handlePlanUpdate = async (newPlan) => {
    setPlan(newPlan);
    await savePlan(newPlan, user?.email);
  };

  const pageTransition = { duration: 0.4, ease: [0.22, 1, 0.36, 1] };

  if (isRestoring) return <PageLoader />;

  return (
    <>
      <OfflineBanner />
      <Suspense fallback={<PageLoader />}>
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/coach" element={<CoachPage user={user} onAuth={handleAuth} />} />
            <Route path="/reviews" element={<ReviewsPage language="tr" />} />
            <Route path="/en/reviews" element={<ReviewsPage language="en" />} />
            <Route path="/es/opiniones" element={<ReviewsPage language="es" />} />
            <Route path="/" element={
              <motion.div key="landing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <LandingPage onStart={() => navigate('/onboarding')} />
              </motion.div>
            } />

            <Route path="/auth" element={
              user && plan && !user.isGuest ? <Navigate to="/dashboard" replace /> :
              <motion.div key="auth" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <AuthScreen onAuth={handleAuth} onBack={() => navigate('/')} />
              </motion.div>
            } />

            <Route path="/onboarding" element={
              !user ? <GuestStarter onStart={startGuest} /> :
              <ProtectedRoute user={user}>
                <motion.div key="onboarding" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                  <Onboarding
                    onSubmit={handleSubmit}
                    initialData={onboardingInitialData}
                    resetDraftKey={onboardingResetKey}
                    defaultName={user?.name || ''}
                    onLogin={user?.isGuest && !plan ? () => navigate('/auth?mode=login') : null}
                  />
                </motion.div>
              </ProtectedRoute>
            } />

            <Route path="/loading" element={
              !user ? <Navigate to="/auth" replace /> :
              !pendingFormData ? <Navigate to={plan ? '/dashboard' : '/onboarding'} replace /> :
                <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={pageTransition}>
                  <LoadingScreen goal={pendingFormData.primaryGoal || 'muscle'} />
                </motion.div>
            } />

            <Route path="/dashboard" element={
              <ProtectedRoute user={user} plan={plan} requirePlan>
                <motion.div key="dashboard" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                  <Dashboard plan={plan} user={user} onBack={handleBack} onLogout={handleLogout} onPlanUpdate={handlePlanUpdate} onShowGuide={() => setShowTour(true)} onAccountSaved={handleAccountSaved} />
                </motion.div>
              </ProtectedRoute>
            } />

            <Route path="/privacy" element={
              <motion.div key="privacy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <PrivacyPolicy />
              </motion.div>
            } />

            <Route path="/terms" element={
              <motion.div key="terms" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <TermsOfService />
              </motion.div>
            } />

            <Route path="/contact" element={
              <motion.div key="contact" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <ContactPage user={user} />
              </motion.div>
            } />

            {['/blog', '/en/blog', '/es/blog'].map((path) => <Route key={path} path={path} element={
              <motion.div key="blog" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <BlogIndex />
              </motion.div>
            } />)}

            {['/blog/:slug', '/en/blog/:slug', '/es/blog/:slug'].map((path) => <Route key={path} path={path} element={
              <motion.div key="blog-article" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <BlogArticle />
              </motion.div>
            } />)}

            <Route path="/editorial-policy" element={
              <motion.div key="editorial-policy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <EditorialPolicy />
              </motion.div>
            } />

            {['/kurucu-tolga-deveci', '/en/founder-tolga-deveci', '/es/fundador-tolga-deveci'].map((path) => (
              <Route key={path} path={path} element={
                <motion.div key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                  <FounderPage />
                </motion.div>
              } />
            ))}

            {['/fiyatlandirma', '/en/pricing', '/es/precios'].map((path) => (
              <Route key={path} path={path} element={
                <motion.div key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                  <PricingPage />
                </motion.div>
              } />
            ))}

            {['/iade-politikasi', '/en/refund-policy', '/es/politica-de-reembolso'].map((path) => (
              <Route key={path} path={path} element={
                <motion.div key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                  <RefundPolicy />
                </motion.div>
              } />
            ))}

            <Route path="/pay" element={<PayPage />} />

            {SEO_PAGE_SLUGS.map((slug) => (
              <Route
                key={slug}
                path={`/${slug}`}
                element={
                  <motion.div key={slug} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                    <SeoLandingPage slug={slug} />
                  </motion.div>
                }
              />
            ))}

            <Route path="/en/*" element={
              <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <InternationalLandingPage pathname={location.pathname} />
              </motion.div>
            } />

            <Route path="/es/*" element={
              <motion.div key={location.pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={pageTransition}>
                <InternationalLandingPage pathname={location.pathname} />
              </motion.div>
            } />

            {/* The Strava integration was retired; old links land on the dashboard. */}
            <Route path="/strava/callback" element={<Navigate to="/dashboard" replace />} />

            <Route path="/admin" element={
              <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
                <AdminPanel user={user} />
              </Suspense>
            } />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
        <StaticSeoCleanup />
      </Suspense>

      {user && (
        <Suspense fallback={null}>
          <SupportResolutionNotice user={user} />
        </Suspense>
      )}

      <PasswordRecoveryPrompt />

      <AnalyticsConsent
        active={Boolean(user && plan && location.pathname === '/dashboard' && !showTour)}
      />

      {/* Onboarding Tour Overlay */}
      <AnimatePresence>
        {showTour && (
          <Suspense fallback={null}>
            <OnboardingTour onClose={() => setShowTour(false)} />
          </Suspense>
        )}
      </AnimatePresence>
    </>
  );
}

// ── Root App ─────────────────────────────────────────────
export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AppContent />
          <InstallPrompt />
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
