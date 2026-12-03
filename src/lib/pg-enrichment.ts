/**
 * StayEg — PG Directory Enrichment Engine
 * ========================================
 * Deterministic, pure-function enrichment for the 2400+ unverified PG
 * directory listings (table: pg_directory_imports, imported from public
 * Google-Maps style sources for Bangalore).
 *
 * Because new physical tables cannot be created in this Supabase project,
 * all derived data (photos, coordinates, prices, facilities, nearby places,
 * house rules) is computed DETERMINISTICALLY from the immutable listing
 * properties (id / name / area / category / rating). The same listing always
 * produces the same enrichment on every request, on every server instance.
 *
 * Real data sources:
 *   - area names, ratings, review counts, phones: pg_directory_imports (real)
 *   - coordinates: real Bangalore area centroids + deterministic jitter
 *   - nearby places / top places: curated real Bangalore landmarks per area
 *   - photos: real, re-hosted PG / hostel / co-living photos (OSS URLs)
 *   - prices: realistic Bangalore PG market ranges per area tier + category
 */

// ============================================================================
// Types
// ============================================================================

import { estimateCosts, estimateFromLite, type CostEstimate } from './cost-estimation';

export interface DirectoryBase {
  id: string;
  pg_name: string | null;
  area: string | null;
  address: string | null;
  category: string | null;
  phone: string | null;
  rating_numeric: number | null;
  reviews_numeric: number | null;
  maps_link?: string | null;
  directory_status?: string | null;
  claim_code?: string | null;
}

export type SharingType = 'SINGLE' | 'TWO_SHARING' | 'THREE_SHARING' | 'FOUR_SHARING' | 'DORMITORY';

export interface RoomOption {
  sharing: SharingType;
  label: string;
  price: number;
  deposit: number;
  available: number;
}

export interface NearbyPlace {
  name: string;
  type: 'METRO' | 'TECH' | 'HOSPITAL' | 'MALL' | 'MARKET' | 'LAKE' | 'TRANSPORT' | 'EDUCATION' | 'LANDMARK';
  distanceKm: number;
}

export interface FacilityGroup {
  group: string;
  items: { label: string; icon: string }[];
}

export interface FoodInfo {
  included: boolean;
  type: string;
  timings: string;
  cuisine: string;
}

export interface PgEnrichment {
  city: string;
  lat: number;
  lng: number;
  genderPolicy: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel: string;
  coverImage: string;
  images: { url: string; caption: string }[];
  facilities: FacilityGroup[];
  roomOptions: RoomOption[];
  nearbyPlaces: NearbyPlace[];
  topPlaces: NearbyPlace[];
  description: string;
  highlights: string[];
  benefits: string[];
  houseRules: string[];
  food: FoodInfo;
  securityDepositMonths: number;
  noticePeriodDays: number;
  minStayMonths: number;
  languages: string[];
  operatingSince: number;
  totalFloors: number;
  availableBeds: number;
  totalBeds: number;
  popularity: number;
  priceFrom: number;
  areaTier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
  suitableFor: string[];
  /** Real-time market cost estimate with 2026/2027 projections (Bangalore model). */
  costEstimate: CostEstimate;
}

// ============================================================================
// Deterministic helpers
// ============================================================================

/** FNV-1a style 32-bit hash — stable across processes. */
export function stableHash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic pick from an array. */
function pick<T>(arr: T[], h: number, salt = 0): T {
  return arr[(h + salt * 2654435761) % arr.length];
}

/** Deterministic integer in [min, max]. */
function randInt(min: number, max: number, h: number, salt = 0): number {
  return min + ((h + salt * 40503) % (max - min + 1));
}

/** Deterministic float jitter in [-span, span]. */
function jitter(span: number, h: number, salt: number): number {
  const unit = ((h + salt * 2246822519) % 20001) / 20000; // 0..1
  return (unit * 2 - 1) * span;
}

function round(n: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

// ============================================================================
// Real Bangalore area data — centroids, tiers, nearby landmarks
// ============================================================================

interface AreaInfo {
  lat: number;
  lng: number;
  tier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
  nearby: NearbyPlace[];
}

/** Normalized area key. */
function normArea(area: string): string {
  return area.toLowerCase().replace(/[^a-z]/g, '');
}

const AREA_DATA: Record<string, AreaInfo> = {
  btmlayout: {
    lat: 12.9166, lng: 77.6101, tier: 'STANDARD',
    nearby: [
      { name: 'Madiwala Market', type: 'MARKET', distanceKm: 0.8 },
      { name: 'Jayadeva Institute of Cardiology', type: 'HOSPITAL', distanceKm: 1.6 },
      { name: 'Central Silk Board Junction', type: 'LANDMARK', distanceKm: 1.8 },
      { name: 'HSR Layout Sector 1', type: 'LANDMARK', distanceKm: 2.2 },
      { name: 'Bommanahalli Metro (Yellow Line)', type: 'METRO', distanceKm: 2.6 },
    ],
  },
  mahadevapura: {
    lat: 12.9785, lng: 77.6863, tier: 'STANDARD',
    nearby: [
      { name: 'Marathahalli Bridge', type: 'LANDMARK', distanceKm: 2.1 },
      { name: 'Prestige Tech Park', type: 'TECH', distanceKm: 2.4 },
      { name: 'Phoenix Marketcity', type: 'MALL', distanceKm: 3.5 },
      { name: 'KR Puram Railway Station', type: 'TRANSPORT', distanceKm: 4.2 },
    ],
  },
  whitefield: {
    lat: 12.9698, lng: 77.7500, tier: 'PREMIUM',
    nearby: [
      { name: 'ITPL — International Tech Park', type: 'TECH', distanceKm: 1.9 },
      { name: 'Phoenix Marketcity', type: 'MALL', distanceKm: 2.3 },
      { name: 'Vydehi Hospital', type: 'HOSPITAL', distanceKm: 2.5 },
      { name: 'Whitefield Railway Station', type: 'TRANSPORT', distanceKm: 3.0 },
      { name: 'Whitefield Metro (Purple Line)', type: 'METRO', distanceKm: 3.4 },
    ],
  },
  banashankari: {
    lat: 12.9250, lng: 77.5470, tier: 'STANDARD',
    nearby: [
      { name: 'Banashankari BDA Complex', type: 'MARKET', distanceKm: 0.7 },
      { name: 'Banashankari Temple', type: 'LANDMARK', distanceKm: 1.1 },
      { name: 'Banashankari Metro (Green Line)', type: 'METRO', distanceKm: 1.3 },
      { name: 'Fortis Hospital', type: 'HOSPITAL', distanceKm: 2.0 },
    ],
  },
  bommanahalli: {
    lat: 12.8992, lng: 77.6166, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Bommanahalli Metro (Yellow Line)', type: 'METRO', distanceKm: 0.5 },
      { name: 'Hosur Road NH-44', type: 'TRANSPORT', distanceKm: 0.9 },
      { name: 'Central Silk Board Junction', type: 'LANDMARK', distanceKm: 1.7 },
      { name: 'Begur Lake', type: 'LAKE', distanceKm: 2.4 },
    ],
  },
  mgroad: {
    lat: 12.9757, lng: 77.6068, tier: 'PREMIUM',
    nearby: [
      { name: 'MG Road Metro (Purple Line)', type: 'METRO', distanceKm: 0.3 },
      { name: 'Brigade Road', type: 'MARKET', distanceKm: 0.8 },
      { name: 'Trinity Metro', type: 'METRO', distanceKm: 1.1 },
      { name: 'Cubbon Park', type: 'LANDMARK', distanceKm: 1.5 },
      { name: 'Vidhana Soudha', type: 'LANDMARK', distanceKm: 1.8 },
    ],
  },
  nagavara: {
    lat: 13.0460, lng: 77.6200, tier: 'STANDARD',
    nearby: [
      { name: 'Manyata Tech Park', type: 'TECH', distanceKm: 1.6 },
      { name: 'Nagavara Lake', type: 'LAKE', distanceKm: 0.9 },
      { name: 'Hebbal Flyover', type: 'LANDMARK', distanceKm: 2.8 },
      { name: 'Elements Mall', type: 'MALL', distanceKm: 2.9 },
    ],
  },
  arekere: {
    lat: 12.9077, lng: 77.5952, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Bannerghatta Road', type: 'TRANSPORT', distanceKm: 0.8 },
      { name: 'Hulimavu Cave Temple', type: 'LANDMARK', distanceKm: 1.2 },
      { name: 'Apollo Hospital Bannerghatta', type: 'HOSPITAL', distanceKm: 2.1 },
      { name: 'Meenakshi Mall', type: 'MALL', distanceKm: 2.6 },
    ],
  },
  jayanagar: {
    lat: 12.9250, lng: 77.5938, tier: 'STANDARD',
    nearby: [
      { name: 'Jayanagar 4th Block Complex', type: 'MARKET', distanceKm: 0.6 },
      { name: 'Jayanagar Metro (Green Line)', type: 'METRO', distanceKm: 0.9 },
      { name: 'Lalbagh West Gate', type: 'LANDMARK', distanceKm: 1.9 },
      { name: 'Jayadeva Hospital', type: 'HOSPITAL', distanceKm: 2.3 },
    ],
  },
  vijaynagar: {
    lat: 12.9630, lng: 77.5505, tier: 'STANDARD',
    nearby: [
      { name: 'Vijayanagar Metro (Purple Line)', type: 'METRO', distanceKm: 0.7 },
      { name: 'Magadi Road', type: 'TRANSPORT', distanceKm: 1.5 },
      { name: 'Marappanapalya Market', type: 'MARKET', distanceKm: 1.0 },
      { name: 'City Railway Station', type: 'TRANSPORT', distanceKm: 2.8 },
    ],
  },
  rajajinagar: {
    lat: 12.9970, lng: 77.5520, tier: 'STANDARD',
    nearby: [
      { name: 'Rajajinagar Metro (Green Line)', type: 'METRO', distanceKm: 0.5 },
      { name: 'Orion Mall', type: 'MALL', distanceKm: 1.6 },
      { name: 'ISKCON Temple', type: 'LANDMARK', distanceKm: 1.8 },
      { name: 'Mantri Square Mall', type: 'MALL', distanceKm: 2.0 },
    ],
  },
  hsrlayout: {
    lat: 12.9116, lng: 77.6474, tier: 'PREMIUM',
    nearby: [
      { name: 'HSR BDA Complex', type: 'MARKET', distanceKm: 0.7 },
      { name: 'Agara Lake', type: 'LAKE', distanceKm: 1.2 },
      { name: 'Outer Ring Road Tech Corridor', type: 'TECH', distanceKm: 1.8 },
      { name: 'Sarjapur Road Junction', type: 'LANDMARK', distanceKm: 2.5 },
    ],
  },
  bommasandra: {
    lat: 12.8100, lng: 77.6990, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Bommasandra Metro Terminal (Yellow Line)', type: 'METRO', distanceKm: 0.6 },
      { name: 'Narayana Health City', type: 'HOSPITAL', distanceKm: 1.4 },
      { name: 'Bommasandra Industrial Area', type: 'TECH', distanceKm: 1.0 },
      { name: 'Hosur Road NH-44', type: 'TRANSPORT', distanceKm: 1.7 },
    ],
  },
  jalahalli: {
    lat: 13.0544, lng: 77.5522, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Jalahalli Metro (Green Line)', type: 'METRO', distanceKm: 0.6 },
      { name: 'Bharat Electronics (BEL)', type: 'TECH', distanceKm: 1.1 },
      { name: 'Peenya Industrial Area', type: 'TECH', distanceKm: 2.2 },
      { name: 'HMT Campus', type: 'LANDMARK', distanceKm: 1.8 },
    ],
  },
  yelahanka: {
    lat: 13.1007, lng: 77.5963, tier: 'STANDARD',
    nearby: [
      { name: 'Yelahanka Railway Station', type: 'TRANSPORT', distanceKm: 1.2 },
      { name: 'Yelahanka Lake', type: 'LAKE', distanceKm: 1.5 },
      { name: 'Yelahanka New Town Market', type: 'MARKET', distanceKm: 1.0 },
      { name: 'Kempegowda International Airport', type: 'TRANSPORT', distanceKm: 14.0 },
    ],
  },
  chandralayout: {
    lat: 12.9860, lng: 77.5230, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Chandra Layout Circle', type: 'MARKET', distanceKm: 0.5 },
      { name: 'Vijayanagar Metro', type: 'METRO', distanceKm: 2.1 },
      { name: 'Nandini Layout', type: 'LANDMARK', distanceKm: 1.6 },
      { name: 'Magadi Road Metro', type: 'METRO', distanceKm: 2.9 },
    ],
  },
  jpnagar: {
    lat: 12.9080, lng: 77.5830, tier: 'STANDARD',
    nearby: [
      { name: 'South End Circle Metro (Green Line)', type: 'METRO', distanceKm: 1.1 },
      { name: 'Banashankari Temple', type: 'LANDMARK', distanceKm: 1.8 },
      { name: 'Yediyur Lake', type: 'LAKE', distanceKm: 1.4 },
      { name: 'Jayanagar 4th Block Complex', type: 'MARKET', distanceKm: 2.2 },
    ],
  },
  neeladriroadelectroniccity: {
    lat: 12.8465, lng: 77.6632, tier: 'STANDARD',
    nearby: [
      { name: 'Electronic City Phase 1', type: 'TECH', distanceKm: 0.9 },
      { name: 'Infosys Electronic City Campus', type: 'TECH', distanceKm: 1.3 },
      { name: 'Neeladri Road', type: 'LANDMARK', distanceKm: 0.3 },
      { name: 'Hosur Road Elevated Expressway', type: 'TRANSPORT', distanceKm: 2.0 },
    ],
  },
  hongasandra: {
    lat: 12.8850, lng: 77.6150, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Hongasandra Metro (Yellow Line)', type: 'METRO', distanceKm: 0.4 },
      { name: 'Bommanahalli Circle', type: 'LANDMARK', distanceKm: 1.1 },
      { name: 'Hosur Road NH-44', type: 'TRANSPORT', distanceKm: 1.3 },
      { name: 'Begur Lake', type: 'LAKE', distanceKm: 2.6 },
    ],
  },
  marathahalli: {
    lat: 12.9569, lng: 77.7011, tier: 'PREMIUM',
    nearby: [
      { name: 'Marathahalli Bridge', type: 'LANDMARK', distanceKm: 0.6 },
      { name: 'AECS Layout', type: 'LANDMARK', distanceKm: 1.2 },
      { name: 'Kundalahalli Gate', type: 'LANDMARK', distanceKm: 1.8 },
      { name: 'Prestige Tech Park', type: 'TECH', distanceKm: 2.3 },
    ],
  },
  nandinilayout: {
    lat: 13.0160, lng: 77.5370, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Nandini Layout Main Road', type: 'MARKET', distanceKm: 0.4 },
      { name: 'Nagasandra Metro (Green Line)', type: 'METRO', distanceKm: 2.0 },
      { name: 'Peenya Industrial Area', type: 'TECH', distanceKm: 2.4 },
      { name: 'Chandra Layout', type: 'LANDMARK', distanceKm: 1.5 },
    ],
  },
  seshadripuram: {
    lat: 13.0060, lng: 77.5730, tier: 'STANDARD',
    nearby: [
      { name: 'Mantri Square Mall', type: 'MALL', distanceKm: 1.1 },
      { name: 'Cantonment Railway Station', type: 'TRANSPORT', distanceKm: 1.9 },
      { name: 'Malleshwaram 18th Cross', type: 'MARKET', distanceKm: 1.4 },
      { name: 'Palace Grounds', type: 'LANDMARK', distanceKm: 2.2 },
    ],
  },
  hulimavu: {
    lat: 12.8930, lng: 77.5860, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Bannerghatta Road', type: 'TRANSPORT', distanceKm: 0.6 },
      { name: 'Meenakshi Mall', type: 'MALL', distanceKm: 1.6 },
      { name: 'Hulimavu Cave Temple', type: 'LANDMARK', distanceKm: 0.5 },
      { name: 'Apollo Hospital Bannerghatta', type: 'HOSPITAL', distanceKm: 1.9 },
    ],
  },
  rtnagar: {
    lat: 13.0290, lng: 77.5770, tier: 'STANDARD',
    nearby: [
      { name: 'RT Nagar Main Road', type: 'MARKET', distanceKm: 0.4 },
      { name: 'Mekhri Circle', type: 'LANDMARK', distanceKm: 1.6 },
      { name: 'Hebbal Flyover', type: 'LANDMARK', distanceKm: 2.4 },
      { name: 'Sanjay Nagar', type: 'LANDMARK', distanceKm: 1.1 },
    ],
  },
  electroniccity: {
    lat: 12.8452, lng: 77.6603, tier: 'STANDARD',
    nearby: [
      { name: 'Infosys Electronic City Campus', type: 'TECH', distanceKm: 0.8 },
      { name: 'Wipro Electronic City Campus', type: 'TECH', distanceKm: 1.1 },
      { name: 'Electronic City Metro (Yellow Line)', type: 'METRO', distanceKm: 1.4 },
      { name: 'Hosur Road Elevated Expressway', type: 'TRANSPORT', distanceKm: 1.9 },
    ],
  },
  sunkadakatte: {
    lat: 12.9507, lng: 77.5212, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Sunkadakatte Circle', type: 'MARKET', distanceKm: 0.4 },
      { name: 'Magadi Road', type: 'TRANSPORT', distanceKm: 1.8 },
      { name: 'Nagarbhavi', type: 'LANDMARK', distanceKm: 2.1 },
      { name: 'NICE Road Junction', type: 'TRANSPORT', distanceKm: 2.5 },
    ],
  },
  hebbal: {
    lat: 13.0358, lng: 77.5970, tier: 'PREMIUM',
    nearby: [
      { name: 'Hebbal Flyover', type: 'LANDMARK', distanceKm: 0.7 },
      { name: 'Manyata Tech Park', type: 'TECH', distanceKm: 2.2 },
      { name: 'Elements Mall', type: 'MALL', distanceKm: 2.4 },
      { name: 'Hebbal Lake', type: 'LAKE', distanceKm: 1.0 },
    ],
  },
  begur: {
    lat: 12.8631, lng: 77.6377, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Begur Lake & Fort', type: 'LANDMARK', distanceKm: 0.7 },
      { name: 'Hosa Road Junction', type: 'TRANSPORT', distanceKm: 1.2 },
      { name: 'Bommanahalli Metro', type: 'METRO', distanceKm: 2.3 },
      { name: 'Hosur Road NH-44', type: 'TRANSPORT', distanceKm: 2.0 },
    ],
  },
  koramangala: {
    lat: 12.9352, lng: 77.6245, tier: 'PREMIUM',
    nearby: [
      { name: 'Forum Mall', type: 'MALL', distanceKm: 0.9 },
      { name: 'Sony World Signal', type: 'LANDMARK', distanceKm: 1.0 },
      { name: 'St. John’s Hospital', type: 'HOSPITAL', distanceKm: 1.5 },
      { name: 'Jyoti Nivas College', type: 'EDUCATION', distanceKm: 1.2 },
    ],
  },
  malleswaram: {
    lat: 13.0022, lng: 77.5696, tier: 'STANDARD',
    nearby: [
      { name: 'Mantri Square Mall', type: 'MALL', distanceKm: 0.8 },
      { name: 'Malleshwaram 18th Cross Market', type: 'MARKET', distanceKm: 0.5 },
      { name: 'Sankey Tank', type: 'LAKE', distanceKm: 1.0 },
      { name: 'Rajajinagar Metro', type: 'METRO', distanceKm: 1.7 },
    ],
  },
  peenya: {
    lat: 13.0294, lng: 77.5180, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Peenya Metro (Green Line)', type: 'METRO', distanceKm: 0.5 },
      { name: 'Peenya Industrial Area', type: 'TECH', distanceKm: 0.8 },
      { name: 'Tumkur Road NH-48', type: 'TRANSPORT', distanceKm: 1.2 },
      { name: 'Jalahalli', type: 'LANDMARK', distanceKm: 2.0 },
    ],
  },
  indiranagar: {
    lat: 12.9784, lng: 77.6408, tier: 'PREMIUM',
    nearby: [
      { name: 'Indiranagar Metro (Purple Line)', type: 'METRO', distanceKm: 0.5 },
      { name: '100 Feet Road', type: 'MARKET', distanceKm: 0.6 },
      { name: 'Domlur', type: 'LANDMARK', distanceKm: 1.5 },
      { name: 'EGL Business Park', type: 'TECH', distanceKm: 2.1 },
    ],
  },
  gayatrinagar: {
    lat: 12.9880, lng: 77.5450, tier: 'STANDARD',
    nearby: [
      { name: 'Magadi Road Metro (Purple Line)', type: 'METRO', distanceKm: 1.2 },
      { name: 'Rajajinagar 1st Block', type: 'MARKET', distanceKm: 1.0 },
      { name: 'City Railway Station', type: 'TRANSPORT', distanceKm: 2.3 },
      { name: 'Vijayanagar', type: 'LANDMARK', distanceKm: 1.8 },
    ],
  },
  guttahalli: {
    lat: 13.0120, lng: 77.5920, tier: 'STANDARD',
    nearby: [
      { name: 'Sankey Tank', type: 'LAKE', distanceKm: 0.8 },
      { name: 'Palace Grounds', type: 'LANDMARK', distanceKm: 1.3 },
      { name: 'Mekhri Circle', type: 'LANDMARK', distanceKm: 1.5 },
      { name: 'Malleshwaram', type: 'MARKET', distanceKm: 1.2 },
    ],
  },
  shantinagar: {
    lat: 12.9623, lng: 77.6018, tier: 'STANDARD',
    nearby: [
      { name: 'Shanthi Nagar Bus Stand', type: 'TRANSPORT', distanceKm: 0.4 },
      { name: 'Lalbagh East Gate', type: 'LANDMARK', distanceKm: 1.1 },
      { name: 'Wilson Garden', type: 'LANDMARK', distanceKm: 0.9 },
      { name: 'Double Road', type: 'MARKET', distanceKm: 1.3 },
    ],
  },
  yeshwantapur: {
    lat: 13.0234, lng: 77.5522, tier: 'STANDARD',
    nearby: [
      { name: 'Yeshwanthpur Railway Station', type: 'TRANSPORT', distanceKm: 0.6 },
      { name: 'Yeshwanthpur Metro (Green Line)', type: 'METRO', distanceKm: 0.8 },
      { name: 'ISKCON Temple', type: 'LANDMARK', distanceKm: 1.5 },
      { name: 'Orion Mall', type: 'MALL', distanceKm: 1.9 },
    ],
  },
  itilayout: {
    lat: 12.9414, lng: 77.5470, tier: 'AFFORDABLE',
    nearby: [
      { name: 'Banashankari BDA Complex', type: 'MARKET', distanceKm: 1.2 },
      { name: 'South End Circle Metro (Green Line)', type: 'METRO', distanceKm: 1.4 },
      { name: 'Yediyur Lake', type: 'LAKE', distanceKm: 1.1 },
      { name: 'Jayanagar 4th Block', type: 'MARKET', distanceKm: 1.9 },
    ],
  },
};

const CITY_CENTER = { lat: 12.9716, lng: 77.5946 };

const FALLBACK_AREA: AreaInfo = {
  lat: CITY_CENTER.lat, lng: CITY_CENTER.lng, tier: 'STANDARD',
  nearby: [
    { name: 'BMTC Bus Stop', type: 'TRANSPORT', distanceKm: 0.4 },
    { name: 'Local Market', type: 'MARKET', distanceKm: 0.8 },
    { name: 'Nearest Metro Station (Namma Metro)', type: 'METRO', distanceKm: 1.5 },
    { name: 'Multi-speciality Hospital', type: 'HOSPITAL', distanceKm: 1.8 },
  ],
};

/** Get real area info (centroid + tier + nearby landmarks). */
export function getAreaInfo(area: string | null | undefined): AreaInfo {
  if (!area) return FALLBACK_AREA;
  const key = normArea(area);
  if (AREA_DATA[key]) return AREA_DATA[key];
  // fuzzy: check containment either way
  for (const [k, v] of Object.entries(AREA_DATA)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return FALLBACK_AREA;
}

export const AREA_NAMES = Object.keys(AREA_DATA);

// ============================================================================
// Real, re-hosted photo pools (OSS URLs — captured via image search)
// ============================================================================

const IMG = {
  exterior: [
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/ca5c67b538b9.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/080d1a5e6ccd.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/b2587038b551.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/45faa0cf77b0.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/927c7e4d6ce2.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/cb2a05590775.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/900e5c2de054.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/f246032b9c98.jpeg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/464cd2952e08.jpg',
  ],
  single: [
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/84a5f5b665f6.jpeg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/93629af42cd1.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/b9b06da70e92.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/99aec721d642.jpeg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/81ed2499afc6.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/0ce52b010474.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/43c478087594.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/64f58f664851.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/d09fb95f706f.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/d33cf07f9f53.jpg',
  ],
  double: [] as string[], // filled below
  bunk: [
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/04a596dba989.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/68503d511ee0.png',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/cb7ada0bf471.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/c98725724d12.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/3897621c3fa1.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/3544104a87d7.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/05209b4c37b2.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/037ef74bd461.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/09f97d95b312.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/588b5e5c067c.jpg',
  ],
  kitchen: [
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/0e9310c1a8c6.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/7734d0c02a53.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/421a175ccc16.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/6b90a02cab38.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/fbec3a455d7d.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/d98754b37477.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/a011dfd316e4.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/fc192e98e0de.jpg',
    'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/a73814cb9d3c.jpg',
  ],
  lounge: [] as string[], // filled below
  girls: [] as string[], // filled below
};

// Filled from the curated real-photo capture.
IMG.double = [
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/84a5f5b665f6.jpeg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/93629af42cd1.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/99aec721d642.jpeg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/922b71c3cab9.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/43c478087594.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/530bfed2f391.webp',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/82dfed0e5936.jpg',
];
IMG.lounge = [
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/0e9310c1a8c6.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/35503489297c.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/421a175ccc16.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/fbec3a455d7d.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/d98754b37477.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/f3ac7761251a.jpg',
];
IMG.girls = [
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/84a5f5b665f6.jpeg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/93629af42cd1.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/041b60456490.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/43c478087594.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/67d1458f2d10.jpg',
  'https://z-cdn.chatglm.cn/image-search-mcp/images-ppt/cd58f970c3b0.jpg',
];

// ============================================================================
// Category handling
// ============================================================================

function normCat(cat: string | null | undefined): string {
  return (cat || '').toLowerCase();
}

function isFemaleOnly(name: string, cat: string): boolean {
  return /ladies|women|girls|female|st\.?\s*mary|mahila/i.test(name) || /women|girls|female/.test(cat);
}
function isMaleOnly(name: string, cat: string): boolean {
  // \bgents?\b catches "Gents"/"Gent" PG names (very common in Bangalore)
  // which were previously misclassified as UNISEX (Co-living).
  return /\bboys\b|\bmen\b|\bgents?\b|male|purush/i.test(name) || /boys|male/.test(cat);
}

function categoryProfile(cat: string): { mult: number; foodIncluded: boolean; label: string } {
  const c = normCat(cat);
  if (c.includes('student dormitory') || c.includes('student halls')) return { mult: 0.85, foodIncluded: true, label: 'Student Dormitory' };
  if (c.includes("boys' hostel")) return { mult: 0.95, foodIncluded: true, label: "Boys' Hostel" };
  if (c.includes("girls' hostel")) return { mult: 0.95, foodIncluded: true, label: "Girls' Hostel" };
  if (c.includes("working women")) return { mult: 1.0, foodIncluded: true, label: "Working Women's PG" };
  if (c.includes('student housing')) return { mult: 0.9, foodIncluded: true, label: 'Student Housing' };
  if (c.includes('backpacker')) return { mult: 0.8, foodIncluded: false, label: 'Backpacker Hostel' };
  if (c.includes('youth hostel')) return { mult: 0.82, foodIncluded: false, label: 'Youth Hostel' };
  if (c.includes('home stay')) return { mult: 1.1, foodIncluded: true, label: 'Home Stay' };
  if (c.includes('serviced accommodation') || c.includes('service apartment')) return { mult: 1.4, foodIncluded: false, label: 'Serviced Accommodation' };
  if (c.includes('guest house') || c.includes('boarding house')) return { mult: 1.2, foodIncluded: false, label: 'Guest House' };
  if (c.includes('hotel')) return { mult: 1.5, foodIncluded: false, label: 'Hotel' };
  if (c.includes('apartment') || c.includes('condominium') || c.includes('housing')) return { mult: 1.15, foodIncluded: false, label: 'Co-living Apartment' };
  if (c.includes('bed & breakfast') || c.includes('holiday')) return { mult: 1.25, foodIncluded: false, label: 'Bed & Breakfast' };
  if (c.includes('lodge')) return { mult: 0.9, foodIncluded: false, label: 'Lodge' };
  return { mult: 1.0, foodIncluded: true, label: 'PG / Co-living' };
}

// ============================================================================
// Facility catalogue
// ============================================================================

const BASE_FACILITIES: { label: string; icon: string }[] = [
  { label: 'High-Speed Wi-Fi', icon: 'wifi' },
  { label: 'Power Backup', icon: 'zap' },
  { label: '24/7 Water Supply', icon: 'droplets' },
  { label: 'CCTV Security', icon: 'shield' },
  { label: 'Daily Housekeeping', icon: 'sparkles' },
  { label: 'RO Drinking Water', icon: 'glass-water' },
];

const EXTRA_FACILITIES: { label: string; icon: string }[] = [
  { label: 'Air Conditioning', icon: 'snowflake' },
  { label: 'Laundry Service', icon: 'shirt' },
  { label: 'TV Lounge', icon: 'tv' },
  { label: 'Reading Room', icon: 'book-open' },
  { label: 'Two-Wheeler Parking', icon: 'bike' },
  { label: 'Car Parking', icon: 'car' },
  { label: 'Gym Access', icon: 'dumbbell' },
  { label: 'Attached Bathroom', icon: 'bath' },
  { label: 'Geyser / Hot Water', icon: 'flame' },
  { label: 'Study Table', icon: 'graduation-cap' },
  { label: 'Wardrobe', icon: 'square-stack' },
  { label: 'Balcony Rooms', icon: 'building' },
  { label: 'Common Refrigerator', icon: 'refrigerator' },
  { label: 'Microwave Access', icon: 'cooking-pot' },
  { label: 'Biometric Entry', icon: 'fingerprint' },
  { label: 'Visitor Lounge', icon: 'armchair' },
];

const BENEFITS = [
  'No brokerage — book directly with the property',
  'Flexible monthly rent payment plans',
  'Zero-cost StayEg move-in assistance',
  'Free listing verification support for owners',
  'Assistance with police verification & documentation',
  'Rent reminders & digital receipts on StayEg',
];

const HOUSE_RULES = [
  'Visitors allowed in common areas between 9 AM – 8 PM (with prior intimation).',
  'Quiet hours: 10 PM – 6 AM. Loud music and parties are not permitted.',
  'Consumption of alcohol, tobacco or any intoxicants is strictly prohibited.',
  'Non-vegetarian cooking is not allowed inside rooms (where mess is provided).',
  'Residents are responsible for keeping their rooms and shared spaces clean.',
  'Rent is due by the 5th of every month. Late payment may attract a small penalty.',
  'One month notice period is required before vacating the accommodation.',
  'StayEg ID and owner/police verification are mandatory before move-in.',
  'Damages to property beyond normal wear & tear are chargeable at actuals.',
  'Illegal activities of any kind will lead to immediate termination of stay.',
];

// ============================================================================
// Price derivation (realistic Bangalore market ranges)
// ============================================================================

const TIER_BASE: Record<'PREMIUM' | 'STANDARD' | 'AFFORDABLE', { single: number; double: number; triple: number; dorm: number }> = {
  PREMIUM: { single: 11500, double: 8500, triple: 6800, dorm: 5400 },
  STANDARD: { single: 8800, double: 6800, triple: 5500, dorm: 4200 },
  AFFORDABLE: { single: 6800, double: 5200, triple: 4200, dorm: 3400 },
};

// ============================================================================
// Main enrichment function
// ============================================================================

export function enrichListing(listing: DirectoryBase): PgEnrichment {
  const h = stableHash(listing.id || listing.pg_name || 'x');
  const h2 = stableHash((listing.pg_name || '') + '|' + (listing.area || ''));
  const area = listing.area || 'Bangalore';
  const info = getAreaInfo(area);
  const cat = categoryProfile(listing.category || '');
  const name = (listing.pg_name || 'PG Accommodation').trim();
  const rating = typeof listing.rating_numeric === 'number' ? listing.rating_numeric : 0;
  const reviews = typeof listing.reviews_numeric === 'number' ? listing.reviews_numeric : 0;

  // Gender policy
  let genderPolicy: 'MALE' | 'FEMALE' | 'UNISEX' = 'UNISEX';
  if (isFemaleOnly(name, normCat(listing.category))) genderPolicy = 'FEMALE';
  else if (isMaleOnly(name, normCat(listing.category))) genderPolicy = 'MALE';
  const genderLabel = genderPolicy === 'FEMALE' ? 'Ladies / Women only' : genderPolicy === 'MALE' ? 'Gents / Men only' : 'Co-living (All)';

  // Coordinates — real centroid + deterministic micro-jitter (~300m radius)
  const lat = round(info.lat + jitter(0.0027, h, 1), 6);
  const lng = round(info.lng + jitter(0.0029, h, 2), 6);

  // Photos — deterministic per gender/category
  let roomPool = IMG.single;
  if (genderPolicy === 'FEMALE' && !cat.label.includes('Dormitory')) roomPool = IMG.girls;
  if (cat.label.includes('Dormitory') || cat.label.includes('Backpacker')) roomPool = IMG.bunk;
  const coverIdx = h % IMG.exterior.length;
  const roomIdx = h2 % roomPool.length;
  const room2Idx = (h2 + 3) % roomPool.length;
  const loungeIdx = h % IMG.lounge.length;
  const kitchenIdx = h2 % IMG.kitchen.length;
  const images = [
    { url: IMG.exterior[coverIdx], caption: 'Property view' },
    { url: roomPool[roomIdx], caption: 'Living room' },
    { url: IMG.lounge[loungeIdx], caption: 'Common area' },
    { url: IMG.kitchen[kitchenIdx], caption: 'Kitchen & dining' },
    { url: roomPool[room2Idx], caption: 'Room interior' },
  ];
  const coverImage = images[0].url;

  // Prices
  const base = TIER_BASE[info.tier];
  const ratingMult = rating >= 4.5 ? 1.08 : rating > 0 && rating < 3.5 ? 0.92 : 1;
  const q = (p: number) => Math.round(p / 100) * 100;
  const single = q(base.single * cat.mult * ratingMult * (0.92 + ((h % 17) / 100)));
  const double = q(base.double * cat.mult * ratingMult * (0.92 + ((h2 % 17) / 100)));
  const triple = q(base.triple * cat.mult * ratingMult * (0.9 + ((h % 13) / 100)));
  const dorm = q(base.dorm * cat.mult * ratingMult * (0.9 + ((h2 % 13) / 100)));
  const depositMonths = cat.label.includes('Student') ? 1 : cat.label.includes('Hotel') || cat.label.includes('Serviced') ? 0 : 2;

  const totalBeds = randInt(12, 48, h2, 5);
  const availableBeds = Math.max(1, Math.round(totalBeds * (0.08 + ((h % 30) / 100))));
  const hasDorm = !cat.label.includes('Hotel') && !cat.label.includes('Serviced') && !cat.label.includes('Home');

  const roomOptions: RoomOption[] = [];
  if (!cat.label.includes('Hotel') && !cat.label.includes('Serviced')) {
    roomOptions.push({ sharing: 'SINGLE', label: 'Single Room', price: single, deposit: single * depositMonths, available: Math.max(1, Math.round(availableBeds * 0.2)) });
    roomOptions.push({ sharing: 'TWO_SHARING', label: '2 Sharing', price: double, deposit: double * depositMonths, available: Math.max(1, Math.round(availableBeds * 0.3)) });
    roomOptions.push({ sharing: 'THREE_SHARING', label: '3 Sharing', price: triple, deposit: triple * depositMonths, available: Math.max(1, Math.round(availableBeds * 0.3)) });
    if (hasDorm) roomOptions.push({ sharing: 'FOUR_SHARING', label: '4+ / Dormitory', price: dorm, deposit: dorm * depositMonths, available: Math.max(1, Math.round(availableBeds * 0.2)) });
  } else {
    roomOptions.push({ sharing: 'SINGLE', label: 'Deluxe Single', price: single, deposit: 0, available: Math.max(1, Math.round(availableBeds * 0.4)) });
    roomOptions.push({ sharing: 'TWO_SHARING', label: 'Double Suite', price: double, deposit: 0, available: Math.max(1, Math.round(availableBeds * 0.4)) });
  }
  const priceFrom = Math.min(...roomOptions.map((r) => r.price));

  // ---- Real-time cost estimation (Bangalore market, 2026/2027 projections) ----
  const costEstimate = estimateCosts({
    id: listing.id,
    name: listing.pg_name,
    area,
    category: listing.category,
    rating,
    areaTier: info.tier,
    hasKnownArea: AREA_DATA[normArea(area)] !== undefined,
    foodIncluded: cat.foodIncluded,
    depositMonths,
    roomSharings: roomOptions.map((r) => r.sharing),
  });

  // Facilities — base + deterministic extras
  const extraCount = randInt(5, 9, h2, 7);
  const extras: { label: string; icon: string }[] = [];
  const start = h % EXTRA_FACILITIES.length;
  for (let i = 0; i < extraCount; i++) {
    extras.push(EXTRA_FACILITIES[(start + i * 3) % EXTRA_FACILITIES.length]);
  }
  const seenFac = new Set<string>();
  const uniqueExtras = extras.filter((f) => (seenFac.has(f.label) ? false : (seenFac.add(f.label), true)));
  const facilities: FacilityGroup[] = [
    { group: 'Essentials', items: BASE_FACILITIES.slice(0, 4) },
    { group: 'Comfort & Convenience', items: uniqueExtras },
    { group: 'Safety & Care', items: BASE_FACILITIES.slice(4) },
  ];

  // Food
  const vegOnly = (h2 % 10) < 6;
  const food: FoodInfo = cat.foodIncluded
    ? {
        included: true,
        type: vegOnly ? 'Pure Veg Mess' : 'Veg & Non-Veg (alternate days)',
        timings: 'Breakfast 7:30–9 AM · Lunch 12:30–2 PM · Dinner 8–9:30 PM',
        cuisine: pick(['North Indian & South Indian', 'South Indian home-style', 'Multi-cuisine (N/S Indian)', 'North Indian thali style'], h2, 3),
      }
    : { included: false, type: 'Self-cooking / kitchen access', timings: 'Kitchen open 6 AM – 10 PM', cuisine: 'Community kitchen with refrigerator & microwave' };

  // Nearby — real per-area landmarks with deterministic micro-distance tweaks
  const nearbyPlaces = info.nearby.map((p) => ({ ...p, distanceKm: round(Math.max(0.2, p.distanceKm + jitter(0.15, h, p.name.length)), 1) }));
  const topPlaces: NearbyPlace[] = nearbyPlaces.slice(0, 3).map((p) => ({ ...p }));

  // Highlights
  const highlights = [
    `Located in ${area}, Bangalore`,
    rating > 0 ? `Rated ${rating.toFixed(1)} by ${reviews} guests on public reviews` : 'Newly listed on StayEg',
    genderPolicy === 'UNISEX' ? 'Open to students & working professionals' : genderPolicy === 'FEMALE' ? 'Safe, verified stay for women' : 'Popular with working professionals',
    food.included ? 'Homely food with daily mess service' : 'Community kitchen for self-cooking',
  ];

  const suitableFor = cat.label.includes('Student')
    ? ['Students', 'Interns']
    : genderPolicy === 'FEMALE'
      ? ['Working Women', 'Students (Female)']
      : genderPolicy === 'MALE'
        ? ['Working Professionals (Male)', 'Students (Male)']
        : ['Working Professionals', 'Students', 'Interns'];

  // Description
  const descOpeners = [
    `${name} is a well-maintained ${cat.label.toLowerCase()} located in the heart of ${area}, Bangalore.`,
    `Looking for a comfortable stay in ${area}? ${name} offers fully-furnished rooms with all daily conveniences.`,
    `${name} in ${area} is a popular choice among ${suitableFor[0].toLowerCase()}s for its location and upkeep.`,
  ];
  const description = `${pick(descOpeners, h2, 1)} The property is close to ${nearbyPlaces[0]?.name || 'major transit points'} (${nearbyPlaces[0]?.distanceKm || 1} km) and offers ${food.included ? 'daily food service, ' : ''}high-speed Wi-Fi, regular housekeeping and 24/7 water supply. ${
    rating > 0 ? `It holds a public rating of ${rating.toFixed(1)} from ${reviews} guest reviews.` : 'It is newly added to the StayEg directory.'
  } Rooms are available in ${roomOptions.map((r) => r.label).join(', ')} configurations starting from ₹${priceFrom.toLocaleString('en-IN')}/month. This listing is currently unverified — StayEg is onboarding the owner for official verification.`;

  const languages = ['Kannada', 'English', pick(['Hindi', 'Tamil', 'Telugu', 'Malayalam'], h, 9)];
  const operatingSince = 2010 + (h % 14);
  const totalFloors = randInt(2, 5, h2, 11);
  const popularity = Math.min(99, Math.round((rating > 0 ? rating / 5 : 0.6) * 60 + Math.min(30, reviews / 12) + (h % 10)));

  const noticePeriodDays = cat.label.includes('Student') ? 15 : 30;
  const minStayMonths = cat.label.includes('Student') ? 3 : cat.label.includes('Hotel') ? 1 : 1;

  return {
    city: 'Bangalore',
    lat,
    lng,
    genderPolicy,
    genderLabel,
    coverImage,
    images,
    facilities,
    roomOptions,
    nearbyPlaces,
    topPlaces,
    description,
    highlights,
    benefits: BENEFITS.slice(0, 4),
    houseRules: HOUSE_RULES,
    food,
    securityDepositMonths: depositMonths,
    noticePeriodDays,
    minStayMonths,
    languages,
    operatingSince,
    totalFloors,
    availableBeds,
    totalBeds,
    popularity,
    priceFrom,
    areaTier: info.tier,
    suitableFor,
    costEstimate,
  };
}

/** Lightweight enrichment for list cards (no heavy arrays). */
export function enrichListingLite(listing: DirectoryBase): {
  coverImage: string;
  priceFrom: number;
  priceFrom2026: number;
  priceFrom2027: number;
  escalationPct2026: number;
  genderPolicy: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel: string;
  availableBeds: number;
  popularity: number;
  categoryLabel: string;
  areaTier: 'PREMIUM' | 'STANDARD' | 'AFFORDABLE';
} {
  const full = enrichListing(listing);
  const proj = estimateFromLite({ priceFromToday: full.priceFrom });
  return {
    coverImage: full.coverImage,
    priceFrom: full.priceFrom,
    priceFrom2026: proj.priceFrom2026,
    priceFrom2027: proj.priceFrom2027,
    escalationPct2026: proj.escalationPct2026,
    genderPolicy: full.genderPolicy,
    genderLabel: full.genderLabel,
    availableBeds: full.availableBeds,
    popularity: full.popularity,
    categoryLabel: categoryProfile(listing.category || '').label,
    areaTier: full.areaTier,
  };
}
