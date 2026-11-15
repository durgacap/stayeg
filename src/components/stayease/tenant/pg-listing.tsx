'use client';

/**
 * PGListing — public "Explore PGs" page.
 *
 * Now powered by the StayEg directory (2400+ real Bangalore PG listings,
 * OYO/Zolo-style cards with real photos, ratings, prices, maps and interest
 * actions). Delegates to TenantExplore which handles filters, facets,
 * pagination, detail navigation and the verification/claim flow.
 */

import TenantExplore from './tenant-explore';

export default function PGListing() {
  return <TenantExplore />;
}
