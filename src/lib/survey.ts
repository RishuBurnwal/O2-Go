import { products, type Product } from "./catalog";

/** Copy used at the top of the quiz, mirroring the reference survey. */
export const quizIntro =
  "Answer ten short scenario questions and we'll rank every concentrator we stock against your daily life, flow needs and budget.";

export type QuizContact = { name: string; phone: string; email: string; comments: string };

export type QuizAnswerValue = string;

/** The typed answer set the whole quiz is built around. */
export type QuizAnswers = {
  picks: Record<string, QuizAnswerValue | null>;
  contact: QuizContact;
};

export const emptyAnswers: QuizAnswers = {
  picks: {},
  contact: { name: "", phone: "", email: "", comments: "" },
};

export type QuizOption = {
  value: string;
  label: string;
  hint?: string;
  /** Rendered next to the selected option and on the result screen. */
  notice?: string;
  /** Sentence fragment used in the "why this matches you" paragraph. */
  summary?: string;
  /** One scoring function per option. Returns 0..1 (it is clamped). */
  score: (product: Product) => number;
};

export type QuizQuestion = {
  id: string;
  title: string;
  help: string;
  /** How much this answer shapes the ranking (higher = more weight). */
  weight: number;
  options: QuizOption[];
};

// ---------------------------------------------------------------------------
// Normalisation helpers (data-driven so the scores survive catalog changes).
// ---------------------------------------------------------------------------

type Range = { min: number; max: number };

const spread = (read: (product: Product) => number): Range => {
  const values = products.map(read).filter((value) => Number.isFinite(value));
  if (values.length === 0) return { min: 0, max: 0 };
  return { min: Math.min(...values), max: Math.max(...values) };
};

const priceRange = spread((p) => p.price);
const weightRange = spread((p) => p.weight);
const batteryRange = spread((p) => p.batteryHours);
const settingRange = spread((p) => p.maxSetting);

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

const normalize = (value: number, range: Range) => {
  if (!Number.isFinite(value) || range.max <= range.min) return 0.5;
  return clamp01((value - range.min) / (range.max - range.min));
};

/** Invert a range so the smallest value scores highest. */
const favorLow = (value: number, range: Range) => 1 - normalize(value, range);

/** 1 once the product reaches the target, sliding down below it. */
const meets = (value: number, target: number) => (target <= 0 ? 1 : clamp01(value / target));

/** Soft budget ceiling: full marks at or under budget, falling off $600 above it. */
const withinBudget = (price: number, budget: number) => clamp01(1 - (price - budget) / 600);

/** "Up to 38 dB" style copy, with a sensible fallback when a spec has no number. */
const noiseValues = products
  .map((p) => /([\d.]+)\s*dB/i.exec(p.noise))
  .map((match) => (match ? Number.parseFloat(match[1]!) : Number.NaN))
  .filter((value) => Number.isFinite(value));
const noiseFallback = noiseValues.length
  ? noiseValues.reduce((sum, value) => sum + value, 0) / noiseValues.length
  : 40;

const noiseDb = (product: Product) => {
  const match = /([\d.]+)\s*dB/i.exec(product.noise);
  return match ? Number.parseFloat(match[1]!) : noiseFallback;
};
const noiseRange = spread(noiseDb);

const lightest = (p: Product) => favorLow(p.weight, weightRange);
const cheapest = (p: Product) => favorLow(p.price, priceRange);
const runtime = (p: Product) => normalize(p.batteryHours, batteryRange);
const flow = (p: Product) => normalize(p.maxSetting, settingRange);
const quiet = (p: Product) => favorLow(noiseDb(p), noiseRange);
const flyable = (p: Product) => (p.faa ? 1 : 0.3);

// ---------------------------------------------------------------------------
// Ten scenario questions (plus the contact step rendered in survey.tsx).
// ---------------------------------------------------------------------------

export const quizQuestions: QuizQuestion[] = [
  {
    id: "lifestyle",
    title: "Where will you use your concentrator most?",
    help: "Think about a normal week, not a one-off trip.",
    weight: 3,
    options: [
      {
        value: "home",
        label: "Around the house and neighborhood",
        hint: "Daily walks, yard work, nearby visits",
        summary: "you mostly stay close to home",
        score: (p) => 0.45 * lightest(p) + 0.3 * meets(p.batteryHours, 4) + 0.25 * quiet(p),
      },
      {
        value: "errands",
        label: "Errands, church and family visits",
        hint: "In and out of the car several times a day",
        summary: "your days are built around errands and family visits",
        score: (p) =>
          0.4 * lightest(p) + 0.3 * meets(p.batteryHours, 4) + 0.2 * cheapest(p) + 0.1 * quiet(p),
      },
      {
        value: "travel",
        label: "Frequent travel — planes and hotels",
        hint: "Airports, security lines and hotel rooms",
        summary: "you travel often and want airport-friendly battery life",
        score: (p) =>
          0.4 * meets(p.batteryHours, 6) + 0.3 * lightest(p) + 0.2 * flyable(p) + 0.1 * quiet(p),
      },
      {
        value: "outdoors",
        label: "All-day outdoors and long outings",
        hint: "Hiking, fishing, whole days away from an outlet",
        summary: "you spend long days outdoors away from power",
        score: (p) => 0.55 * runtime(p) + 0.25 * meets(p.batteryHours, 6) + 0.2 * meets(p.maxSetting, 5),
      },
    ],
  },
  {
    id: "runtime",
    title: "How long do you need to run on battery?",
    help: "Between wall outlets, on a typical day out.",
    weight: 2.4,
    options: [
      {
        value: "1-2h",
        label: "1–2 hours",
        hint: "Short trips, never far from a charger",
        summary: "you're rarely far from a charger",
        score: (p) => 0.5 * meets(p.batteryHours, 2) + 0.3 * lightest(p) + 0.2 * cheapest(p),
      },
      {
        value: "3-4h",
        label: "3–4 hours",
        hint: "A morning or afternoon out",
        summary: "you need 3–4 hours on battery",
        score: (p) => 0.6 * meets(p.batteryHours, 4) + 0.25 * lightest(p) + 0.15 * cheapest(p),
      },
      {
        value: "5-6h",
        label: "5–6 hours",
        hint: "Most of a waking day",
        summary: "you need 5–6 hours on battery",
        score: (p) => 0.75 * meets(p.batteryHours, 6) + 0.25 * meets(p.maxSetting, 4),
      },
      {
        value: "7h-plus",
        label: "7+ hours — a full day",
        hint: "Out from breakfast until dinner",
        summary: "you need a full day on a single charge",
        score: (p) => 0.85 * meets(p.batteryHours, 8) + 0.15 * runtime(p),
      },
    ],
  },
  {
    id: "carry",
    title: "How will you carry it during the day?",
    help: "Carrying style decides how much weight matters.",
    weight: 1.8,
    options: [
      {
        value: "bag",
        label: "Shoulder bag or purse",
        hint: "Weight matters most",
        summary: "you carry it over your shoulder",
        score: (p) => 0.8 * lightest(p) + 0.2 * quiet(p),
      },
      {
        value: "short-walks",
        label: "Carry bag for short walks",
        hint: "Neighborhood and parking lots",
        summary: "you carry it in a bag for short walks",
        score: (p) => 0.55 * lightest(p) + 0.25 * meets(p.batteryHours, 4) + 0.2 * quiet(p),
      },
      {
        value: "backpack",
        label: "Backpack, hands-free",
        hint: "Hiking, shopping, sightseeing",
        summary: "you use a hands-free backpack",
        score: (p) => 0.45 * meets(p.batteryHours, 5) + 0.3 * lightest(p) + 0.25 * meets(p.maxSetting, 4),
      },
      {
        value: "cart",
        label: "Rolling cart or stays in the car",
        hint: "You rarely lift it",
        summary: "it rides on a cart or stays in the car",
        score: (p) => 0.6 * meets(p.batteryHours, 6) + 0.25 * meets(p.maxSetting, 5) + 0.15 * quiet(p),
      },
    ],
  },
  {
    id: "flow",
    title: "What flow setting did your prescriber order?",
    help: "Pick the closest match — a specialist confirms it before shipping.",
    weight: 2.6,
    options: [
      {
        value: "1-2",
        label: "Setting 1–2",
        hint: "Low flow support",
        summary: "your prescription is for flow setting 1–2",
        score: (p) => 0.45 * cheapest(p) + 0.3 * lightest(p) + 0.25 * meets(p.maxSetting, 2),
      },
      {
        value: "3-4",
        label: "Setting 3–4",
        hint: "Moderate flow support",
        summary: "your prescription is for flow setting 3–4",
        score: (p) => 0.6 * meets(p.maxSetting, 4) + 0.25 * lightest(p) + 0.15 * cheapest(p),
      },
      {
        value: "5-6",
        label: "Setting 5–6",
        hint: "Higher flow support",
        summary: "your prescription is for flow setting 5–6",
        score: (p) => 0.75 * meets(p.maxSetting, 6) + 0.25 * meets(p.batteryHours, 5),
      },
      {
        value: "unsure",
        label: "Not sure yet",
        hint: "Still being determined",
        notice:
          "No problem — a specialist can read your prescription and confirm the flow setting before your order ships.",
        summary: "you don't have a confirmed flow setting yet",
        score: (p) => 0.55 * meets(p.maxSetting, 4) + 0.35 * meets(p.maxSetting, 6) + 0.1 * runtime(p),
      },
    ],
  },
  {
    id: "user",
    title: "Who will use the concentrator most?",
    help: "This shapes how much we favour light weight and easy controls.",
    weight: 1.4,
    options: [
      {
        value: "self-active",
        label: "Me — I'm active day to day",
        summary: "you're an active adult using it yourself",
        score: (p) => 0.4 * runtime(p) + 0.3 * lightest(p) + 0.3 * flow(p),
      },
      {
        value: "senior",
        label: "A senior parent — I'm the caregiver",
        summary: "you're buying for a senior parent",
        score: (p) => 0.45 * lightest(p) + 0.35 * quiet(p) + 0.2 * meets(p.maxSetting, 4),
      },
      {
        value: "high-support",
        label: "Someone who needs maximum support",
        summary: "the user needs maximum flow support",
        score: (p) => 0.5 * meets(p.maxSetting, 6) + 0.3 * runtime(p) + 0.2 * meets(p.maxSetting, 5),
      },
      {
        value: "shared",
        label: "Shared between two people",
        summary: "two people share the device",
        score: (p) => 0.4 * lightest(p) + 0.3 * meets(p.batteryHours, 5) + 0.3 * meets(p.maxSetting, 5),
      },
    ],
  },
  {
    id: "travel",
    title: "Will you fly with your concentrator?",
    help: "Every model we stock is FAA-compliant; battery life is the real limit.",
    weight: 1.6,
    options: [
      {
        value: "often",
        label: "Yes — several trips a year",
        summary: "you fly several times a year",
        score: (p) => 0.4 * meets(p.batteryHours, 6) + 0.3 * lightest(p) + 0.2 * flyable(p) + 0.1 * quiet(p),
      },
      {
        value: "sometimes",
        label: "Occasionally",
        summary: "you fly occasionally",
        score: (p) => 0.45 * meets(p.batteryHours, 5) + 0.3 * lightest(p) + 0.25 * flyable(p),
      },
      {
        value: "never",
        label: "No air travel",
        hint: "Road trips and local outings only",
        summary: "you don't plan to fly with it",
        score: () => 0.5,
      },
    ],
  },
  {
    id: "noise",
    title: "How much does quiet operation matter?",
    help: "Measured in decibels at flow setting 2.",
    weight: 1.2,
    options: [
      {
        value: "very",
        label: "Very important",
        hint: "Bedroom, church or a shared room",
        summary: "quiet operation matters a lot",
        score: (p) => quiet(p),
      },
      {
        value: "somewhat",
        label: "Somewhat",
        summary: "you'd like it reasonably quiet",
        score: (p) => 0.5 + 0.5 * quiet(p),
      },
      {
        value: "not-really",
        label: "Not important",
        summary: "noise isn't a dealbreaker",
        score: () => 0.6,
      },
    ],
  },
  {
    id: "budget",
    title: "What's your budget for the device?",
    help: "Nothing is charged from this quiz — it only shapes your ranking.",
    weight: 2.2,
    options: [
      {
        value: "under-2400",
        label: "Under $2,400",
        summary: "your budget is under $2,400",
        score: (p) => withinBudget(p.price, 2400),
      },
      {
        value: "2400-2800",
        label: "$2,400 – $2,800",
        summary: "your budget sits between $2,400 and $2,800",
        score: (p) => withinBudget(p.price, 2800),
      },
      {
        value: "2800-3200",
        label: "$2,800 – $3,200",
        summary: "your budget sits between $2,800 and $3,200",
        score: (p) => withinBudget(p.price, 3200),
      },
      {
        value: "flexible",
        label: "Flexible — best fit wins",
        hint: "Pay more only if the device truly fits",
        summary: "your budget is flexible for the right device",
        score: (p) => 0.5 * flow(p) + 0.5 * runtime(p),
      },
    ],
  },
  {
    id: "payment",
    title: "How would you prefer to purchase?",
    help: "This changes which price points rank highest.",
    weight: 1.2,
    options: [
      {
        value: "credit-card",
        label: "Credit card",
        hint: "Pay in full today",
        summary: "you want to pay by credit card",
        score: (p) => (p.price < 2900 ? 1 : 0.4),
      },
      {
        value: "finance",
        label: "Finance",
        hint: "Monthly payments",
        summary: "you'd like to finance the purchase",
        score: (p) => 0.4 + 0.6 * normalize(p.price, priceRange),
      },
      {
        value: "insurance",
        label: "Insurance / Medicare",
        hint: "Coverage or reimbursement",
        notice:
          "A specialist will verify your insurance or Medicare eligibility. Your results are shown either way.",
        summary: "you're using insurance or Medicare",
        score: () => 0.8,
      },
      {
        value: "rent",
        label: "Rent",
        hint: "Short- or long-term rental",
        notice: "A specialist will confirm rental availability and monthly pricing for the models you like.",
        summary: "you're considering a rental",
        score: () => 0.8,
      },
    ],
  },
  {
    id: "timeframe",
    title: "When are you looking to purchase?",
    help: "Every model in stock ships once your prescription is verified.",
    weight: 0.8,
    options: [
      {
        value: "today",
        label: "Today / immediately",
        hint: "In stock and ready to ship",
        summary: "you want to order today",
        score: () => 1,
      },
      { value: "week", label: "Within the next week", summary: "you plan to order this week", score: () => 0.9 },
      { value: "month", label: "Within the next month", summary: "you plan to order this month", score: () => 0.85 },
      { value: "browsing", label: "Window shopping", summary: "you're still comparing options", score: () => 0.75 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

export type RankedProduct = { product: Product; score: number; percent: number; rank: number };

/** Hard limits implied by the scenario answers — a device that misses one slips down the list. */
type Requirements = { batteryHours: number; flowSetting: number; weightCap: number; budgetCap: number };

const requirementsFrom = (answers: QuizAnswers): Requirements => {
  const batteryByPick: Record<string, number> = { "1-2h": 2, "3-4h": 4, "5-6h": 6, "7h-plus": 8 };
  const flowByPick: Record<string, number> = { "1-2": 2, "3-4": 4, "5-6": 6 };
  const weightByCarry: Record<string, number> = { bag: 3.6, "short-walks": 4.6, backpack: 5.4, cart: 6.5 };
  const budgetByPick: Record<string, number> = { "under-2400": 2400, "2400-2800": 2800, "2800-3200": 3200 };

  return {
    batteryHours: batteryByPick[answers.picks["runtime"] ?? ""] ?? 0,
    flowSetting: flowByPick[answers.picks["flow"] ?? ""] ?? 0,
    weightCap: weightByCarry[answers.picks["carry"] ?? ""] ?? 0,
    budgetCap: budgetByPick[answers.picks["budget"] ?? ""] ?? 0,
  };
};

/**
 * Multiplied into the weighted score. Each term is 1 when the device clears the
 * requirement and drops off smoothly when it does not, so "needs 7+ hours" or
 * "must be under 3.6 lb" outweighs a pile of soft preferences.
 */
const fitGate = (product: Product, req: Requirements) => {
  const battery = req.batteryHours > 0 ? clamp01(product.batteryHours / req.batteryHours) : 1;
  const flow = req.flowSetting > 0 ? clamp01(product.maxSetting / req.flowSetting) : 1;
  const weight = req.weightCap > 0 ? clamp01(req.weightCap / product.weight) : 1;
  const budget = req.budgetCap > 0 ? clamp01(1 - (product.price - req.budgetCap) / 900) : 1;
  return battery * flow * weight * budget;
};

/**
 * Ranks every product in the catalog against the answers. Each answered
 * scenario contributes its question weight; the weighted score is scaled by the
 * hard-requirement gate and turned into a 55–99% match.
 */
export function rankProducts(answers: QuizAnswers): RankedProduct[] {
  const picks = quizQuestions.flatMap((question) => {
    const value = answers.picks[question.id];
    if (!value) return [];
    const option = question.options.find((candidate) => candidate.value === value);
    return option ? [{ option, weight: question.weight }] : [];
  });
  const weightTotal = picks.reduce((sum, pick) => sum + pick.weight, 0);
  const requirements = requirementsFrom(answers);

  return products
    .map((product) => {
      const raw = picks.reduce((sum, pick) => {
        const value = pick.option.score(product);
        return sum + pick.weight * (Number.isFinite(value) ? clamp01(value) : 0.5);
      }, 0);
      const ratio = weightTotal > 0 ? clamp01(raw / weightTotal) : 0;
      // 0.25 floor keeps a near-miss visible instead of scoring every device at 55%.
      const fit = Math.pow(clamp01(fitGate(product, requirements)), 0.8);
      const score = ratio * (0.25 + 0.75 * fit);
      const percent = Math.min(99, Math.max(55, Math.round(55 + score * 44)));
      return { product, score, percent, rank: 0 };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.product.price - b.product.price ||
        a.product.name.localeCompare(b.product.name),
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

// ---------------------------------------------------------------------------
// Human-readable result copy
// ---------------------------------------------------------------------------

/** The scenario line-up shown on the result screen as chips. */
export function scenarioPicks(answers: QuizAnswers): { id: string; label: string }[] {
  return quizQuestions.flatMap((question) => {
    const value = answers.picks[question.id];
    if (!value) return [];
    const option = question.options.find((candidate) => candidate.value === value);
    return option ? [{ id: question.id, label: option.label }] : [];
  });
}

/** Short "Why this matches you" paragraph built from the answers. */
export function matchSummary(answers: QuizAnswers): string {
  const phrases = quizQuestions.flatMap((question) => {
    const value = answers.picks[question.id];
    if (!value) return [];
    const option = question.options.find((candidate) => candidate.value === value);
    return option?.summary ? [option.summary] : [];
  });

  if (phrases.length === 0) {
    return `We ranked every concentrator on weight, battery life, flow settings, noise and price.`;
  }

  const lead = phrases.slice(0, 3);
  const list =
    lead.length === 1 ? lead[0]! : `${lead.slice(0, -1).join(", ")} and ${lead[lead.length - 1]!}`;
  return `You told us ${list}. We scored all ${products.length} concentrators on weight, battery life, flow settings, noise and price to match that picture.`;
}

/** Notices attached to the selected options (unsure flow, insurance, rent). */
export function answerNotices(answers: QuizAnswers): string[] {
  return quizQuestions.flatMap((question) => {
    const value = answers.picks[question.id];
    if (!value) return [];
    const option = question.options.find((candidate) => candidate.value === value);
    return option?.notice ? [option.notice] : [];
  });
}

// ---------------------------------------------------------------------------
// Contact validation
// ---------------------------------------------------------------------------

export type ContactField = "name" | "phone" | "email";
export type ContactErrors = Partial<Record<ContactField, string>>;

/** Name, phone and email are required; comments stay optional. */
export function validateContact(contact: QuizContact): ContactErrors {
  const errors: ContactErrors = {};
  if (contact.name.trim().length < 2) errors.name = "Enter your name.";
  const digits = contact.phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) errors.phone = "Enter a valid phone number.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  return errors;
}
