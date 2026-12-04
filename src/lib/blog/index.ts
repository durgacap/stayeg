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

export const ALL_POSTS: BlogPostData[] = [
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
