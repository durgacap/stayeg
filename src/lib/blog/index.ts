/**
 * StayEg Blog — post registry
 * ===========================
 * Every published post is imported here. The blog views read ONLY from this
 * registry, so adding a post is: drop a file in ./posts, import it, add it to
 * ALL_POSTS. Sorted newest-first.
 */

import type { BlogPostData } from './types';
import { pgLivingGuideBangalore2026 } from './posts/pg-living-guide-bangalore-2026';
import { howToChooseRightPgChecklist } from './posts/how-to-choose-right-pg-checklist';
import { pgVsFlatVsHostel } from './posts/pg-vs-flat-vs-hostel';
import { moveInChecklistFirstTimePg } from './posts/move-in-checklist-first-time-pg';
import { historyOfPgLivingIndia } from './posts/history-of-pg-living-india';
import { studentPgGuideBangalore } from './posts/student-pg-guide-bangalore';
import { workingProfessionalsColivingGuide } from './posts/working-professionals-coliving-guide';
import { tenantRightsRentalGuidelinesIndia } from './posts/tenant-rights-rental-guidelines-india';
import { communityLivingCultureIndia } from './posts/community-living-culture-india';
import { pgOwnerDigitalTransformation } from './posts/pg-owner-digital-transformation';
import { pgRentCollectionTrackingGuide } from './posts/pg-rent-collection-tracking-guide';
import { qrCheckInModernPgManagement } from './posts/qr-check-in-modern-pg-management';
import { pgListingOptimizationTips } from './posts/pg-listing-optimization-tips';
import { pgBusinessGrowthGuide2026 } from './posts/pg-business-growth-guide-2026';
import { futureOfColivingIndia2030 } from './posts/future-of-coliving-india-2030';
import { pgIndustryTrends2026 } from './posts/pg-industry-trends-2026';
import { kycVerifiedPgsSafetyGuide } from './posts/kyc-verified-pgs-safety-guide';
import { digitalRentReceiptsInvoicesGuide } from './posts/digital-rent-receipts-invoices-guide';
import { whyStayegIsBestPgPlatform } from './posts/why-stayeg-is-best-pg-platform';
import { howStayegWorksCompleteTour } from './posts/how-stayeg-works-complete-tour';
import { zeroBrokeragePgSearch } from './posts/zero-brokerage-pg-search';
import { stayegAiAssistantSmartPgLiving } from './posts/stayeg-ai-assistant-smart-pg-living';
import { founderLetterWhyStayegExists } from './posts/founder-letter-why-stayeg-exists';
import { ownerVoicesAgencyTrap } from './posts/owner-voices-agency-trap';
import { ownerVoicesRentChase } from './posts/owner-voices-rent-chase';
import { ownerVoicesVendorsSoftware } from './posts/owner-voices-vendors-software';
import { tenantVoicesBookingNightmare } from './posts/tenant-voices-booking-nightmare';
import { tenantVoicesMaintenanceCommunity } from './posts/tenant-voices-maintenance-community';
import { karnatakaRentAct2025DepositTruth } from './posts/karnataka-rent-act-2025-deposit-truth';
import { bangalorePgRentReport2026 } from './posts/bangalore-pg-rent-report-2026';
import { pgScamStoriesBangalore2026 } from './posts/pg-scam-stories-bangalore-2026';
import { zeroDepositPgLivingBangalore } from './posts/zero-deposit-pg-living-bangalore';
import { womenSafePgBangalore2026 } from './posts/women-safe-pg-bangalore-2026';
import { aiIsRunningBangalorePgs2026 } from './posts/ai-is-running-bangalore-pgs-2026';
import { bangalorePgNeighborhoodShowdown2026 } from './posts/bangalore-pg-neighborhood-showdown-2026';
import { rentPaymentsCreditScoreIndia } from './posts/rent-payments-credit-score-india';
import { colivingMarketBoom2031 } from './posts/coliving-market-boom-2031';
import { pgOwnerComplianceSurvivalGuide2026 } from './posts/pg-owner-compliance-survival-guide-2026';
import { stayBookingAppBangaloreStayeg } from './posts/stay-booking-app-bangalore-stayeg';
import { bangaloreNotForBeginnersPgCheatCode } from './posts/bangalore-not-for-beginners-pg-cheat-code';
import { pgNearTechParksBangalore2026 } from './posts/pg-near-tech-parks-bangalore-2026';
import { couplesPgBangaloreHonestGuide2026 } from './posts/couples-pg-bangalore-honest-guide-2026';
import { pgFoodGuideBangalore2026 } from './posts/pg-food-guide-bangalore-2026';
import { shortTermStayBangalore2026 } from './posts/short-term-stay-bangalore-2026';
import { pgBudgetRealityCheckBangalore2026 } from './posts/pg-budget-reality-check-bangalore-2026';
import { bestWayFindPgBangaloreComparison2026 } from './posts/best-way-find-pg-bangalore-comparison-2026';
import { tenantEscalationPlaybookBangalore2026 } from './posts/tenant-escalation-playbook-bangalore-2026';
import { januaryPgMovingSeasonBangalore2026 } from './posts/january-pg-moving-season-bangalore-2026';

export const ALL_POSTS: BlogPostData[] = [
  bestWayFindPgBangaloreComparison2026,
  tenantEscalationPlaybookBangalore2026,
  januaryPgMovingSeasonBangalore2026,
  pgNearTechParksBangalore2026,
  couplesPgBangaloreHonestGuide2026,
  pgFoodGuideBangalore2026,
  shortTermStayBangalore2026,
  pgBudgetRealityCheckBangalore2026,
  stayBookingAppBangaloreStayeg,
  bangaloreNotForBeginnersPgCheatCode,
  karnatakaRentAct2025DepositTruth,
  bangalorePgRentReport2026,
  pgScamStoriesBangalore2026,
  zeroDepositPgLivingBangalore,
  womenSafePgBangalore2026,
  aiIsRunningBangalorePgs2026,
  bangalorePgNeighborhoodShowdown2026,
  rentPaymentsCreditScoreIndia,
  colivingMarketBoom2031,
  pgOwnerComplianceSurvivalGuide2026,
  founderLetterWhyStayegExists,
  ownerVoicesAgencyTrap,
  ownerVoicesRentChase,
  ownerVoicesVendorsSoftware,
  tenantVoicesBookingNightmare,
  tenantVoicesMaintenanceCommunity,
  whyStayegIsBestPgPlatform,
  pgLivingGuideBangalore2026,
  howStayegWorksCompleteTour,
  zeroBrokeragePgSearch,
  stayegAiAssistantSmartPgLiving,
  howToChooseRightPgChecklist,
  pgVsFlatVsHostel,
  moveInChecklistFirstTimePg,
  historyOfPgLivingIndia,
  studentPgGuideBangalore,
  workingProfessionalsColivingGuide,
  tenantRightsRentalGuidelinesIndia,
  communityLivingCultureIndia,
  pgOwnerDigitalTransformation,
  pgRentCollectionTrackingGuide,
  qrCheckInModernPgManagement,
  pgListingOptimizationTips,
  pgBusinessGrowthGuide2026,
  futureOfColivingIndia2030,
  pgIndustryTrends2026,
  kycVerifiedPgsSafetyGuide,
  digitalRentReceiptsInvoicesGuide,
];

export function getAllPosts(): BlogPostData[] {
  return ALL_POSTS;
}

export function getPostBySlug(slug: string): BlogPostData | undefined {
  return ALL_POSTS.find((p) => p.slug === slug);
}

export function getRelatedPosts(post: BlogPostData, limit = 3): BlogPostData[] {
  const scored = ALL_POSTS.filter((p) => p.slug !== post.slug).map((p) => {
    let score = 0;
    if (p.category === post.category) score += 3;
    const sharedTags = p.tags.filter((t) => post.tags.includes(t)).length;
    score += sharedTags * 2;
    // Explicit internal cross-links get a boost
    if (post.internalLinks.some((l) => l.slug === p.slug)) score += 4;
    if (p.internalLinks.some((l) => l.slug === post.slug)) score += 2;
    if (p.featured) score += 1;
    return { p, score };
  });
  return scored
    .sort((a, b) => b.score - a.score || b.p.publishedAt.localeCompare(a.p.publishedAt))
    .slice(0, limit)
    .map((s) => s.p);
}

export function getBlogCategories(): string[] {
  return Array.from(new Set(ALL_POSTS.map((p) => p.category)));
}
