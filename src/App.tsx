import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Bookmark,
  CalendarDays,
  Check,
  Clock3,
  Flower2,
  Home,
  Lock,
  Mail,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  UserRound,
  Users,
} from "lucide-react";
import "./App.css";
import {
  categoryLabels,
  classMap,
  difficultyLabels,
  instructorMap,
  memberships,
  sessions as seededSessions,
  studioInfo,
  yogaClasses,
} from "./data/anandaData";
import { AuthApiError, authApi, clearStoredAccessToken, getStoredAccessToken, storeAccessToken } from "./lib/authApi";
import type { AuthenticatedUser } from "./lib/authApi";
import type {
  AuthMethod,
  ClassCategory,
  DifficultyLevel,
  ScheduledSession,
  YogaClass,
} from "./data/types";

type Language = "en" | "ar";
type FlowStep = "auth" | "onboarding" | "goals" | "recommendations" | "details" | "schedule" | "payment" | "confirmation";
type AuthMode = "signup" | "signin" | "phone";
type PhoneStep = "enter" | "verify";
type NoticeTone = "success" | "warning";
type GoalId = "relax" | "strength" | "flexibility";
type PaymentMethodId = "apple-pay" | "card" | "tabby" | "tamara";
type BookingOutcome = "confirmed" | "waitlisted";
type OnboardingSlideId = "focus" | "match" | "book";
type BottomTabId = "home" | "schedule" | "community" | "profile";

interface AuthFormState {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  phone: string;
  otp: string;
}

interface AuthNotice {
  tone: NoticeTone;
  text: string;
}

interface SocialProvider {
  id: Extract<AuthMethod, "google" | "apple" | "facebook">;
  label: string;
  badge: string;
  accent: string;
  helperEn: string;
  helperAr: string;
}

interface GoalOption {
  id: GoalId;
  color: string;
}

interface PaymentMethodOption {
  id: PaymentMethodId;
  accent: string;
  badge: string;
}

interface ConfirmedBooking {
  classId: string;
  sessionId: string;
  packageId: string;
  paymentMethod: PaymentMethodId;
  status: BookingOutcome;
  memberName: string;
}

interface RecommendedClass {
  yogaClass: YogaClass;
  matchingGoals: GoalId[];
  nextSession: ScheduledSession;
  classSessions: ScheduledSession[];
  score: number;
}
interface OnboardingPreviewCard {
  title: string;
  description: string;
  accent?: string;
}

interface OnboardingSlide {
  id: OnboardingSlideId;
  label: string;
  color: string;
  title: string;
  description: string;
  points: [string, string];
  previewTitle: string;
  previewCards: OnboardingPreviewCard[];
  note: string;
}

interface OnboardingContent {
  eyebrow: string;
  title: string;
  description: string;
  helper: string;
  skip: string;
  next: string;
  start: string;
  reassurance: string;
  welcome: (name: string) => string;
  slides: OnboardingSlide[];
}

const guidedSteps: FlowStep[] = [
  "goals",
  "recommendations",
  "details",
  "schedule",
  "payment",
  "confirmation",
];

const defaultAuthFormState: AuthFormState = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  phone: "",
  otp: "",
};

const demoOtpCode = "2468";
const onboardingStorageKey = "ananda-onboarding-complete";

const anandaLogoUrl = "https://anadayogastudio.com/wp-content/uploads/2024/10/ananda-logo@4x.png";
const socialProviders: SocialProvider[] = [
  {
    id: "google",
    label: "Google",
    badge: "G",
    accent: "#DB4437",
    helperEn: "Fast sign in for the guided booking flow",
    helperAr: "دخول سريع لبدء الحجز الموجّه",
  },
  {
    id: "apple",
    label: "Apple",
    badge: "",
    accent: "#111827",
    helperEn: "Native-feeling access for iPhone-style checkout",
    helperAr: "دخول طبيعي يناسب تجربة شبيهة بتطبيق iPhone",
  },
  {
    id: "facebook",
    label: "Facebook",
    badge: "f",
    accent: "#1877F2",
    helperEn: "Social login for community members",
    helperAr: "دخول اجتماعي لأعضاء المجتمع",
  },
];

const introSocialProviders = socialProviders;

const goalOptions: GoalOption[] = [
  { id: "relax", color: "#9277b3" },
  { id: "strength", color: "#be6d62" },
  { id: "flexibility", color: "#7f8f54" },
];

const paymentMethodOptions: PaymentMethodOption[] = [
  { id: "apple-pay", accent: "#111827", badge: "" },
  { id: "card", accent: "#8c6f57", badge: "CARD" },
  { id: "tabby", accent: "#4c9b82", badge: "T" },
  { id: "tamara", accent: "#6f84a6", badge: "TM" },
];

const goalCategoryMap: Record<GoalId, ClassCategory[]> = {
  relax: ["yin", "meditation", "pranayama", "sound-healing"],
  strength: ["hatha", "vinyasa", "sivananda"],
  flexibility: ["flexibility", "yin", "hatha"],
};

const arabicCategoryLabels: Record<ClassCategory, string> = {
  hatha: "هاثا",
  sivananda: "سيفاناندا",
  yin: "ين",
  vinyasa: "فينياسا",
  pranayama: "براناياما",
  meditation: "تأمل",
  "sound-healing": "شفاء بالصوت",
  flexibility: "مرونة",
  private: "خاص",
};

const arabicDifficultyLabels: Record<DifficultyLevel, string> = {
  beginner: "مبتدئ",
  intermediate: "متوسط",
  advanced: "متقدم",
  all: "كل المستويات",
};

const classDescriptionAr: Record<string, string> = {
  "traditional-hatha": "حصة متوازنة تعتمد على الأسانا الكلاسيكية، والوعي بالتنفس، وسلامة المحاذاة، والثبات الذهني.",
  "sivananda-flow": "تسلسل منظم يشمل تحيات الشمس، والانقلابات، والاسترخاء، والتنفس الموجّه لزيادة الصفاء والتوازن.",
  "yin-reset": "وضعيات أرضية ثابتة لوقت أطول تساعد على إرخاء اللفافة العميقة، وتهدئة الذهن، واستعادة المرونة.",
  "vinyasa-breath": "ممارسة انسيابية تربط بين التنفس والحركة لبناء القوة والحرارة والتحمل وتحسين المزاج.",
  "pranayama-stillness": "طقس تنفّس موجّه مع وضعيات جلوس وتنظيم للجهاز العصبي وتهيئة للتأمل.",
  "crystal-bowl-journey": "تجربة شفاء صوتي غامرة تمتزج فيها الحركة الاسترخائية والتنفس والاسترخاء الموجّه.",
  "core-split-lab": "تدريب مركّز لبناء قوة الجذع وفتح أوتار الركبة والتقدم نحو الفرونت سبلت.",
  "private-healing": "جلسة فردية أو لمجموعة صغيرة مصممة للتعافي أو للأهداف الخاصة أو لتجربة أكثر خصوصية.",
};

const shortDateOptions: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
};

const longDateOptions: Intl.DateTimeFormatOptions = {
  weekday: "long",
  month: "long",
  day: "numeric",
};

const timeOptions: Intl.DateTimeFormatOptions = {
  hour: "numeric",
  minute: "2-digit",
};

function getLocale(language: Language) {
  return language === "ar" ? "ar-SA" : "en-US";
}

function formatCount(value: number, language: Language) {
  return new Intl.NumberFormat(getLocale(language)).format(value);
}

function formatCurrency(value: number, language: Language) {
  return new Intl.NumberFormat(getLocale(language), {
    style: "currency",
    currency: "SAR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(
  date: string,
  language: Language,
  options: Intl.DateTimeFormatOptions = shortDateOptions,
) {
  return new Intl.DateTimeFormat(getLocale(language), options).format(new Date(`${date}T00:00:00`));
}

function formatTime(date: string, time: string, language: Language) {
  return new Intl.DateTimeFormat(getLocale(language), timeOptions).format(new Date(`${date}T${time}:00`));
}

function formatDuration(minutes: number, language: Language) {
  return language === "ar" ? `${formatCount(minutes, language)} دقيقة` : `${minutes} min`;
}

function sessionSort(a: ScheduledSession, b: ScheduledSession) {
  return `${a.date}${a.startTime}`.localeCompare(`${b.date}${b.startTime}`);
}

function getCategoryLabel(category: ClassCategory, language: Language) {
  return language === "ar" ? arabicCategoryLabels[category] : categoryLabels[category];
}

function getDifficultyLabel(level: DifficultyLevel, language: Language) {
  return language === "ar" ? arabicDifficultyLabels[level] : difficultyLabels[level];
}

function getClassDescription(yogaClass: YogaClass, language: Language) {
  return language === "ar" ? classDescriptionAr[yogaClass.id] ?? yogaClass.description : yogaClass.description;
}

function getSessionSnapshot(session: ScheduledSession) {
  const yogaClass = classMap[session.classId];
  const instructor = instructorMap[session.instructorId];
  const capacity = yogaClass.maxCapacity;
  const remaining = Math.max(capacity - session.enrolled, 0);

  return {
    ...session,
    yogaClass,
    instructor,
    capacity,
    remaining,
  };
}

function getAvailabilityLabel(session: ReturnType<typeof getSessionSnapshot>, language: Language) {
  if (session.status === "cancelled") {
    return language === "ar" ? "ملغي" : "Cancelled";
  }

  if (session.remaining === 0) {
    return session.waitlist > 0
      ? language === "ar"
        ? `${formatCount(session.waitlist, language)} انتظار`
        : `${session.waitlist} waitlist`
      : language === "ar"
        ? "مكتمل"
        : "Fully booked";
  }

  return language === "ar"
    ? `${formatCount(session.remaining, language)} أماكن متبقية`
    : `${session.remaining} spots left`;
}

function formatSessionsIncluded(value: number | "unlimited", language: Language) {
  if (value === "unlimited") {
    return language === "ar" ? "حصص غير محدودة" : "Unlimited classes";
  }

  return language === "ar"
    ? `${formatCount(value, language)} حصص`
    : `${value} classes`;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function getFirstName(name: string) {
  return name.trim().split(" ").filter(Boolean)[0] ?? name;
}

function hasCompletedOnboarding() {
  if (typeof window === "undefined") {
    return false;
  }

  try {
    return window.localStorage.getItem(onboardingStorageKey) === "true";
  } catch {
    return false;
  }
}

function markOnboardingCompleted() {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(onboardingStorageKey, "true");
  } catch {
    // Ignore storage failures so onboarding can still continue.
  }
}

function getInitialFlowStep(): FlowStep {
  return getStoredAccessToken() || hasCompletedOnboarding() ? "auth" : "onboarding";
}

function getPostAuthFlowStep(): FlowStep {
  return "goals";
}

function getGoalContent(goal: GoalId, language: Language) {
  const isArabic = language === "ar";

  switch (goal) {
    case "relax":
      return {
        title: isArabic ? "استرخاء وتهدئة" : "Relax & reset",
        description: isArabic
          ? "أبحث عن جلسات هادئة تساعدني على التنفس وتخفيف التوتر."
          : "I want calming sessions that lower stress and slow me down.",
      };
    case "strength":
      return {
        title: isArabic ? "بناء القوة" : "Build strength",
        description: isArabic
          ? "أبحث عن حصص تنشّط الجسد وتبني الثبات والتحمل."
          : "I want classes that build stamina, stability, and strength.",
      };
    case "flexibility":
      return {
        title: isArabic ? "زيادة المرونة" : "Improve flexibility",
        description: isArabic
          ? "أبحث عن فتح الجسم وتحسين المدى الحركي والمرونة."
          : "I want more mobility, deeper release, and range of motion.",
      };
    default:
      return {
        title: goal,
        description: goal,
      };
  }
}

function getPaymentMethodContent(id: PaymentMethodId, language: Language) {
  const isArabic = language === "ar";

  switch (id) {
    case "apple-pay":
      return {
        title: "Apple Pay",
        description: isArabic ? "دفع سريع بتجربة تشبه تطبيقات iPhone" : "Fast checkout with a native iPhone feel",
      };
    case "card":
      return {
        title: isArabic ? "بطاقة ائتمانية أو مدى" : "Credit / debit card",
        description: isArabic ? "دفعة مباشرة ببطاقتك" : "Pay directly with a stored or new card",
      };
    case "tabby":
      return {
        title: "Tabby",
        description: isArabic ? "تقسيط مرن للباقات أو الدورات" : "Flexible installments for packages or premium bookings",
      };
    case "tamara":
      return {
        title: "Tamara",
        description: isArabic ? "خيار دفع مرن للحجوزات الأعلى" : "Flexible pay-later style option for higher-value bookings",
      };
    default:
      return {
        title: id,
        description: id,
      };
  }
}

function getGoalBenefits(selectedGoals: GoalId[], language: Language) {
  return selectedGoals.map((goal) => {
    if (goal === "relax") {
      return language === "ar"
        ? "تنفس أعمق، وإيقاع أهدأ، وتهدئة للجهاز العصبي."
        : "Slower pacing, deeper breathing, and nervous-system calming.";
    }

    if (goal === "strength") {
      return language === "ar"
        ? "سلاسل وقوف أقوى، وثبات أفضل، وتنشيط للجذع."
        : "Stronger standing work, more stability, and core activation.";
    }

    return language === "ar"
      ? "فتح للجسم، وإطالات أعمق، وتحسين للمدى الحركي."
      : "Mobility work, deeper release, and improved range of motion.";
  });
}

function getOnboardingContent(language: Language): OnboardingContent {
  const isArabic = language === "ar";

  return {
    eyebrow: isArabic ? "بداية موجّهة" : "Guided start",
    title: isArabic ? "ابدئي بهدوء واتركي للتطبيق توجيه الباقي" : "Start calm, then let the app guide the rest",
    description: isArabic
      ? "هذه الجولة السريعة توضّح كيف ينقلك أناندا من النية إلى الحجز بدون تصفح طويل."
      : "This short intro shows how Ananda moves you from intention to booking without making you browse everything first.",
    helper: isArabic ? "أقل من دقيقة" : "Under a minute",
    skip: isArabic ? "الانتقال لتسجيل الدخول" : "Skip to sign in",
    next: isArabic ? "متابعة" : "Continue",
    start: isArabic ? "الذهاب لتسجيل الدخول" : "Go to sign in",
    reassurance: isArabic
      ? "بعد هذه الجولة السريعة ستسجلين الدخول وتبدئين مباشرة في التدفق الموجّه."
      : "After this quick tour, you’ll sign in and move straight into the guided flow.",
    welcome: (name: string) => (isArabic ? `مرحباً ${name}، هذه أبسط بداية هادئة لك.` : `Hi ${name}, here’s the calmest way to get started.`),
    slides: [
      {
        id: "focus",
        label: isArabic ? "النية" : "Intention",
        color: "#9277b3",
        title: isArabic ? "ابدئي بهدف واحد واضح" : "Begin with one clear intention",
        description: isArabic
          ? "بدلاً من فتح قائمة مزدحمة، ستبدئين بما تريدينه اليوم."
          : "Instead of opening a crowded catalog, you start with the feeling you want today.",
        points: [
          isArabic ? "اختاري استرخاء أو قوة أو مرونة." : "Choose relax, strength, or flexibility.",
          isArabic ? "قرار واحد بسيط الآن، والتفاصيل لاحقاً." : "One simple decision now, more detail later.",
        ],
        previewTitle: isArabic ? "طرق شائعة للبدء" : "Popular ways to start",
        previewCards: [
          {
            title: isArabic ? "استرخاء" : "Relax",
            description: isArabic ? "هدوء وإعادة توازن" : "Slow down and reset",
            accent: "#9277b3",
          },
          {
            title: isArabic ? "قوة" : "Strength",
            description: isArabic ? "نشاط وثبات" : "Feel steady and energized",
            accent: "#be6d62",
          },
          {
            title: isArabic ? "مرونة" : "Flexibility",
            description: isArabic ? "فتح الجسم بسهولة" : "Open up and move easier",
            accent: "#7f8f54",
          },
        ],
        note: isArabic ? "يمكنك تغيير ذلك لاحقاً قبل الحجز." : "You can always adjust this before you book.",
      },
      {
        id: "match",
        label: isArabic ? "المطابقة" : "Best fit",
        color: "#be6d62",
        title: isArabic ? "شاهدي أفضل الحصص لك أولاً" : "See the best classes first",
        description: isArabic
          ? "سيقوم التطبيق بتضييق الخيارات وعرض الأنسب لك قبل أي خطوة إضافية."
          : "The app narrows the list for you and surfaces the clearest match before you do more work.",
        points: [
          isArabic ? "الحصص الأنسب تظهر أولاً." : "Best-fit classes come first.",
          isArabic ? "المستوى والمدربة والموعد القادم تظهر بنظرة واحدة." : "Level, teacher, and next time are visible at a glance.",
        ],
        previewTitle: isArabic ? "ما الذي سترينه مباشرة؟" : "What you’ll see right away",
        previewCards: [
          {
            title: isArabic ? "المستوى" : "Level",
            description: isArabic ? "واضح من البداية" : "Clear before you tap deeper",
            accent: "#be6d62",
          },
          {
            title: isArabic ? "المدربة" : "Teacher",
            description: isArabic ? "من تقود الحصة" : "Who will guide the class",
            accent: "#9277b3",
          },
          {
            title: isArabic ? "الموعد القادم" : "Next time",
            description: isArabic ? "أول موعد متاح" : "The first open session",
            accent: "#7f8f54",
          },
        ],
        note: isArabic ? "الهدف هنا بحث أقل وثقة أكبر." : "The goal is less searching and more confidence.",
      },
      {
        id: "book",
        label: isArabic ? "الحجز" : "Booking",
        color: "#7f8f54",
        title: isArabic ? "انتقلي من الاختيار إلى الحجز في تدفّق هادئ" : "Move from choice to booking in one calm flow",
        description: isArabic
          ? "بعد أن تجدي الحصة المناسبة، ستختارين الموعد وتدفعين وتحفظينها بدون تنقّل مربك."
          : "Once a class feels right, you choose a time, pay, and save it without jumping around the app.",
        points: [
          isArabic ? "اختاري جلسة واحدة أو باقة." : "Pick a session or package.",
          isArabic ? "أكدي الحجز ثم أضيفيه إلى التقويم." : "Confirm, then add it to your calendar.",
        ],
        previewTitle: isArabic ? "ما الذي يحدث بعد ذلك؟" : "What happens next",
        previewCards: [
          {
            title: isArabic ? "الموعد" : "Time",
            description: isArabic ? "اختاري الوقت الأنسب لك" : "Choose the slot that fits",
            accent: "#7f8f54",
          },
          {
            title: isArabic ? "الدفع" : "Payment",
            description: isArabic ? "خطوة دفع واضحة واحدة" : "One clear payment step",
            accent: "#be6d62",
          },
          {
            title: isArabic ? "التقويم" : "Calendar",
            description: isArabic ? "احفظي الحجز فوراً" : "Save the booking right away",
            accent: "#9277b3",
          },
        ],
        note: isArabic ? "بداية قصيرة الآن تجعل الباقي أخف وأسهل." : "A short setup now makes the rest feel lighter.",
      },
    ],
  };
}

function toCalendarStamp(date: string, time: string) {
  const [year, month, day] = date.split("-");
  const [hour, minute] = time.split(":");
  return `${year}${month}${day}T${hour}${minute}00`;
}

function createGoogleCalendarLink({
  title,
  details,
  location,
  date,
  startTime,
  endTime,
}: {
  title: string;
  details: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
}) {
  const dates = `${toCalendarStamp(date, startTime)}/${toCalendarStamp(date, endTime)}`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    details,
    location,
    dates,
    ctz: "Asia/Riyadh",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function createOutlookCalendarLink({
  title,
  details,
  location,
  date,
  startTime,
  endTime,
}: {
  title: string;
  details: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
}) {
  const start = `${date}T${startTime}:00`;
  const end = `${date}T${endTime}:00`;
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: title,
    body: details,
    location,
    startdt: start,
    enddt: end,
  });

  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}

function createIcsDataUri({
  title,
  details,
  location,
  date,
  startTime,
  endTime,
}: {
  title: string;
  details: string;
  location: string;
  date: string;
  startTime: string;
  endTime: string;
}) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const safeDetails = details.replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Ananda Yoga//Guided Flow//EN",
    "BEGIN:VEVENT",
    `UID:${toCalendarStamp(date, startTime)}@anandayoga.app`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Riyadh:${toCalendarStamp(date, startTime)}`,
    `DTEND;TZID=Asia/Riyadh:${toCalendarStamp(date, endTime)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${safeDetails}`,
    `LOCATION:${location}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\n");

  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

function getCopy(language: Language) {
  const isArabic = language === "ar";

  return {
    topbar: {
      title: isArabic ? studioInfo.nameAr : studioInfo.name,
    },
    common: {
      back: isArabic ? "رجوع" : "Back",
      signOut: isArabic ? "تسجيل الخروج" : "Sign out",
      price: isArabic ? "السعر" : "Price",
      package: isArabic ? "الباقة" : "Package",
      teacher: isArabic ? "المدربة" : "Teacher",
      schedule: isArabic ? "الموعد" : "Schedule",
      difficulty: isArabic ? "المستوى" : "Difficulty",
      duration: isArabic ? "المدة" : "Duration",
      paymentMethod: isArabic ? "طريقة الدفع" : "Payment method",
      location: isArabic ? "الموقع" : "Location",
      openSessions: isArabic ? "المواعيد القادمة" : "Upcoming sessions",
      startOver: isArabic ? "ابدئي من جديد" : "Start over",
      confirmed: isArabic ? "مؤكد" : "Confirmed",
      waitlist: isArabic ? "قائمة الانتظار" : "Waitlist",
      stepLabel: (index: number, total: number) =>
        isArabic ? `الخطوة ${formatCount(index, language)} من ${formatCount(total, language)}` : `Step ${index} of ${total}`,
    },
    auth: {
      eyebrow: isArabic ? "تسجيل الدخول أولاً" : "Login first",
      title: isArabic ? "ابدئي الرحلة بحساب عضو" : "Start the journey with a member account",
      description: isArabic
        ? "سجّلي الدخول أولاً، ثم سيأخذك التطبيق خلال خطوات موجّهة لاختيار أهدافك، واقتراح حصص مناسبة، وإتمام الحجز والدفع وإضافة الموعد للتقويم."
        : "Sign in first, then the app will guide you through your goals, suggested classes, booking, payment, and calendar handoff.",
      introWelcome: isArabic ? "مرحباً بعودتك" : "Welcome back",
      introSubtitle: isArabic ? "سجّلي الدخول لمتابعة رحلتك مع اليوغا" : "Login to continue your yoga journey",
      introPhoneCta: isArabic ? "تسجيل الدخول" : "Sign in",
      introOr: "OR",
      introSignUpPrompt: isArabic ? "ليس لديك حساب؟" : "Don’t have an account?",
      introSignUpAction: isArabic ? "إنشاء حساب" : "Sign up",
      introForgotPassword: isArabic ? "نسيت كلمة المرور؟" : "Forgot Password",
      introUsePhone: isArabic ? "استخدمي الجوال بدلاً من ذلك" : "Use phone instead",
      introSignInHint: isArabic ? "سننقلك إلى خطوات الحجز الموجّهة بعد تسجيل الدخول." : "You’ll continue into the guided booking flow after signing in.",
      stats: {
        guidedLabel: isArabic ? "تدفق موجّه" : "Guided flow",
        guidedValue: isArabic ? "٦ خطوات" : "6 steps",
        guidedFootnote: isArabic ? "من الدخول حتى التقويم" : "From login to calendar",
        smartLabel: isArabic ? "اقتراحات ذكية" : "Smart suggestions",
        smartValue: isArabic ? "حسب الهدف" : "Goal-based",
        smartFootnote: isArabic ? "استرخاء أو قوة أو مرونة" : "Relax, strength, or flexibility",
        mobileLabel: isArabic ? "واجهة تطبيق" : "App-style UI",
        mobileValue: "iPhone",
        mobileFootnote: isArabic ? "تجربة أقرب للتطبيق" : "Feels closer to a native app",
      },
      divider: isArabic ? "أو تابعي بطريقة أخرى" : "or continue another way",
      tabs: {
        signup: isArabic ? "إنشاء حساب" : "Create account",
        signin: isArabic ? "تسجيل الدخول" : "Sign in",
        phone: isArabic ? "الجوال" : "Phone OTP",
      },
      continueWith: (provider: string) => (isArabic ? `المتابعة عبر ${provider}` : `Continue with ${provider}`),
      fields: {
        name: isArabic ? "الاسم الكامل" : "Full name",
        email: isArabic ? "البريد الإلكتروني" : "Email",
        password: isArabic ? "كلمة المرور" : "Password",
        confirmPassword: isArabic ? "تأكيد كلمة المرور" : "Confirm password",
        phone: isArabic ? "رقم الجوال" : "Phone number",
        otp: isArabic ? "رمز التحقق" : "Verification code",
      },
      placeholders: {
        name: isArabic ? "نورة الحربي" : "Noura Alharbi",
        email: "noura@example.com",
        passwordCreate: isArabic ? "أنشئي كلمة مرور آمنة" : "Create a secure password",
        passwordEnter: isArabic ? "أدخلي كلمة المرور" : "Enter your password",
        phone: "+966 55 000 0000",
        otp: demoOtpCode,
      },
      actions: {
        createAccount: isArabic ? "إنشاء الحساب" : "Create account",
        signInEmail: isArabic ? "الدخول بالبريد" : "Sign in with email",
        sendCode: isArabic ? "إرسال الرمز" : "Send code",
        verifyPhone: isArabic ? "تأكيد الرقم" : "Verify phone",
        changeNumber: isArabic ? "تغيير الرقم" : "Change number",
      },
      otpSummary: (phone: string) => (isArabic ? `تم إرسال الرمز إلى ${phone}` : `Code sent to ${phone}`),
      otpHint: isArabic ? `لأغراض التجربة استخدمي الرمز ${demoOtpCode}.` : `For this demo, use ${demoOtpCode}.`,
      notices: {
        missingCreate: isArabic ? "أضيفي الاسم والبريد وكلمة المرور لإنشاء الحساب." : "Add your name, email, and password to create the account.",
        passwordsMismatch: isArabic ? "كلمتا المرور غير متطابقتين." : "Passwords do not match.",
        missingSignIn: isArabic ? "أدخلي البريد الإلكتروني وكلمة المرور للدخول." : "Enter email and password to sign in.",
        phoneMissing: isArabic ? "أدخلي رقم الجوال لإرسال الرمز." : "Enter a phone number to receive the code.",
        otpInvalid: isArabic ? `الرمز غير صحيح. استخدمي ${demoOtpCode}.` : `Incorrect code. Use ${demoOtpCode}.`,
        signedOut: isArabic ? "تم تسجيل الخروج." : "Signed out.",
      },
      contact: {
        address: isArabic ? studioInfo.addressAr : studioInfo.address,
        phone: studioInfo.phone,
        email: studioInfo.email,
      },
    },
    goals: {
      eyebrow: isArabic ? "تعرفي على هدفك" : "Tell us your goal",
      title: isArabic ? "ما الذي تريدينه من هذه الرحلة؟" : "What do you want from this yoga journey?",
      description: isArabic
        ? "اختاري هدفاً واحداً أو أكثر، وسنقترح لك حصصاً مناسبة بناءً على إجاباتك."
        : "Choose one or more goals, and we’ll suggest classes that match what you need right now.",
      welcome: (name: string) => (isArabic ? `مرحباً ${name}، لنبدأ بتوجيهك.` : `Hi ${name}, let’s guide your booking.`),
      browseAllTitle: isArabic ? "عرض كل الحصص والمواعيد" : "View all classes & schedule",
      browseAllDescription: isArabic
        ? "تصفحي جميع الحصص واعرفي الموعد القادم لكل حصة قبل الاختيار."
        : "Browse every class and see its next session before you choose.",
      cta: isArabic ? "اعرضي الحصص المقترحة" : "Show recommended classes",
    },
    recommendations: {
      eyebrow: isArabic ? "الحصص المقترحة" : "Suggested classes",
      title: isArabic ? "هذه الخيارات تناسب إجاباتك" : "These classes match your answers",
      description: isArabic
        ? "اختاري الحصة التي تبدو الأنسب لك، ثم سننتقل إلى التفاصيل والمواعيد."
        : "Pick the class that feels right, then move into details and scheduling.",
      allEyebrow: isArabic ? "كل الحصص" : "All classes",
      allTitle: isArabic ? "تصفحي كل الحصص المتاحة" : "Browse every available class",
      allDescription: isArabic
        ? "شاهدي جميع الحصص مع أقرب موعد متاح لكل واحدة، ثم اختاري ما يناسبك."
        : "See every class with its next available session, then choose what fits.",
      cta: isArabic ? "عرض تفاصيل الحصة" : "See class details",
      noResults: isArabic ? "لم نجد اقتراحات جاهزة لهذه التفضيلات. جرّبي تغيير الأهداف." : "No matching suggestions yet. Try adjusting your goals.",
      allEmpty: isArabic ? "لا توجد حصص متاحة حالياً." : "No classes are available right now.",
      matchPrefix: isArabic ? "مطابقة لـ" : "Match for",
      nextSession: isArabic ? "أقرب موعد" : "Next session",
    },
    details: {
      eyebrow: isArabic ? "تفاصيل الحصة" : "Class details",
      title: isArabic ? "ما الذي ستتوقعينه من هذه الحصة؟" : "What can you expect from this class?",
      description: isArabic
        ? "راجعي الفكرة العامة والمستوى والمدربة والمواعيد القادمة قبل اختيار التاريخ."
        : "Review the class overview, level, teacher, and upcoming times before choosing a date.",
      experienceTitle: isArabic ? "ما ستستفيدين منه" : "What this class will give you",
      schedulePreview: isArabic ? "المواعيد المتاحة لهذه الحصة" : "Available times for this class",
      cta: isArabic ? "اختيار التاريخ" : "Choose a date",
      noSessions: isArabic ? "لا توجد مواعيد متاحة حالياً" : "No sessions available right now",
    },
    schedule: {
      eyebrow: isArabic ? "اختيار التاريخ" : "Pick a date",
      title: isArabic ? "اختاري الموعد الأنسب لك" : "Choose the time that fits you best",
      description: isArabic
        ? "يمكنك الآن اختيار التاريخ والوقت الذي تريدينه لهذه الحصة."
        : "Now choose the date and time you want for this class.",
      cta: isArabic ? "الانتقال للدفع" : "Continue to payment",
    },
    payment: {
      eyebrow: isArabic ? "الدفع" : "Payment",
      title: isArabic ? "اختاري الباقة وطريقة الدفع" : "Choose a package and payment method",
      description: isArabic
        ? "اختاري ما إذا كنت تريدين حجز الحصة الحالية أو شراء باقة، ثم حددي طريقة الدفع."
        : "Choose whether you want just this session or a package, then select how you want to pay.",
      packageTitle: isArabic ? "الباقات المتاحة" : "Available packages",
      methodTitle: isArabic ? "طريقة الدفع" : "Payment method",
      demoNote: isArabic ? "هذه واجهة تجريبية، لذلك لن يتم تنفيذ دفع حقيقي في هذه المرحلة." : "This is a UI demo, so no real payment is processed yet.",
      cta: (price: string) => (isArabic ? `إتمام الدفع ${price}` : `Pay ${price}`),
    },
    confirmation: {
      eyebrow: isArabic ? "تم الحجز" : "Booking complete",
      title: isArabic ? "تم تأكيد الحجز" : "Your booking is confirmed",
      waitlistTitle: isArabic ? "تمت إضافتك إلى قائمة الانتظار" : "You were added to the waitlist",
      descriptionConfirmed: isArabic
        ? "تم تأكيد الحجز، ويمكنك الآن إضافة الموعد إلى التقويم الخاص بك."
        : "Your booking is confirmed, and you can now add it to your calendar.",
      descriptionWaitlist: isArabic
        ? "هذه الحصة ممتلئة حالياً، لذلك تمت إضافتك إلى قائمة الانتظار ويمكنك حفظ الموعد في التقويم أيضاً."
        : "This session is full right now, so you were added to the waitlist and can still save it to your calendar.",
      calendarTitle: isArabic ? "أضيفي الموعد إلى التقويم" : "Add it to your calendar",
      calendarText: isArabic ? "اختاري الخدمة التي تناسبك حتى لا تنسي موعد الحصة." : "Choose the calendar option you prefer so you don’t miss the session.",
      appleCalendar: isArabic ? "تنزيل لــ Apple Calendar (.ics)" : "Download for Apple Calendar (.ics)",
      googleCalendar: isArabic ? "فتح Google Calendar" : "Open Google Calendar",
      outlookCalendar: isArabic ? "فتح Outlook Calendar" : "Open Outlook Calendar",
      another: isArabic ? "احجزي حصة أخرى" : "Book another class",
    },
    navigation: {
      home: isArabic ? "الرئيسية" : "Home",
      schedule: isArabic ? "المواعيد" : "Schedule",
      community: isArabic ? "المجتمع" : "Community",
      profile: isArabic ? "الملف" : "Profile",
    },
  };
}

function App() {
  const mainContentRef = useRef<HTMLElement | null>(null);
  const [language, setLanguage] = useState<Language>("en");
  const [flowStep, setFlowStep] = useState<FlowStep>(() => getInitialFlowStep());
  const [liveSessions, setLiveSessions] = useState<ScheduledSession[]>(seededSessions);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [authStage, setAuthStage] = useState<"intro" | "form">("intro");
  const [phoneStep, setPhoneStep] = useState<PhoneStep>("enter");
  const [authFormState, setAuthFormState] = useState<AuthFormState>(defaultAuthFormState);
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(null);
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [authInitializing, setAuthInitializing] = useState(() => Boolean(getStoredAccessToken()));
  const [authPending, setAuthPending] = useState(false);
  const [pendingOtpChallengeId, setPendingOtpChallengeId] = useState<string | null>(null);
  const [onboardingStepIndex, setOnboardingStepIndex] = useState(0);
  const [selectedGoals, setSelectedGoals] = useState<GoalId[]>([]);
  const [browseAllClasses, setBrowseAllClasses] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [selectedPackageId, setSelectedPackageId] = useState("drop-in");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethodId | "">("");
  const [confirmedBooking, setConfirmedBooking] = useState<ConfirmedBooking | null>(null);

  const isArabic = language === "ar";
  const copy = useMemo(() => getCopy(language), [language]);
  const onboarding = useMemo(() => getOnboardingContent(language), [language]);
  const authActionDisabled = authInitializing || authPending;

  function getAuthErrorMessage(error: unknown, fallback: string) {
    if (error instanceof AuthApiError) {
      return error.message;
    }

    return fallback;
  }

  useEffect(() => {
    const storedAccessToken = getStoredAccessToken();

    if (!storedAccessToken) {
      return;
    }
    const accessToken = storedAccessToken;

    let cancelled = false;

    async function restoreSession() {
      try {
        const user = await authApi.getCurrentUser(accessToken);

        if (cancelled) {
          return;
        }

        setAuthUser(user);
        setOnboardingStepIndex(0);
        setFlowStep(getPostAuthFlowStep());
        setAuthStage("intro");
        setPhoneStep("enter");
        setAuthNotice(null);

        if (user.preferredLanguage) {
          setLanguage(user.preferredLanguage);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        if (error instanceof AuthApiError && error.statusCode === 401) {
          clearStoredAccessToken();
          return;
        }

        setAuthNotice({
          tone: "warning",
          text: getAuthErrorMessage(
            error,
            "Could not restore your session right now.",
          ),
        });
      } finally {
        if (!cancelled) {
          setAuthInitializing(false);
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    mainContentRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [authStage, browseAllClasses, flowStep, onboardingStepIndex]);

  const recommendedClasses = useMemo<RecommendedClass[]>(() => {
    if (selectedGoals.length === 0) {
      return [];
    }

    return yogaClasses
      .map((yogaClass) => {
        const matchingGoals = selectedGoals.filter((goal) => goalCategoryMap[goal].includes(yogaClass.category));
        const classSessions = liveSessions
          .filter((session) => session.classId === yogaClass.id && session.status !== "cancelled")
          .sort(sessionSort);

        if (matchingGoals.length === 0 || classSessions.length === 0) {
          return null;
        }

        const nextOpenSession = classSessions.find((session) => getSessionSnapshot(session).remaining > 0);
        const nextSession = nextOpenSession ?? classSessions[0];

        let score = matchingGoals.length * 4;

        if (selectedGoals.includes("relax") && ["yin", "pranayama", "sound-healing"].includes(yogaClass.category)) {
          score += 2;
        }

        if (selectedGoals.includes("strength") && ["hatha", "vinyasa", "sivananda"].includes(yogaClass.category)) {
          score += 2;
        }

        if (selectedGoals.includes("flexibility") && ["flexibility", "yin", "hatha"].includes(yogaClass.category)) {
          score += 2;
        }

        if (nextOpenSession) {
          score += 1;
        }

        return {
          yogaClass,
          matchingGoals,
          nextSession,
          classSessions,
          score,
        };
      })
      .filter((item): item is RecommendedClass => Boolean(item))
      .sort((a, b) => b.score - a.score || sessionSort(a.nextSession, b.nextSession))
      .slice(0, 4);
  }, [liveSessions, selectedGoals]);

  const allClassOptions = useMemo<RecommendedClass[]>(() => {
    return yogaClasses
      .flatMap((yogaClass) => {
        const classSessions = liveSessions
          .filter((session) => session.classId === yogaClass.id && session.status !== "cancelled")
          .sort(sessionSort);

        if (classSessions.length === 0) {
          return [];
        }

        const nextOpenSession = classSessions.find((session) => getSessionSnapshot(session).remaining > 0);
        const nextSession = nextOpenSession ?? classSessions[0];
        return [
          {
            yogaClass,
            matchingGoals: [],
            nextSession,
            classSessions,
            score: 0,
          },
        ];
      })
      .sort((a, b) => sessionSort(a.nextSession, b.nextSession));
  }, [liveSessions]);

  const visibleClassOptions = browseAllClasses ? allClassOptions : recommendedClasses;
  const memberFirstName = authUser ? getFirstName(authUser.name) : isArabic ? "صديقتي" : "friend";
  const dashboardSpotlight =
    selectedGoals.length > 0 && recommendedClasses.length > 0
      ? recommendedClasses[0]
      : allClassOptions.length > 0
        ? allClassOptions[0]
        : null;
  const dashboardUpcomingSession = dashboardSpotlight ? getSessionSnapshot(dashboardSpotlight.nextSession) : null;
  const dashboardProgressCompleted = Math.max(
    (selectedGoals.length > 0 ? 1 : 0) + (selectedClassId ? 1 : 0) + (confirmedBooking ? 1 : 0),
    1,
  );
  const dashboardProgressTotal = 3;
  const dashboardProgressPercent = (dashboardProgressCompleted / dashboardProgressTotal) * 100;
  const dashboardFocusSummary =
    selectedGoals.length > 0
      ? selectedGoals.map((goal) => getGoalContent(goal, language).title).join(" · ")
      : isArabic
        ? "اختاري هدفك اليوم لنرتب لك أفضل المسارات."
        : "Choose your focus today and we’ll line up the best path.";
  const directoryDays = Array.from(
    new Set(
      liveSessions
        .filter((session) => session.status !== "cancelled")
        .sort(sessionSort)
        .map((session) => session.date),
    ),
  ).slice(0, 5);

  const selectedClass = useMemo(() => {
    return yogaClasses.find((yogaClass) => yogaClass.id === selectedClassId) ?? null;
  }, [selectedClassId]);

  const selectedClassSessions = useMemo(() => {
    if (!selectedClassId) {
      return [];
    }

    return liveSessions
      .filter((session) => session.classId === selectedClassId && session.status !== "cancelled")
      .sort(sessionSort);
  }, [liveSessions, selectedClassId]);

  const selectedSession = useMemo(() => {
    return selectedClassSessions.find((session) => session.id === selectedSessionId) ?? null;
  }, [selectedClassSessions, selectedSessionId]);

  const selectedPackage = useMemo(() => {
    return memberships.find((membership) => membership.id === selectedPackageId) ?? memberships[0];
  }, [selectedPackageId]);

  const progressIndex = flowStep === "auth" ? 0 : flowStep === "onboarding" ? 1 : guidedSteps.indexOf(flowStep) + 1;

  const calendarLinks = useMemo(() => {
    if (!confirmedBooking) {
      return null;
    }

    const bookingClass = classMap[confirmedBooking.classId];
    const bookingSession = liveSessions.find((session) => session.id === confirmedBooking.sessionId);

    if (!bookingSession) {
      return null;
    }

    const sessionSnapshot = getSessionSnapshot(bookingSession);
    const title = `${isArabic ? bookingClass.nameAr : bookingClass.name} · ${isArabic ? studioInfo.nameAr : studioInfo.name}`;
    const details = `${isArabic ? "تم الحجز عبر تطبيق أناندا يوغا." : "Booked through the Ananda Yoga guided app."}\n${isArabic ? "المدربة" : "Teacher"}: ${isArabic ? sessionSnapshot.instructor.nameAr : sessionSnapshot.instructor.name}`;
    const location = isArabic ? studioInfo.addressAr : studioInfo.address;

    return {
      google: createGoogleCalendarLink({
        title,
        details,
        location,
        date: bookingSession.date,
        startTime: bookingSession.startTime,
        endTime: bookingSession.endTime,
      }),
      outlook: createOutlookCalendarLink({
        title,
        details,
        location,
        date: bookingSession.date,
        startTime: bookingSession.startTime,
        endTime: bookingSession.endTime,
      }),
      ics: createIcsDataUri({
        title,
        details,
        location,
        date: bookingSession.date,
        startTime: bookingSession.startTime,
        endTime: bookingSession.endTime,
      }),
      filename: `ananda-${bookingClass.id}-${bookingSession.date}.ics`,
    };
  }, [confirmedBooking, isArabic, liveSessions]);

  function resetJourney() {
    setOnboardingStepIndex(0);
    setSelectedGoals([]);
    setBrowseAllClasses(false);
    setSelectedClassId("");
    setSelectedSessionId("");
    setSelectedPackageId("drop-in");
    setSelectedPaymentMethod("");
    setConfirmedBooking(null);
  }

  function handleAuthModeChange(mode: AuthMode) {
    setAuthMode(mode);
    setPhoneStep("enter");
    setPendingOtpChallengeId(null);
    setAuthNotice(null);
  }

  function handleAuthInputChange(field: keyof AuthFormState, event: ChangeEvent<HTMLInputElement>) {
    setAuthFormState((current) => ({
      ...current,
      [field]: event.target.value,
    }));

    if (field === "phone") {
      setPendingOtpChallengeId(null);
      setPhoneStep("enter");
    }
  }

  function completeAuth(user: AuthenticatedUser, accessToken: string) {
    storeAccessToken(accessToken);
    setAuthUser(user);

    if (user.preferredLanguage) {
      setLanguage(user.preferredLanguage);
    }
    resetJourney();
    setAuthFormState(defaultAuthFormState);
    setAuthStage("intro");
    setPhoneStep("enter");
    setPendingOtpChallengeId(null);
    setAuthNotice(null);
    setOnboardingStepIndex(0);
    setFlowStep(getPostAuthFlowStep());
  }

  async function handleSocialLogin(provider: SocialProvider) {
    const memberName =
      provider.id === "apple"
        ? isArabic
          ? "عالية عضوة"
          : "Alya Member"
        : provider.id === "facebook"
          ? isArabic
            ? "عضوة المجتمع"
            : "Community Member"
          : isArabic
            ? "عضوة أناندا"
            : "Ananda Member";

    setAuthPending(true);
    setAuthNotice(null);

    try {
      const response = await authApi.signInWithSocial({
        provider: provider.id,
        name: memberName,
        email: `${provider.id}.member@ananda.local`,
        preferredLanguage: language,
      });

      completeAuth(response.user, response.session.accessToken);
    } catch (error) {
      setAuthNotice({
        tone: "warning",
        text: getAuthErrorMessage(
          error,
          isArabic ? "تعذر تسجيل الدخول الآن." : "Could not sign in right now.",
        ),
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleLocalAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (authMode === "signup") {
      if (!authFormState.name || !authFormState.email || !authFormState.password) {
        setAuthNotice({ tone: "warning", text: copy.auth.notices.missingCreate });
        return;
      }

      if (authFormState.password !== authFormState.confirmPassword) {
        setAuthNotice({ tone: "warning", text: copy.auth.notices.passwordsMismatch });
        return;
      }
    }

    if (authMode === "signin" && (!authFormState.email || !authFormState.password)) {
      setAuthNotice({ tone: "warning", text: copy.auth.notices.missingSignIn });
      return;
    }

    setAuthPending(true);
    setAuthNotice(null);

    try {
      const response =
        authMode === "signup"
          ? await authApi.signUp({
              name: authFormState.name,
              email: authFormState.email,
              password: authFormState.password,
              phone: authFormState.phone || undefined,
              preferredLanguage: language,
            })
          : await authApi.signIn({
              email: authFormState.email,
              password: authFormState.password,
              preferredLanguage: language,
            });

      completeAuth(response.user, response.session.accessToken);
    } catch (error) {
      setAuthNotice({
        tone: "warning",
        text: getAuthErrorMessage(
          error,
          isArabic ? "تعذر إكمال تسجيل الدخول الآن." : "Could not finish signing in right now.",
        ),
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleIntroSignIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!authFormState.email || !authFormState.password) {
      setAuthNotice({ tone: "warning", text: copy.auth.notices.missingSignIn });
      return;
    }

    setAuthPending(true);
    setAuthNotice(null);

    try {
      const response = await authApi.signIn({
        email: authFormState.email,
        password: authFormState.password,
        preferredLanguage: language,
      });

      completeAuth(response.user, response.session.accessToken);
    } catch (error) {
      setAuthNotice({
        tone: "warning",
        text: getAuthErrorMessage(
          error,
          isArabic ? "تعذر إكمال تسجيل الدخول الآن." : "Could not finish signing in right now.",
        ),
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function requestOtpChallenge() {
    if (!authFormState.phone) {
      setAuthNotice({ tone: "warning", text: copy.auth.notices.phoneMissing });
      return;
    }

    setAuthPending(true);
    setAuthNotice(null);

    try {
      const response = await authApi.sendOtp({
        phone: authFormState.phone,
        name: authFormState.name || undefined,
        preferredLanguage: language,
      });

      setPendingOtpChallengeId(response.challengeId);
      setPhoneStep("verify");
      setAuthMode("phone");
      setAuthStage("form");
      setAuthFormState((current) => ({
        ...current,
        otp: "",
      }));
      setAuthNotice({ tone: "success", text: copy.auth.otpSummary(response.deliveryDestination) });
    } catch (error) {
      setAuthNotice({
        tone: "warning",
        text: getAuthErrorMessage(
          error,
          isArabic ? "تعذر إرسال رمز التحقق الآن." : "Could not send the verification code right now.",
        ),
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await requestOtpChallenge();
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!pendingOtpChallengeId) {
      setAuthNotice({
        tone: "warning",
        text: isArabic ? "أرسلي رمز التحقق أولاً." : "Send the verification code first.",
      });
      return;
    }

    setAuthPending(true);
    setAuthNotice(null);

    try {
      const response = await authApi.verifyOtp({
        challengeId: pendingOtpChallengeId,
        code: authFormState.otp,
        name: authFormState.name || undefined,
        preferredLanguage: language,
      });

      completeAuth(response.user, response.session.accessToken);
    } catch (error) {
      if (
        error instanceof AuthApiError &&
        (error.code === "challenge_expired" || error.code === "challenge_not_found")
      ) {
        setPendingOtpChallengeId(null);
        setPhoneStep("enter");
      }

      setAuthNotice({
        tone: "warning",
        text:
          error instanceof AuthApiError && error.code === "invalid_code"
            ? copy.auth.notices.otpInvalid
            : getAuthErrorMessage(
                error,
                isArabic ? "تعذر تأكيد الرمز الآن." : "Could not verify the code right now.",
              ),
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleSignOut() {
    const storedAccessToken = getStoredAccessToken();

    setAuthPending(true);
    setAuthNotice(null);

    try {
      if (storedAccessToken) {
        await authApi.signOut(storedAccessToken);
      }
    } catch {
      // Keep the local sign-out flow resilient even if the backend is unavailable.
    } finally {
      clearStoredAccessToken();
      setAuthUser(null);
      resetJourney();
      setAuthMode("signin");
      setAuthStage("intro");
      setPhoneStep("enter");
      setPendingOtpChallengeId(null);
      setAuthFormState(defaultAuthFormState);
      setFlowStep("auth");
      setAuthNotice({ tone: "success", text: copy.auth.notices.signedOut });
      setAuthPending(false);
    }
  }

  function handleIntroPhoneSignIn() {
    setAuthMode("phone");
    setAuthStage("form");
    setPhoneStep("enter");
    setAuthNotice(null);
  }

  function toggleGoal(goalId: GoalId) {
    setSelectedGoals((current) =>
      current.includes(goalId) ? current.filter((goal) => goal !== goalId) : [...current, goalId],
    );
  }

  function handleGoalsContinue() {
    setBrowseAllClasses(false);
    if (recommendedClasses.length > 0) {
      setSelectedClassId(recommendedClasses[0].yogaClass.id);
    } else {
      setSelectedClassId("");
    }

    setSelectedSessionId("");
    setSelectedPaymentMethod("");
    setFlowStep("recommendations");
  }

  function handleViewAllClasses() {
    setBrowseAllClasses(true);
    if (allClassOptions.length > 0) {
      setSelectedClassId(allClassOptions[0].yogaClass.id);
    } else {
      setSelectedClassId("");
    }
    setSelectedSessionId("");
    setSelectedPaymentMethod("");
    setFlowStep("recommendations");
  }

  function handleChooseClass(classId: string) {
    setSelectedClassId(classId);
    setSelectedSessionId("");
    setSelectedPaymentMethod("");
  }

  function handleGoToDetails() {
    setSelectedSessionId("");
    setFlowStep("details");
  }

  function handleGoToSchedule() {
    if (selectedClassSessions[0]) {
      setSelectedSessionId(selectedClassSessions[0].id);
    }
    setFlowStep("schedule");
  }

  function handleCompleteBooking() {
    if (!authUser || !selectedClass || !selectedSession || !selectedPaymentMethod) {
      return;
    }

    const sessionSnapshot = getSessionSnapshot(selectedSession);
    const outcome: BookingOutcome = sessionSnapshot.remaining > 0 ? "confirmed" : "waitlisted";

    setLiveSessions((currentSessions) =>
      currentSessions.map((session) => {
        if (session.id !== selectedSession.id) {
          return session;
        }

        if (outcome === "confirmed") {
          const nextEnrolled = session.enrolled + 1;
          const capacity = classMap[session.classId].maxCapacity;

          return {
            ...session,
            enrolled: nextEnrolled,
            status: nextEnrolled >= capacity ? "full" : "open",
          };
        }

        return {
          ...session,
          waitlist: session.waitlist + 1,
          status: "waitlist",
        };
      }),
    );

    setConfirmedBooking({
      classId: selectedClass.id,
      sessionId: selectedSession.id,
      packageId: selectedPackageId,
      paymentMethod: selectedPaymentMethod,
      status: outcome,
      memberName: authUser.name,
    });
    setFlowStep("confirmation");
  }

  function goBack() {
    switch (flowStep) {
      case "onboarding":
        if (onboardingStepIndex > 0) {
          setOnboardingStepIndex((current) => current - 1);
        }
        break;
      case "recommendations":
        setFlowStep("goals");
        break;
      case "details":
        setFlowStep("recommendations");
        break;
      case "schedule":
        setFlowStep("details");
        break;
      case "payment":
        setFlowStep("schedule");
        break;
      default:
        break;
    }
  }

  function handleFinishOnboarding() {
    markOnboardingCompleted();
    setOnboardingStepIndex(0);
    if (!authUser) {
      setAuthStage("intro");
      setFlowStep("auth");
      return;
    }
    setOnboardingStepIndex(0);
    setFlowStep("goals");
  }

  function handleBottomTabSelect(tab: BottomTabId) {
    if (tab === "home") {
      setBrowseAllClasses(false);
      setSelectedSessionId("");
      setSelectedPaymentMethod("");
      setConfirmedBooking(null);
      setFlowStep("goals");
      return;
    }

    if (tab === "schedule") {
      setBrowseAllClasses(true);
      if (!selectedClassId && allClassOptions[0]) {
        setSelectedClassId(allClassOptions[0].yogaClass.id);
      }
      setSelectedSessionId("");
      setSelectedPaymentMethod("");
      setConfirmedBooking(null);
      setFlowStep("recommendations");
    }
  }

  function handleOnboardingContinue() {
    if (onboardingStepIndex >= onboarding.slides.length - 1) {
      handleFinishOnboarding();
      return;
    }

    setOnboardingStepIndex((current) => current + 1);
  }

  function handleOnboardingBack() {
    if (onboardingStepIndex === 0) {
      return;
    }

    setOnboardingStepIndex((current) => current - 1);
  }

  function renderGoalIcon(goalId: GoalId) {
    if (goalId === "relax") {
      return <Sparkles size={18} />;
    }

    if (goalId === "strength") {
      return <TrendingUp size={18} />;
    }

    return <Activity size={18} />;
  }

  function renderOnboardingIcon(slideId: OnboardingSlideId) {
    if (slideId === "focus") {
      return <Sparkles size={22} />;
    }

    if (slideId === "match") {
      return <TrendingUp size={22} />;
    }

    return <Check size={22} />;
  }

  const recommendationSelection = selectedClass
    ? visibleClassOptions.find((item) => item.yogaClass.id === selectedClass.id) ?? null
    : null;
  const selectedSessionSnapshot = selectedSession ? getSessionSnapshot(selectedSession) : null;
  const selectedInstructor = selectedSession
    ? instructorMap[selectedSession.instructorId]
    : selectedClassSessions[0]
      ? instructorMap[selectedClassSessions[0].instructorId]
      : null;
  const nextDetailSession = selectedClassSessions[0] ? getSessionSnapshot(selectedClassSessions[0]) : null;
  const detailBenefitGoals =
    recommendationSelection?.matchingGoals && recommendationSelection.matchingGoals.length > 0
      ? recommendationSelection.matchingGoals
      : browseAllClasses
        ? []
        : selectedGoals;
  const detailBenefitCards = detailBenefitGoals.map((goal) => {
    const Icon = goal === "relax" ? Flower2 : goal === "strength" ? Activity : BookOpen;
    const accent = goalOptions.find((option) => option.id === goal)?.color ?? "#9277b3";

    return {
      Icon,
      accent,
      title: getGoalContent(goal, language).title,
      description: getGoalBenefits([goal], language)[0],
    };
  });
  const currentOnboardingSlide = onboarding.slides[onboardingStepIndex] ?? onboarding.slides[0];
  const visibleAuthNotice =
    authStage === "form" &&
    authMode === "phone" &&
    phoneStep === "verify" &&
    authNotice?.tone === "success"
      ? null
      : authNotice;
  const showAuthLoading = authInitializing && flowStep === "auth";
  const showIntroAuth = !showAuthLoading && flowStep === "auth" && authStage === "intro";
  const showBottomTabBar = Boolean(authUser) && flowStep !== "auth" && flowStep !== "onboarding";
  const activeBottomTab: BottomTabId =
    browseAllClasses ||
    flowStep === "recommendations" ||
    flowStep === "details" ||
    flowStep === "schedule" ||
    flowStep === "payment" ||
    flowStep === "confirmation"
      ? "schedule"
      : "home";
  const authScreen =
    flowStep !== "auth" ? null : showAuthLoading ? (
      <section className="screen-section">
        <div className="screen-card auth-screen-card">
          <h2>{isArabic ? "جارٍ التحقق من الجلسة..." : "Checking your session..."}</h2>
          <p>{isArabic ? "لحظة صغيرة بينما نستعيد حسابك." : "One moment while we restore your account."}</p>
        </div>
      </section>
    ) : authStage === "intro" ? (
      <section className="intro-screen">
        <button
          type="button"
          className="intro-language-pill"
          onClick={() => setLanguage(language === "en" ? "ar" : "en")}
          disabled={authActionDisabled}
          aria-label={language === "ar" ? "تبديل اللغة" : "Switch language"}
        >
          {language === "ar" ? "EN" : "AR"}
        </button>

        <div className="intro-stack">
          <div className="intro-brand-block">
            <img className="intro-logo-image" src={anandaLogoUrl} alt={copy.topbar.title} />
          </div>

          <div className="intro-copy">
            <h1>{copy.auth.introWelcome}</h1>
            <p>{copy.auth.introSubtitle}</p>
          </div>
          <form className="intro-auth-card" onSubmit={handleIntroSignIn}>
            <label className="intro-input-field">
              <span className="sr-only">{copy.auth.fields.email}</span>
              <span className="intro-input-icon">
                <Mail size={18} />
              </span>
              <input
                type="email"
                value={authFormState.email}
                placeholder={copy.auth.placeholders.email}
                disabled={authActionDisabled}
                onChange={(event) => handleAuthInputChange("email", event)}
              />
            </label>
            <label className="intro-input-field">
              <span className="sr-only">{copy.auth.fields.password}</span>
              <span className="intro-input-icon">
                <Lock size={18} />
              </span>
              <input
                type="password"
                value={authFormState.password}
                placeholder={copy.auth.placeholders.passwordEnter}
                disabled={authActionDisabled}
                onChange={(event) => handleAuthInputChange("password", event)}
              />
            </label>
            <div className="intro-inline-actions">
              <button
                type="button"
                className="inline-link-button muted-link-button"
                onClick={() =>
                  setAuthNotice({
                    tone: "warning",
                    text: isArabic
                      ? "استخدمي دخول الجوال أو أنشئي حساباً جديداً في هذه النسخة التجريبية."
                      : "Use phone sign-in or create a new account in this demo.",
                  })
                }
                disabled={authActionDisabled}
              >
                {copy.auth.introForgotPassword}
              </button>
              <button
                type="button"
                className="inline-link-button"
                onClick={handleIntroPhoneSignIn}
                disabled={authActionDisabled}
              >
                {copy.auth.introUsePhone}
              </button>
            </div>
            <button type="submit" className="primary-button full-width intro-signin-button" disabled={authActionDisabled}>
              <span>{copy.auth.introPhoneCta}</span>
              <ArrowRight size={18} />
            </button>
          </form>

          <div className="intro-divider" aria-hidden="true">
            <span>{copy.auth.introOr}</span>
          </div>

          <div className="intro-social-list">
            {introSocialProviders.map((provider) => (
              <button
                key={provider.id}
                type="button"
                className="intro-social-button"
                onClick={() => handleSocialLogin(provider)}
                disabled={authActionDisabled}
              >
                <span className="provider-badge" style={{ backgroundColor: provider.accent }}>
                  {provider.badge}
                </span>
                <span>{copy.auth.continueWith(provider.label)}</span>
              </button>
            ))}
          </div>

          <div className="intro-signup-row">
            <span>{copy.auth.introSignUpPrompt}</span>
            <button
              type="button"
              className="inline-link-button"
              onClick={() => {
                handleAuthModeChange("signup");
                setAuthStage("form");
              }}
              disabled={authActionDisabled}
            >
              {copy.auth.introSignUpAction}
            </button>
          </div>

          {visibleAuthNotice ? (
            <div className={`auth-notice ${visibleAuthNotice.tone}`}>
              <Check size={16} />
              <span>{visibleAuthNotice.text}</span>
            </div>
          ) : null}
        </div>
      </section>
    ) : (
      <section className="screen-section">
        <button
          type="button"
          className="back-button auth-entry-back"
          onClick={() => {
            setAuthMode("signin");
            setAuthStage("intro");
            setAuthNotice(null);
          }}
          disabled={authActionDisabled}
        >
          <span aria-hidden="true">←</span>
          {copy.common.back}
        </button>

        <div className="screen-card auth-screen-card">
          <div className="auth-tabs" role="tablist" aria-label={copy.auth.eyebrow}>
            <button
              type="button"
              className={`auth-tab ${authMode === "signup" ? "is-active" : ""}`}
              onClick={() => handleAuthModeChange("signup")}
              disabled={authActionDisabled}
            >
              {copy.auth.tabs.signup}
            </button>
            <button
              type="button"
              className={`auth-tab ${authMode === "signin" ? "is-active" : ""}`}
              onClick={() => handleAuthModeChange("signin")}
              disabled={authActionDisabled}
            >
              {copy.auth.tabs.signin}
            </button>
            <button
              type="button"
              className={`auth-tab ${authMode === "phone" ? "is-active" : ""}`}
              onClick={() => handleAuthModeChange("phone")}
              disabled={authActionDisabled}
            >
              {copy.auth.tabs.phone}
            </button>
          </div>

          <div className="social-auth-grid">
            {socialProviders.map((provider) => (
              <button
                key={provider.id}
                type="button"
                className="social-auth-button"
                onClick={() => handleSocialLogin(provider)}
                disabled={authActionDisabled}
              >
                <span className="provider-badge" style={{ backgroundColor: provider.accent }}>
                  {provider.badge}
                </span>
                <span className="social-auth-copy">
                  <strong>{copy.auth.continueWith(provider.label)}</strong>
                  <span>{language === "ar" ? provider.helperAr : provider.helperEn}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="auth-divider">
            <span>{copy.auth.divider}</span>
          </div>

          {authMode === "signup" ? (
            <form className="auth-form" onSubmit={handleLocalAuth}>
              <label>
                {copy.auth.fields.name}
                <input
                  type="text"
                  value={authFormState.name}
                  placeholder={copy.auth.placeholders.name}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("name", event)}
                />
              </label>
              <label>
                {copy.auth.fields.email}
                <input
                  type="email"
                  value={authFormState.email}
                  placeholder={copy.auth.placeholders.email}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("email", event)}
                />
              </label>
              <div className="form-split">
                <label>
                  {copy.auth.fields.password}
                  <input
                    type="password"
                    value={authFormState.password}
                    placeholder={copy.auth.placeholders.passwordCreate}
                    disabled={authActionDisabled}
                    onChange={(event) => handleAuthInputChange("password", event)}
                  />
                </label>
                <label>
                  {copy.auth.fields.confirmPassword}
                  <input
                    type="password"
                    value={authFormState.confirmPassword}
                    placeholder={copy.auth.fields.confirmPassword}
                    disabled={authActionDisabled}
                    onChange={(event) => handleAuthInputChange("confirmPassword", event)}
                  />
                </label>
              </div>
              <label>
                {copy.auth.fields.phone}
                <input
                  type="tel"
                  value={authFormState.phone}
                  placeholder={copy.auth.placeholders.phone}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("phone", event)}
                />
              </label>
              <button type="submit" className="primary-button full-width" disabled={authActionDisabled}>
                {copy.auth.actions.createAccount}
              </button>
            </form>
          ) : null}

          {authMode === "signin" ? (
            <form className="auth-form" onSubmit={handleLocalAuth}>
              <label>
                {copy.auth.fields.email}
                <input
                  type="email"
                  value={authFormState.email}
                  placeholder={copy.auth.placeholders.email}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("email", event)}
                />
              </label>
              <label>
                {copy.auth.fields.password}
                <input
                  type="password"
                  value={authFormState.password}
                  placeholder={copy.auth.placeholders.passwordEnter}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("password", event)}
                />
              </label>
              <label>
                {copy.auth.fields.name}
                <input
                  type="text"
                  value={authFormState.name}
                  placeholder={copy.auth.placeholders.name}
                  disabled={authActionDisabled}
                  onChange={(event) => handleAuthInputChange("name", event)}
                />
              </label>
              <button type="submit" className="primary-button full-width" disabled={authActionDisabled}>
                {copy.auth.actions.signInEmail}
              </button>
            </form>
          ) : null}

          {authMode === "phone" ? (
            phoneStep === "enter" ? (
              <form className="auth-form" onSubmit={handleSendOtp}>
                <label>
                  {copy.auth.fields.name}
                  <input
                    type="text"
                    value={authFormState.name}
                    placeholder={copy.auth.placeholders.name}
                    disabled={authActionDisabled}
                    onChange={(event) => handleAuthInputChange("name", event)}
                  />
                </label>
                <label>
                  {copy.auth.fields.phone}
                  <input
                    type="tel"
                    value={authFormState.phone}
                    placeholder={copy.auth.placeholders.phone}
                    disabled={authActionDisabled}
                    onChange={(event) => handleAuthInputChange("phone", event)}
                  />
                </label>
                <button type="submit" className="primary-button full-width" disabled={authActionDisabled}>
                  {copy.auth.actions.sendCode}
                </button>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleVerifyOtp}>
                <div className="otp-summary">
                  <strong>{copy.auth.otpSummary(authFormState.phone)}</strong>
                  <p>{copy.auth.otpHint}</p>
                </div>
                <label>
                  {copy.auth.fields.otp}
                  <input
                    type="text"
                    value={authFormState.otp}
                    placeholder={copy.auth.placeholders.otp}
                    maxLength={4}
                    disabled={authActionDisabled}
                    onChange={(event) => handleAuthInputChange("otp", event)}
                  />
                </label>
                <div className="otp-actions">
                  <button type="submit" className="primary-button full-width" disabled={authActionDisabled}>
                    {copy.auth.actions.verifyPhone}
                  </button>
                  <button
                    type="button"
                    className="secondary-button full-width"
                    onClick={() => setPhoneStep("enter")}
                    disabled={authActionDisabled}
                  >
                    {copy.auth.actions.changeNumber}
                  </button>
                </div>
              </form>
            )
          ) : null}

          {visibleAuthNotice ? (
            <div className={`auth-notice ${visibleAuthNotice.tone}`}>
              <Check size={16} />
              <span>{visibleAuthNotice.text}</span>
            </div>
          ) : null}
        </div>
      </section>
    );

  return (
    <div className={`app-shell ${isArabic ? "is-rtl" : ""}`} dir={isArabic ? "rtl" : "ltr"}>
      <div className="phone-frame">
        <div className="phone-screen">
          <div className="device-notch" aria-hidden="true" />
          <div className="device-statusbar" aria-hidden="true">
            <span>{isArabic ? "٩:٤١" : "9:41"}</span>
            <div className="device-status-icons">
              <span>5G</span>
              <span className="device-status-dot" />
              <span className="device-status-battery">
                <span />
              </span>
            </div>
          </div>
          {showIntroAuth || showAuthLoading ? null : (
            <header className="app-topbar">
              <div className="brand-lockup">
                <div className="brand-badge">AY</div>
                <div>
                  <p className="eyebrow">{copy.topbar.title}</p>
                </div>
              </div>

              <div className="topbar-tools">
                <div className="language-switcher" role="group" aria-label={language === "ar" ? "اللغة" : "Language"}>
                  <button
                    type="button"
                    className={`language-switcher-button ${language === "en" ? "is-active" : ""}`}
                    onClick={() => setLanguage("en")}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    className={`language-switcher-button ${language === "ar" ? "is-active" : ""}`}
                    onClick={() => setLanguage("ar")}
                  >
                    AR
                  </button>
                </div>
                {authUser ? (
                  <div className="account-tools">
                    <div className="user-chip">
                      <span className="user-avatar">{getInitials(authUser.name)}</span>
                      <div className="user-chip-copy">
                        <strong>{authUser.name}</strong>
                        <span>{authUser.phoneVerified ? (isArabic ? "موثّق" : "Verified") : (isArabic ? "عضو" : "Member")}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ghost-button compact-button"
                      onClick={handleSignOut}
                      disabled={authPending}
                    >
                      {copy.common.signOut}
                    </button>
                  </div>
                ) : null}
              </div>
            </header>
          )}

          <main
            ref={mainContentRef}
            className={`app-main ${showIntroAuth || showAuthLoading ? "intro-main" : ""} ${showBottomTabBar ? "has-bottom-tabs" : ""}`}
          >
            {authScreen}
            {flowStep === "onboarding" ? (
              <section className="screen-section">
                <StepHeader
                  index={onboardingStepIndex + 1}
                  total={onboarding.slides.length}
                  label={onboarding.eyebrow}
                  title={onboarding.title}
                  description={onboarding.description}
                  stepLabel={onboarding.helper}
                  onBack={onboardingStepIndex > 0 ? handleOnboardingBack : undefined}
                  backLabel={copy.common.back}
                  hideTrack
                />

                <div
                  className="screen-card onboarding-card"
                  style={{
                    background: `linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, ${currentOnboardingSlide.color}12 100%)`,
                  }}
                >
                  {authUser ? <div className="welcome-pill">{onboarding.welcome(authUser.name)}</div> : null}

                  <div className="onboarding-stepper" aria-label={copy.common.stepLabel(onboardingStepIndex + 1, onboarding.slides.length)}>
                    {onboarding.slides.map((slide, index) => {
                      const isActive = index === onboardingStepIndex;

                      return (
                        <button
                          key={slide.id}
                          type="button"
                          className={`onboarding-step-tab ${isActive ? "is-active" : ""}`}
                          onClick={() => setOnboardingStepIndex(index)}
                          aria-current={isActive ? "step" : undefined}
                          style={
                            isActive
                              ? {
                                  background: `${slide.color}16`,
                                  boxShadow: `inset 0 0 0 1px ${slide.color}28`,
                                }
                              : undefined
                          }
                        >
                          <span
                            className="onboarding-step-index"
                            style={isActive ? { backgroundColor: slide.color, color: "#fff" } : undefined}
                          >
                            {index + 1}
                          </span>
                          <span className="onboarding-step-label">{slide.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="onboarding-spotlight">
                    <div className="onboarding-hero">
                      <span
                        className="onboarding-icon"
                        style={{
                          backgroundColor: `${currentOnboardingSlide.color}20`,
                          color: currentOnboardingSlide.color,
                        }}
                      >
                        {renderOnboardingIcon(currentOnboardingSlide.id)}
                      </span>

                      <div className="onboarding-copy">
                        <span
                          className="onboarding-kicker"
                          style={{
                            backgroundColor: `${currentOnboardingSlide.color}18`,
                            color: currentOnboardingSlide.color,
                          }}
                        >
                          {currentOnboardingSlide.label}
                        </span>
                        <h3>{currentOnboardingSlide.title}</h3>
                        <p>{currentOnboardingSlide.description}</p>
                      </div>
                    </div>

                    <div className="bullet-list">
                      {currentOnboardingSlide.points.map((point) => (
                        <div key={point} className="bullet-item">
                          <Check size={16} />
                          <span>{point}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="onboarding-preview">
                    <div className="onboarding-preview-header">
                      <strong>{currentOnboardingSlide.previewTitle}</strong>
                      <span>{currentOnboardingSlide.note}</span>
                    </div>

                    <div className="onboarding-preview-grid">
                      {currentOnboardingSlide.previewCards.map((card) => {
                        const accent = card.accent ?? currentOnboardingSlide.color;

                        return (
                          <div
                            key={card.title}
                            className="onboarding-preview-card"
                            style={{
                              background: `${accent}12`,
                              borderColor: `${accent}22`,
                            }}
                          >
                            <strong>{card.title}</strong>
                            <p>{card.description}</p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="onboarding-footer-note">{onboarding.reassurance}</div>
                </div>

                <div className="step-footer">
                  <button type="button" className="ghost-button full-width" onClick={handleFinishOnboarding}>
                    {onboarding.skip}
                  </button>
                  <button type="button" className="primary-button full-width" onClick={handleOnboardingContinue}>
                    {onboardingStepIndex === onboarding.slides.length - 1 ? onboarding.start : onboarding.next}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "goals" ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={copy.goals.eyebrow}
                  title={copy.goals.title}
                  description={copy.goals.description}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                />
                <div className="screen-card dashboard-card">
                  <div className="dashboard-card-topline">
                    <div>
                      <span className="eyebrow">{isArabic ? "لوحة اليوم" : "Today at Ananda"}</span>
                      <h3>{isArabic ? `أهلاً ${memberFirstName}` : `Hi, ${memberFirstName}`}</h3>
                      <p>{dashboardFocusSummary}</p>
                    </div>
                    <span className="dashboard-icon-chip" aria-hidden="true">
                      <Bell size={18} />
                    </span>
                  </div>

                  <div className="dashboard-highlight-card">
                    <div className="dashboard-highlight-copy">
                      <span>{isArabic ? "تقدمك في التدفق الموجّه" : "Guided flow progress"}</span>
                      <strong>
                        {isArabic
                          ? `${formatCount(dashboardProgressCompleted, language)} من ${formatCount(
                              dashboardProgressTotal,
                              language,
                            )} جاهزة`
                          : `${dashboardProgressCompleted} of ${dashboardProgressTotal} steps ready`}
                      </strong>
                      <p>
                        {selectedGoals.length > 0
                          ? isArabic
                            ? "تم حفظ نيتك، والخطوة التالية هي مشاهدة الحصص المناسبة لك."
                            : "Your focus is saved. Next, we’ll show the classes that fit it best."
                          : isArabic
                            ? "ابدئي باختيار هدفك اليوم أو افتحي قائمة كل الحصص مباشرة."
                            : "Start with your focus today, or jump straight into the full class list."}
                      </p>
                    </div>
                    <div className="dashboard-progress-orb">
                      <strong>{Math.round(dashboardProgressPercent)}%</strong>
                      <span>{isArabic ? "جاهز" : "ready"}</span>
                    </div>
                  </div>

                  <div className="dashboard-progress-bar" aria-hidden="true">
                    <span style={{ width: `${dashboardProgressPercent}%` }} />
                  </div>

                  <div className="dashboard-shortcuts">
                    <button
                      type="button"
                      className="dashboard-shortcut is-active"
                      onClick={() => {
                        setBrowseAllClasses(false);
                        setFlowStep("goals");
                      }}
                    >
                      <BookOpen size={16} />
                      <span>{isArabic ? "التدفق الموجّه" : "Guided path"}</span>
                    </button>
                    <button type="button" className="dashboard-shortcut" onClick={handleViewAllClasses}>
                      <CalendarDays size={16} />
                      <span>{isArabic ? "كل الحصص" : "All classes"}</span>
                    </button>
                    <div className="dashboard-shortcut is-muted">
                      <Bookmark size={16} />
                      <span>{isArabic ? "مفضلاتك" : "Saved"}</span>
                    </div>
                  </div>

                  {dashboardUpcomingSession ? (
                    <div className="dashboard-upcoming-card">
                      <div>
                        <span className="eyebrow">{isArabic ? "القادم في الاستوديو" : "Up next at the studio"}</span>
                        <strong>
                          {isArabic ? dashboardUpcomingSession.yogaClass.nameAr : dashboardUpcomingSession.yogaClass.name}
                        </strong>
                        <p>
                          {isArabic ? dashboardUpcomingSession.instructor.nameAr : dashboardUpcomingSession.instructor.name}
                          {` · ${formatDuration(dashboardUpcomingSession.yogaClass.duration, language)}`}
                        </p>
                      </div>
                      <div className="dashboard-upcoming-meta">
                        <span>
                          <CalendarDays size={15} />
                          {formatDate(dashboardUpcomingSession.date, language)}
                        </span>
                        <span>
                          <Clock3 size={15} />
                          {formatTime(
                            dashboardUpcomingSession.date,
                            dashboardUpcomingSession.startTime,
                            language,
                          )}
                        </span>
                        <span className="meta-pill muted">
                          {getAvailabilityLabel(dashboardUpcomingSession, language)}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="screen-card goals-panel">
                  <div className="goals-panel-header">
                    <div>
                      <span className="eyebrow">{isArabic ? "اختيار اليوم" : "Today’s focus"}</span>
                      <h3>{isArabic ? "اختاري نيتك" : "Choose your focus"}</h3>
                    </div>
                    <p>
                      {isArabic
                        ? "سنستخدم اختيارك لترتيب الحصص الأنسب أولاً."
                        : "We’ll use this to rank the classes that fit you first."}
                    </p>
                  </div>
                  <div className="goal-grid">
                    {goalOptions.map((goal) => {
                      const goalCopy = getGoalContent(goal.id, language);
                      const isSelected = selectedGoals.includes(goal.id);

                      return (
                        <button
                          key={goal.id}
                          type="button"
                          className={`choice-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => toggleGoal(goal.id)}
                        >
                          <span className="goal-icon" style={{ backgroundColor: `${goal.color}20`, color: goal.color }}>
                            {renderGoalIcon(goal.id)}
                          </span>
                          <div>
                            <strong>{goalCopy.title}</strong>
                            <p>{goalCopy.description}</p>
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      className="choice-card browse-all-card"
                      onClick={handleViewAllClasses}
                    >
                      <span className="goal-icon" style={{ backgroundColor: "rgba(111, 132, 166, 0.16)", color: "#6f84a6" }}>
                        <Clock3 size={18} />
                      </span>
                      <div>
                        <strong>{copy.goals.browseAllTitle}</strong>
                        <p>{copy.goals.browseAllDescription}</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="step-footer">
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={selectedGoals.length === 0}
                    onClick={handleGoalsContinue}
                  >
                    {copy.goals.cta}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "recommendations" ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={browseAllClasses ? copy.recommendations.allEyebrow : copy.recommendations.eyebrow}
                  title={browseAllClasses ? copy.recommendations.allTitle : copy.recommendations.title}
                  description={browseAllClasses ? copy.recommendations.allDescription : copy.recommendations.description}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                  onBack={goBack}
                  backLabel={copy.common.back}
                />
                {visibleClassOptions.length > 0 ? (
                  browseAllClasses ? (
                    <div className="screen-card class-directory-card">
                      <div className="class-directory-header">
                        <div>
                          <span className="eyebrow">{isArabic ? "هذا الأسبوع" : "This week"}</span>
                          <h3>{copy.recommendations.allTitle}</h3>
                        </div>
                        <div className="directory-filter-chip">
                          <SlidersHorizontal size={16} />
                          <span>{isArabic ? "كل المستويات" : "All levels"}</span>
                        </div>
                      </div>

                      <div className="directory-day-strip" aria-hidden="true">
                        {directoryDays.map((date, index) => {
                          const isActive =
                            recommendationSelection?.nextSession.date === date || (!recommendationSelection && index === 0);

                          return (
                            <div key={date} className={`directory-day-pill ${isActive ? "is-active" : ""}`}>
                              <strong>{formatDate(date, language, { weekday: "short" })}</strong>
                              <span>{formatDate(date, language, { day: "numeric", month: "short" })}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div className="class-directory-list">
                        {visibleClassOptions.map((recommendation) => {
                          const snapshot = getSessionSnapshot(recommendation.nextSession);
                          const isSelected = selectedClassId === recommendation.yogaClass.id;

                          return (
                            <button
                              key={recommendation.yogaClass.id}
                              type="button"
                              className={`class-directory-row ${isSelected ? "is-selected" : ""}`}
                              onClick={() => handleChooseClass(recommendation.yogaClass.id)}
                            >
                              <span className="class-directory-thumb" aria-hidden="true" />
                              <div className="class-directory-copy">
                                <div className="class-directory-topline">
                                  <strong>{isArabic ? recommendation.yogaClass.nameAr : recommendation.yogaClass.name}</strong>
                                  <span className="class-directory-price">
                                    {formatCurrency(recommendation.yogaClass.price, language)}
                                  </span>
                                </div>
                                <p>
                                  {getCategoryLabel(recommendation.yogaClass.category, language)} ·{" "}
                                  {getDifficultyLabel(recommendation.yogaClass.difficulty, language)}
                                </p>
                                <div className="class-directory-meta">
                                  <span>
                                    <CalendarDays size={15} />
                                    {formatDate(snapshot.date, language)}
                                  </span>
                                  <span>
                                    <Clock3 size={15} />
                                    {formatTime(snapshot.date, snapshot.startTime, language)}
                                  </span>
                                </div>
                                <div className="class-directory-meta">
                                  <span>
                                    <Users size={15} />
                                    {isArabic ? snapshot.instructor.nameAr : snapshot.instructor.name}
                                  </span>
                                  <span className="meta-pill muted">{getAvailabilityLabel(snapshot, language)}</span>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="card-stack">
                      {visibleClassOptions.map((recommendation) => {
                        const snapshot = getSessionSnapshot(recommendation.nextSession);
                        const matches = recommendation.matchingGoals.map((goal) => getGoalContent(goal, language).title);
                        const isSelected = selectedClassId === recommendation.yogaClass.id;

                        return (
                          <button
                            key={recommendation.yogaClass.id}
                            type="button"
                            className={`screen-card recommendation-card ${isSelected ? "is-selected" : ""}`}
                            onClick={() => handleChooseClass(recommendation.yogaClass.id)}
                          >
                            <div className="choice-topline">
                              <span className="meta-pill">{getCategoryLabel(recommendation.yogaClass.category, language)}</span>
                              <span className="meta-pill muted">{getAvailabilityLabel(snapshot, language)}</span>
                            </div>
                            <h3>{isArabic ? recommendation.yogaClass.nameAr : recommendation.yogaClass.name}</h3>
                            <p>{getClassDescription(recommendation.yogaClass, language)}</p>
                            {matches.length > 0 ? (
                              <div className="match-chip-row">
                                {matches.map((match) => (
                                  <span key={match} className="match-chip">
                                    {copy.recommendations.matchPrefix} {match}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                            <div className="summary-grid compact">
                              <SummaryRow
                                label={copy.recommendations.nextSession}
                                value={`${formatDate(snapshot.date, language)} · ${formatTime(snapshot.date, snapshot.startTime, language)}`}
                              />
                              <SummaryRow
                                label={copy.common.difficulty}
                                value={getDifficultyLabel(recommendation.yogaClass.difficulty, language)}
                              />
                              <SummaryRow
                                label={copy.common.price}
                                value={formatCurrency(recommendation.yogaClass.price, language)}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="screen-card empty-card">
                    <p>{browseAllClasses ? copy.recommendations.allEmpty : copy.recommendations.noResults}</p>
                  </div>
                )}

                <div className="step-footer">
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={!selectedClassId}
                    onClick={handleGoToDetails}
                  >
                    {copy.recommendations.cta}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "details" && selectedClass ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={copy.details.eyebrow}
                  title={copy.details.title}
                  description={copy.details.description}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                  onBack={goBack}
                  backLabel={copy.common.back}
                />

                <div className="screen-card detail-hero-card">
                  <div className="detail-hero-toolbar">
                    <div className="detail-chip-row">
                      <span className="meta-pill">{getCategoryLabel(selectedClass.category, language)}</span>
                      <span className="meta-pill muted">{getDifficultyLabel(selectedClass.difficulty, language)}</span>
                    </div>
                    <span className="detail-bookmark" aria-hidden="true">
                      <Bookmark size={16} />
                    </span>
                  </div>
                  <h3>{isArabic ? selectedClass.nameAr : selectedClass.name}</h3>
                  <p>{getClassDescription(selectedClass, language)}</p>

                  <div className="detail-meta-strip">
                    <div className="detail-meta-pill">
                      <Clock3 size={16} />
                      <div>
                        <span>{copy.common.duration}</span>
                        <strong>{formatDuration(selectedClass.duration, language)}</strong>
                      </div>
                    </div>
                    <div className="detail-meta-pill">
                      <Users size={16} />
                      <div>
                        <span>{copy.common.teacher}</span>
                        <strong>{selectedInstructor ? (isArabic ? selectedInstructor.nameAr : selectedInstructor.name) : "—"}</strong>
                      </div>
                    </div>
                    <div className="detail-meta-pill">
                      <CalendarDays size={16} />
                      <div>
                        <span>{copy.common.openSessions}</span>
                        <strong>{formatCount(selectedClassSessions.length, language)}</strong>
                      </div>
                    </div>
                  </div>

                  {nextDetailSession ? (
                    <div className="detail-host-card">
                      <div>
                        <span className="eyebrow">{isArabic ? "الموعد الأقرب" : "Closest session"}</span>
                        <strong>{formatDate(nextDetailSession.date, language, longDateOptions)}</strong>
                        <p>
                          {formatTime(nextDetailSession.date, nextDetailSession.startTime, language)} –{" "}
                          {formatTime(nextDetailSession.date, nextDetailSession.endTime, language)}
                        </p>
                      </div>
                      <span className="meta-pill muted">{getAvailabilityLabel(nextDetailSession, language)}</span>
                    </div>
                  ) : null}
                </div>

                {detailBenefitCards.length > 0 ? (
                  <div className="screen-card detail-benefits-card">
                    <div className="detail-section-heading">
                      <h3>{copy.details.experienceTitle}</h3>
                      <p>
                        {isArabic ? "فوائد مرتبطة بالهدف الذي اخترته." : "Benefits tied to the goal you picked."}
                      </p>
                    </div>
                    <div className="detail-benefit-grid">
                      {detailBenefitCards.map(({ Icon, accent, title, description }) => (
                        <div key={title} className="detail-benefit-item">
                          <span className="detail-benefit-icon" style={{ backgroundColor: `${accent}16`, color: accent }}>
                            <Icon size={18} />
                          </span>
                          <div>
                            <strong>{title}</strong>
                            <p>{description}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="screen-card">
                  <h3>{copy.details.schedulePreview}</h3>
                  {selectedClassSessions.length > 0 ? (
                    <div className="mini-session-list">
                      {selectedClassSessions.slice(0, 3).map((session) => {
                        const snapshot = getSessionSnapshot(session);
                        return (
                          <div key={session.id} className="mini-session-row">
                            <div>
                              <strong>{formatDate(snapshot.date, language, longDateOptions)}</strong>
                              <p>
                                {formatTime(snapshot.date, snapshot.startTime, language)} – {formatTime(snapshot.date, snapshot.endTime, language)}
                              </p>
                            </div>
                            <span className="meta-pill muted">{getAvailabilityLabel(snapshot, language)}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p>{copy.details.noSessions}</p>
                  )}
                </div>

                <div className="step-footer">
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={selectedClassSessions.length === 0}
                    onClick={handleGoToSchedule}
                  >
                    {copy.details.cta}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "schedule" && selectedClass ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={copy.schedule.eyebrow}
                  title={copy.schedule.title}
                  description={copy.schedule.description}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                  onBack={goBack}
                  backLabel={copy.common.back}
                />

                <div className="screen-card inline-summary">
                  <strong>{isArabic ? selectedClass.nameAr : selectedClass.name}</strong>
                  <span>{formatDuration(selectedClass.duration, language)}</span>
                </div>

                <div className="card-stack">
                  {selectedClassSessions.map((session) => {
                    const snapshot = getSessionSnapshot(session);
                    const isSelected = selectedSessionId === session.id;
                    return (
                      <button
                        key={session.id}
                        type="button"
                        className={`screen-card session-card ${isSelected ? "is-selected" : ""}`}
                        onClick={() => setSelectedSessionId(session.id)}
                      >
                        <div className="choice-topline">
                          <strong>{formatDate(snapshot.date, language, longDateOptions)}</strong>
                          <span className="meta-pill muted">{getAvailabilityLabel(snapshot, language)}</span>
                        </div>
                        <div className="meta-row">
                          <span>
                            <Clock3 size={15} />
                            {formatTime(snapshot.date, snapshot.startTime, language)} – {formatTime(snapshot.date, snapshot.endTime, language)}
                          </span>
                          <span>
                            <Users size={15} />
                            {isArabic ? snapshot.instructor.nameAr : snapshot.instructor.name}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="step-footer">
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={!selectedSessionId}
                    onClick={() => setFlowStep("payment")}
                  >
                    {copy.schedule.cta}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "payment" && selectedClass && selectedSessionSnapshot ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={copy.payment.eyebrow}
                  title={copy.payment.title}
                  description={copy.payment.description}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                  onBack={goBack}
                  backLabel={copy.common.back}
                />

                <div className="screen-card">
                  <h3>{copy.payment.packageTitle}</h3>
                  <div className="card-stack">
                    {memberships.map((membership) => {
                      const isSelected = selectedPackageId === membership.id;
                      return (
                        <button
                          key={membership.id}
                          type="button"
                          className={`screen-card option-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => setSelectedPackageId(membership.id)}
                        >
                          <div className="choice-topline">
                            <strong>{language === "ar" ? membership.nameAr : membership.name}</strong>
                            {membership.popular ? <span className="meta-pill">{isArabic ? "مميز" : "Popular"}</span> : null}
                          </div>
                          <p>
                            {formatSessionsIncluded(membership.sessionsIncluded, language)} · {formatCurrency(membership.price, language)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="screen-card">
                  <h3>{copy.payment.methodTitle}</h3>
                  <div className="card-stack">
                    {paymentMethodOptions.map((method) => {
                      const methodCopy = getPaymentMethodContent(method.id, language);
                      const isSelected = selectedPaymentMethod === method.id;
                      return (
                        <button
                          key={method.id}
                          type="button"
                          className={`screen-card option-card ${isSelected ? "is-selected" : ""}`}
                          onClick={() => setSelectedPaymentMethod(method.id)}
                        >
                          <div className="choice-topline">
                            <span className="provider-badge" style={{ backgroundColor: method.accent }}>
                              {method.badge}
                            </span>
                            <div className="payment-copy">
                              <strong>{methodCopy.title}</strong>
                              <p>{methodCopy.description}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="demo-note">{copy.payment.demoNote}</div>
                </div>

                <div className="screen-card summary-card">
                  <SummaryRow
                    label={copy.common.package}
                    value={language === "ar" ? selectedPackage.nameAr : selectedPackage.name}
                  />
                  <SummaryRow
                    label={copy.common.schedule}
                    value={`${formatDate(selectedSessionSnapshot.date, language)} · ${formatTime(selectedSessionSnapshot.date, selectedSessionSnapshot.startTime, language)}`}
                  />
                  <SummaryRow
                    label={copy.common.teacher}
                    value={isArabic ? selectedSessionSnapshot.instructor.nameAr : selectedSessionSnapshot.instructor.name}
                  />
                  <SummaryRow label={copy.common.price} value={formatCurrency(selectedPackage.price, language)} />
                </div>

                <div className="step-footer">
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={!selectedPaymentMethod}
                    onClick={handleCompleteBooking}
                  >
                    {copy.payment.cta(formatCurrency(selectedPackage.price, language))}
                  </button>
                </div>
              </section>
            ) : null}

            {flowStep === "confirmation" && confirmedBooking && selectedClass && selectedSessionSnapshot && calendarLinks ? (
              <section className="screen-section">
                <StepHeader
                  index={progressIndex}
                  total={guidedSteps.length}
                  label={copy.confirmation.eyebrow}
                  title={confirmedBooking.status === "confirmed" ? copy.confirmation.title : copy.confirmation.waitlistTitle}
                  description={confirmedBooking.status === "confirmed" ? copy.confirmation.descriptionConfirmed : copy.confirmation.descriptionWaitlist}
                  stepLabel={copy.common.stepLabel(progressIndex, guidedSteps.length)}
                />

                <div className="screen-card success-card">
                  <div className="success-badge">
                    <Check size={22} />
                  </div>
                  <div className="summary-grid compact">
                    <SummaryRow
                      label={copy.common.schedule}
                      value={`${formatDate(selectedSessionSnapshot.date, language, longDateOptions)} · ${formatTime(selectedSessionSnapshot.date, selectedSessionSnapshot.startTime, language)}`}
                    />
                    <SummaryRow
                      label={copy.common.teacher}
                      value={isArabic ? selectedSessionSnapshot.instructor.nameAr : selectedSessionSnapshot.instructor.name}
                    />
                    <SummaryRow
                      label={copy.common.package}
                      value={language === "ar" ? selectedPackage.nameAr : selectedPackage.name}
                    />
                    <SummaryRow
                      label={copy.common.paymentMethod}
                      value={getPaymentMethodContent(confirmedBooking.paymentMethod, language).title}
                    />
                    <SummaryRow
                      label={isArabic ? "الحالة" : "Status"}
                      value={confirmedBooking.status === "confirmed" ? copy.common.confirmed : copy.common.waitlist}
                    />
                    <SummaryRow label={copy.common.location} value={isArabic ? studioInfo.addressAr : studioInfo.address} />
                  </div>
                </div>

                <div className="screen-card">
                  <h3>{copy.confirmation.calendarTitle}</h3>
                  <p className="screen-supporting-text">{copy.confirmation.calendarText}</p>
                  <div className="calendar-actions">
                    <a className="primary-button full-width" href={calendarLinks.ics} download={calendarLinks.filename}>
                      {copy.confirmation.appleCalendar}
                    </a>
                    <a className="secondary-button full-width" href={calendarLinks.google} target="_blank" rel="noreferrer">
                      {copy.confirmation.googleCalendar}
                    </a>
                    <a className="secondary-button full-width" href={calendarLinks.outlook} target="_blank" rel="noreferrer">
                      {copy.confirmation.outlookCalendar}
                    </a>
                  </div>
                </div>

                <div className="step-footer">
                  <button
                    type="button"
                    className="secondary-button full-width"
                    onClick={() => {
                      setSelectedSessionId("");
                      setSelectedPaymentMethod("");
                      setConfirmedBooking(null);
                      setFlowStep("recommendations");
                    }}
                  >
                    {copy.confirmation.another}
                  </button>
                  <button
                    type="button"
                    className="ghost-button full-width"
                    onClick={() => {
                      resetJourney();
                      setFlowStep("goals");
                    }}
                  >
                    {copy.common.startOver}
                  </button>
                </div>
              </section>
            ) : null}
          </main>
          {showBottomTabBar ? (
            <BottomTabBar activeTab={activeBottomTab} labels={copy.navigation} onSelect={handleBottomTabSelect} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StepHeader({
  index,
  total,
  label,
  title,
  description,
  stepLabel,
  onBack,
  backLabel,
  hideTrack,
}: {
  index: number;
  total: number;
  label: string;
  title: string;
  description: string;
  stepLabel: string;
  onBack?: () => void;
  backLabel?: string;
  hideTrack?: boolean;
}) {
  return (
    <div className="step-header">
      {onBack ? (
        <button type="button" className="back-button" onClick={onBack}>
          <span aria-hidden="true">←</span>
          {backLabel}
        </button>
      ) : null}
      <div className="progress-row">
        <span className="eyebrow">{label}</span>
        <strong>{stepLabel}</strong>
      </div>
      {hideTrack ? null : (
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${(index / total) * 100}%` }} />
        </div>
      )}
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}


function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="summary-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function BottomTabBar({
  activeTab,
  labels,
  onSelect,
}: {
  activeTab: BottomTabId;
  labels: {
    home: string;
    schedule: string;
    community: string;
    profile: string;
  };
  onSelect: (tab: BottomTabId) => void;
}) {
  const tabs: Array<{
    id: BottomTabId;
    label: string;
    icon: typeof Home;
    isDisabled?: boolean;
  }> = [
    { id: "home", label: labels.home, icon: Home },
    { id: "schedule", label: labels.schedule, icon: CalendarDays },
    { id: "community", label: labels.community, icon: Users, isDisabled: true },
    { id: "profile", label: labels.profile, icon: UserRound, isDisabled: true },
  ];

  return (
    <nav className="bottom-tab-bar" aria-label="Primary">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.id === activeTab;

        return (
          <button
            key={tab.id}
            type="button"
            className={`bottom-tab-button ${isActive ? "is-active" : ""}`}
            onClick={() => onSelect(tab.id)}
            disabled={tab.isDisabled}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="bottom-tab-icon">
              <Icon size={18} />
            </span>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default App;
