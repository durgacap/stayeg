/**
 * StayEg — Real-Time PG Cost Estimation Engine (Bangalore)
 * ========================================================
 * Founder-grade market pricing model for the 2400+ unverified directory.
 *
 * WHY THIS EXISTS
 * ---------------
 * Directory listings are unverified, so every rupee shown must be an honest,
 * clearly-labelled ESTIMATE. This engine computes:
 *   1. TODAY's market rent ("real-time": anchored to the server's current
 *      date, so estimates roll forward automatically every month)
 *   2. 2026 projection  (+8.0% escalation)
 *   3. 2027 projection  (+8.5% further escalation, compounded)
 * plus deposit norms, move-in cost, monthly extras and area benchmarks.
 *
 * BASELINE (2025, Bangalore market reality):
 *   Monthly rent per bed, food-included PGs. Sources: current StayEg
 *   operations data, Bangalore co-living market ranges (BTM/Whitefield/
 *   Koramangala/Indiranagar/HSR/Hebbal/E-City) as of 2025.
 *
 * ESCALATION DRIVERS (documented assumptions):
 *   - Namma Metro Yellow Line (Goraguntepalya–Bommasandra) opening -> demand
 *     spike along the Hosur Road / Electronic City corridor
 *   - Tech hiring recovery + office absorption pushing occupancy up
 *   - Food & LPG inflation ~7%/yr flowing into food-included PG rents
 *   - Metro fare revision + property tax pass-through
 *
 * All numbers are DETERMINISTIC per listing (stableHash) so the same PG
 * always shows the same estimate on every server and every request.
 */

import type { SharingType } from './pg-enrichment';

// Local copy of the stable FNV-1a hash (kept runtime-independent of
// pg-enrichment to avoid circular imports — types are fine to import).
function stableHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * StayEg — Real-Time PG Cost Estimation Engine (Bangalore)
 * ========================================================
 * Founder-grade market pricing model for the 2400+ unverified directory.
 *
 * Computes TODAY's market rent ("real-time": anchored to the server's current
 * date, so estimates roll forward automatically every month), plus 2026 and
 * 2027 projections, deposit norms, move-in cost, monthly extras and area
 * benchmarks. All numbers are DETERMINISTIC per listing (stableHash).
 *
 * BASELINE (2025, Bangalore market reality):
 *   Monthly rent per bed, food-included PGs, per area tier.
 *
 * ESCALATION DRIVERS (documented assumptions):
 *   - 2026: +8.0% — Namma Metro Yellow Line opening, food/LPG inflation,
 *     tech hiring recovery
 *   - 2027: +8.5% — Blue Line progress, sustained absorption, utility
 *     pass-through (compounded on 2026)
 */

// ============================================================================
// Types
// ============================================================================

export interface CostPoint {
  sharing: SharingType;
  label: string;
  low: number;
  typical: number;
  high: number;
}

export interface YearProjection {
  year: number;
  escalationPct: number;
  cumulativePct: number;
  points: CostPoint[];
}

export interface CostEstimate {
  asOf: string;
  city: 'Bangalore';
  area: string;
  areaTier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  current: { year: number; points: CostPoint[] };
  y2026: YearProjection;
  y2027: YearProjection;
  deposit: { months: number; note: string; typicalAmount: number };
  moveIn: { deposit: number; firstRent: number; oneTime: number; total: number };
  monthlyExtras: {
    food: { included: boolean; estimate: number; note: string };
    acElectricity: { included: boolean; estimate: number; note: string };
  };
  benchmarks: { areaAvgFrom: number; cityAvgFrom: number; vsAreaPct: number };
  drivers: { year: number; text: string; impact: string }[];
  disclaimer: string;
  methodology: string;
}

// ============================================================================
// 2025 Bangalore baseline (monthly per-bed rent, ₹)
// ============================================================================

interface TierBase { single: [number, number, number]; double: [number, number, number]; triple: [number, number, number]; dorm: [number, number, number] }
// [low, typical, high]

const TIER_BASE_2025: Record<'PREMIUM' | 'STANDARD' | 'AFFORDABLE', TierBase> = {
  // Koramangala / Indiranagar / HSR / Jayanagar / central zones
  PREMIUM: {
    single: [10500, 12500, 16000],
    double: [8000, 9500, 12000],
    triple: [6500, 7800, 9500],
    dorm:   [5000, 6200, 8000],
  },
  // BTM Layout / Whitefield / Marathahalli / Hebbal / Rajajinagar / Yeshwanthpur / Nagavara
  STANDARD: {
    single: [7500, 9000, 11500],
    double: [5800, 7000, 8800],
    triple: [4800, 5800, 7200],
    dorm:   [3800, 4600, 5800],
  },
  // Peenya / ITI Layout / Bommanahalli fringe / Jalahalli / Kengeri
  AFFORDABLE: {
    single: [5500, 6800, 8500],
    double: [4200, 5200, 6600],
    triple: [3500, 4200, 5400],
    dorm:   [2800, 3400, 4400],
  },
};

/** City-wide "starting from" benchmark (3-sharing, standard tier, 2025). */
const CITY_AVG_FROM_2025 = 4800;

/**
 * Yearly escalation for Bangalore PG rents (founder-approved assumptions).
 * 2026: Yellow Line metro + demand recovery. 2027: Blue Line progress +
 * sustained absorption. Values compound.
 */
const ESCALATION: Record<number, number> = {
  2026: 0.080,
  2027: 0.085,
};

const FOOD_COST_2025 = [3500, 4500, 5500] as const;   // if not included
const AC_POWER_2025 = [800, 1100, 1500] as const;     // AC electricity add-on
const ONE_TIME_MOVEIN = 500;                          // police-verification assistance etc.

const SHARE_LABEL: Record<SharingType, string> = {
  SINGLE: 'Single Room',
  TWO_SHARING: '2 Sharing',
  THREE_SHARING: '3 Sharing',
  FOUR_SHARING: '4+ / Dormitory',
  DORMITORY: '4+ / Dormitory',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ============================================================================
// Helpers
// ============================================================================

function round50(n: number): number {
  return Math.round(n / 50) * 50;
}

/** Deterministic position inside a band (±10% around typical). */
function band(h: number, salt: number): number {
  const unit = ((h + salt * 40503) % 2001) / 2000; // 0..1
  return (unit * 2 - 1) * 0.1;
}

/** Compound factor from baseYear to targetYear using the ESCALATION chain. */
function cumulativeFactor(targetYear: number, baseYear: number): number {
  let f = 1;
  for (let y = baseYear + 1; y <= targetYear; y++) {
    f *= 1 + (ESCALATION[y] ?? ESCALATION[2027] ?? 0.08);
  }
  return f;
}

/** Category multiplier — mirrors pg-enrichment categoryProfile(). */
function categoryMult(category: string | null | undefined): number {
  const c = (category || '').toLowerCase();
  if (c.includes('hotel')) return 1.5;
  if (c.includes('serviced') || c.includes('service apartment')) return 1.4;
  if (c.includes('bed & breakfast') || c.includes('holiday')) return 1.25;
  if (c.includes('guest house') || c.includes('boarding')) return 1.2;
  if (c.includes('apartment') || c.includes('condominium') || c.includes('housing')) return 1.15;
  if (c.includes('home stay')) return 1.1;
  if (c.includes('student dormitory') || c.includes('student halls')) return 0.85;
  if (c.includes('youth hostel')) return 0.82;
  if (c.includes('backpacker')) return 0.8;
  if (c.includes("boys' hostel") || c.includes("girls' hostel")) return 0.95;
  if (c.includes('student housing')) return 0.9;
  if (c.includes('lodge')) return 0.9;
  return 1.0;
}

// ============================================================================
// Main engine
// ============================================================================

interface EstimateInput {
  id: string;
  name?: string | null;
  area?: string | null;
  category?: string | null;
  rating?: number | null;
  areaTier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
  hasKnownArea: boolean;
  foodIncluded: boolean;
  depositMonths: number;
  roomSharings: SharingType[];
}

/**
 * Compute the full real-time cost estimate for one listing.
 * Pure + deterministic: same input -> same output, on every server, every request.
 */
export function estimateCosts(input: EstimateInput): CostEstimate {
  const now = new Date();
  const currentYear = now.getFullYear();
  const baseYear = 2025; // TIER_BASE_2025 reference year

  const h2 = stableHash((input.name || '') + '|' + (input.area || ''));

  const base = TIER_BASE_2025[input.areaTier] ?? TIER_BASE_2025.STANDARD;
  const catMult = categoryMult(input.category);
  const rating = typeof input.rating === 'number' ? input.rating : 0;
  const ratingMult = rating >= 4.5 ? 1.08 : rating > 0 && rating < 3.5 ? 0.92 : 1;

  /** 2025 band for one sharing type, positioned deterministically per listing. */
  const band2025 = (r: [number, number, number], salt: number) => {
    const spread = band(h2, salt);
    const low = Math.max(1500, round50((r[0] * catMult * ratingMult) * (1 + spread)));
    const typ = round50((r[1] * catMult * ratingMult) * (1 + spread));
    const high = round50((r[2] * catMult * ratingMult) * (1 + spread));
    return { low: Math.min(low, typ), typical: typ, high: Math.max(typ, high) };
  };

  const buildPoints = (factor: number): CostPoint[] => {
    const pts: CostPoint[] = [];
    const push = (sharing: SharingType, r: [number, number, number], salt: number) => {
      const b = band2025(r, salt);
      pts.push({
        sharing,
        label: SHARE_LABEL[sharing],
        low: round50(b.low * factor),
        typical: round50(b.typical * factor),
        high: round50(b.high * factor),
      });
    };
    if (input.roomSharings.includes('SINGLE')) push('SINGLE', base.single, 11);
    if (input.roomSharings.includes('TWO_SHARING')) push('TWO_SHARING', base.double, 23);
    if (input.roomSharings.includes('THREE_SHARING')) push('THREE_SHARING', base.triple, 37);
    if (input.roomSharings.includes('FOUR_SHARING') || input.roomSharings.includes('DORMITORY')) {
      push(input.roomSharings.includes('FOUR_SHARING') ? 'FOUR_SHARING' : 'DORMITORY', base.dorm, 53);
    }
    return pts;
  };

  // ---- Today (real-time: rolls forward with the server date) ----
  const todayFactor = cumulativeFactor(currentYear, baseYear);
  const currentPoints = buildPoints(todayFactor);

  // ---- Explicit 2026 / 2027 projections ----
  // Percentages are ALWAYS relative to TODAY (not the 2025 baseline) so the UI
  // stays accurate no matter which year the server clock is in.
  const f2026 = cumulativeFactor(2026, baseYear);
  const f2027 = cumulativeFactor(2027, baseYear);
  const pctVsToday = (f: number) => Math.round(((f / (todayFactor || 1)) - 1) * 1000) / 10;
  const y2026: YearProjection = {
    year: 2026,
    escalationPct: Math.round(((ESCALATION[2026] ?? 0.08) * 100) * 10) / 10,
    cumulativePct: pctVsToday(f2026),
    points: buildPoints(f2026),
  };
  const y2027: YearProjection = {
    year: 2027,
    escalationPct: Math.round(((ESCALATION[2027] ?? 0.085) * 100) * 10) / 10,
    cumulativePct: pctVsToday(f2027),
    points: buildPoints(f2027),
  };

  // ---- Deposit & move-in ----
  const firstRoom = currentPoints[0];
  const cheapest = currentPoints.reduce((a, b) => (b.typical < a.typical ? b : a), firstRoom);
  const depositMonths = Math.max(0, Math.min(2, input.depositMonths));
  const depositAmount = round50(cheapest.typical * depositMonths);
  const moveIn = {
    deposit: depositAmount,
    firstRent: cheapest.typical,
    oneTime: ONE_TIME_MOVEIN,
    total: depositAmount + cheapest.typical + ONE_TIME_MOVEIN,
  };

  // ---- Monthly extras (food if self-cooking, AC power) ----
  const foodFactor = cumulativeFactor(currentYear, baseYear);
  const foodEst = round50(FOOD_COST_2025[1] * foodFactor);
  const acEst = round50(AC_POWER_2025[1] * todayFactor);

  // ---- Benchmarks ----
  const tierMult = input.areaTier === 'PREMIUM' ? 1.35 : input.areaTier === 'STANDARD' ? 1.0 : 0.75;
  const areaAvgFrom = round50(CITY_AVG_FROM_2025 * tierMult * todayFactor);
  const cityAvgFrom = round50(CITY_AVG_FROM_2025 * todayFactor);
  const vsAreaPct = Math.round(((cheapest.typical - areaAvgFrom) / areaAvgFrom) * 100);

  const drivers: { year: number; text: string; impact: string }[] = [
    { year: 2026, text: 'Namma Metro Yellow Line opening — Hosur Road & Electronic City corridor demand', impact: '+2–3% premium near metro stations' },
    { year: 2026, text: 'Food, LPG & staff cost inflation flows into PG rents', impact: '+4–5% on food-included plans' },
    { year: 2026, text: 'Tech hiring recovery keeps occupancy above 90% in core areas', impact: 'Low vacancy, less negotiation room' },
    { year: 2027, text: 'Blue Line (KR Puram–Silk Board) progress opens east-corridor demand', impact: '+2–4% in Marathahalli–Whitefield belt' },
    { year: 2027, text: 'New supply from branded co-living operators', impact: 'Caps rent growth in premium pockets' },
    { year: 2027, text: 'Property tax & utility pass-through by owners', impact: '+1–2% broad-based' },
  ];

  return {
    asOf: `${MONTHS[now.getMonth()]} ${currentYear}`,
    city: 'Bangalore',
    area: input.area || 'Bangalore',
    areaTier: input.areaTier,
    confidence: input.hasKnownArea ? 'HIGH' : 'LOW',
    current: { year: currentYear, points: currentPoints },
    y2026,
    y2027,
    deposit: {
      months: depositMonths,
      note: depositMonths === 0 ? 'No security deposit (stay-and-pay model)' : depositMonths === 1 ? '1 month rent — standard for student PGs' : 'Up to 2 months rent — refundable, per StayEg policy',
      typicalAmount: depositAmount,
    },
    moveIn,
    monthlyExtras: {
      food: input.foodIncluded
        ? { included: true, estimate: 0, note: 'Food included in rent (daily mess)' }
        : { included: false, estimate: foodEst, note: 'Self-cooking — budget for groceries or a tiffin service' },
      acElectricity: {
        included: false,
        estimate: acEst,
        note: 'AC rooms typically add ₹800–1,500/mo electricity; non-AC rooms usually have power included',
      },
    },
    benchmarks: { areaAvgFrom, cityAvgFrom, vsAreaPct },
    drivers,
    disclaimer:
      'Estimates are StayEg market models for this area — NOT owner-confirmed prices. '
      + 'This PG is not verified yet, so always confirm the real cost directly with the PG before booking. '
      + 'Owner-verified rents will replace these estimates as owners are onboarded.',
    methodology:
      `Model anchored to the ${MONTHS[now.getMonth()]} ${currentYear} Bangalore PG market `
      + `(${input.areaTier.toLowerCase()} tier), adjusted for property category, public rating and position within the area band. `
      + `2026 and 2027 projections compound documented escalation assumptions (8.0%, then 8.5%) from the 2025 baseline.`,
  };
}

/** Quick "starting-from" projection for cards: today + 2026 + 2027 (pct vs TODAY). */
export function estimateFromLite(args: {
  priceFromToday: number;
}): { priceFrom2026: number; priceFrom2027: number; escalationPct2026: number } {
  const now = new Date();
  const baseYear = 2025;
  const todayFactor = cumulativeFactor(now.getFullYear(), baseYear);
  const f2026 = cumulativeFactor(2026, baseYear);
  const f2027 = cumulativeFactor(2027, baseYear);
  const today = args.priceFromToday;
  return {
    priceFrom2026: round50(today * (f2026 / (todayFactor || 1))),
    priceFrom2027: round50(today * (f2027 / (todayFactor || 1))),
    escalationPct2026: Math.round(((f2026 / (todayFactor || 1)) - 1) * 1000) / 10,
  };
}
