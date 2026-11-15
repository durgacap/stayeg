'use client';

/**
 * DirectoryCard — professional OYO/Zolo-style card for the unverified 2400+
 * PG directory. Real photo, rating badge, price, gender chip, availability.
 */

import { motion } from 'framer-motion';
import { Heart, MapPin, Star, Users, BadgeCheck, ShieldAlert, TrendingUp } from 'lucide-react';
import { useState } from 'react';

export interface DirectoryListingLite {
  id: string;
  name: string;
  area: string;
  address?: string;
  category?: string;
  categoryLabel?: string;
  phone?: string;
  rating: number;
  reviews: number;
  directoryStatus?: string;
  isVerified?: boolean;
  verificationRequested?: boolean;
  coverImage?: string;
  priceFrom?: number;
  priceFrom2026?: number;
  priceFrom2027?: number;
  escalationPct2026?: number;
  genderPolicy?: 'MALE' | 'FEMALE' | 'UNISEX';
  genderLabel?: string;
  availableBeds?: number;
  popularity?: number;
}

interface DirectoryCardProps {
  listing: DirectoryListingLite;
  index?: number;
  onOpen: (listing: DirectoryListingLite) => void;
  onInterest?: (listing: DirectoryListingLite) => void;
  isInterested?: boolean;
}

const GENDER_STYLES: Record<string, string> = {
  FEMALE: 'bg-rose-50 text-rose-700 border-rose-200',
  MALE: 'bg-sky-50 text-sky-700 border-sky-200',
  UNISEX: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export default function DirectoryCard({ listing, index = 0, onOpen, onInterest, isInterested }: DirectoryCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const rating = listing.rating || 0;
  const price = listing.priceFrom || 0;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.4), duration: 0.35, ease: 'easeOut' }}
      whileHover={{ y: -3 }}
      className="group rounded-2xl bg-card border border-border/60 shadow-sm hover:shadow-lg transition-shadow overflow-hidden cursor-pointer flex flex-col"
      onClick={() => onOpen(listing)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen(listing); }}
      aria-label={`View ${listing.name} in ${listing.area}`}
    >
      {/* Photo */}
      <div className="relative h-44 w-full overflow-hidden bg-muted">
        {listing.coverImage && !imgFailed ? (
          <img
            src={listing.coverImage}
            alt={`${listing.name} property photo`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-brand-deep/80 to-brand-teal/60 flex items-center justify-center">
            <span className="text-white/90 text-sm font-medium">{listing.name.slice(0, 28)}</span>
          </div>
        )}

        {/* Rating badge (OYO-style) */}
        {rating > 0 && (
          <div className="absolute top-2.5 left-2.5 flex items-center gap-1 rounded-lg bg-brand-teal px-2 py-1 shadow-md">
            <Star className="size-3 fill-white text-white" />
            <span className="text-xs font-bold text-white">{rating.toFixed(1)}</span>
          </div>
        )}

        {/* Status chip */}
        <div className="absolute top-2.5 right-2.5">
          {listing.isVerified ? (
            <span className="flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[10px] font-semibold text-emerald-700 shadow">
              <BadgeCheck className="size-3" /> Verified
            </span>
          ) : listing.verificationRequested ? (
            <span className="flex items-center gap-1 rounded-lg bg-white/95 px-2 py-1 text-[10px] font-semibold text-amber-700 shadow">
              <ShieldAlert className="size-3" /> Verification Requested
            </span>
          ) : (
            <span className="rounded-lg bg-white/95 px-2 py-1 text-[10px] font-semibold text-slate-500 shadow">
              Unverified
            </span>
          )}
        </div>

        {/* Interest heart */}
        {onInterest && (
          <button
            type="button"
            aria-label={isInterested ? 'Interested' : 'Show interest'}
            className={`absolute bottom-2.5 right-2.5 rounded-full p-2 shadow-md transition-colors ${
              isInterested ? 'bg-rose-500 text-white' : 'bg-white/95 text-slate-600 hover:text-rose-500'
            }`}
            onClick={(e) => { e.stopPropagation(); onInterest(listing); }}
          >
            <Heart className={`size-4 ${isInterested ? 'fill-current' : ''}`} />
          </button>
        )}

        {/* Availability strip */}
        {listing.availableBeds !== undefined && listing.availableBeds > 0 && (
          <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1 rounded-lg bg-emerald-600/95 px-2 py-1 text-[10px] font-semibold text-white shadow">
            <Users className="size-3" /> {listing.availableBeds} beds open
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 text-sm font-semibold text-foreground">{listing.name}</h3>
          {listing.genderPolicy && (
            <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${GENDER_STYLES[listing.genderPolicy] || GENDER_STYLES.UNISEX}`}>
              {listing.genderPolicy === 'FEMALE' ? 'Ladies' : listing.genderPolicy === 'MALE' ? 'Gents' : 'Co-living'}
            </span>
          )}
        </div>

        <p className="flex items-center gap-1 text-xs text-muted-foreground line-clamp-1">
          <MapPin className="size-3 shrink-0" /> {listing.area}
        </p>

        {listing.categoryLabel && (
          <p className="text-[11px] text-muted-foreground/80 line-clamp-1">{listing.categoryLabel}</p>
        )}

        <div className="mt-auto flex items-end justify-between pt-1.5">
          <div>
            <p className="text-[10px] text-muted-foreground">Starting from</p>
            <p className="text-sm font-bold text-foreground">
              ₹{price.toLocaleString('en-IN')}
              <span className="text-[10px] font-normal text-muted-foreground">/month</span>
            </p>
            {listing.priceFrom2026 !== undefined && !listing.isVerified && (
              <p className="mt-0.5 flex items-center gap-0.5 text-[10px] text-amber-700/90">
                <TrendingUp className="size-2.5" />
                2026 est. ₹{listing.priceFrom2026.toLocaleString('en-IN')}
                {(listing.escalationPct2026 ?? 0) >= 0.5 ? ` (+${listing.escalationPct2026}%)` : ''}
              </p>
            )}
          </div>
          <span className="rounded-lg bg-brand-teal/10 px-2.5 py-1.5 text-[11px] font-semibold text-brand-teal transition-colors group-hover:bg-brand-teal group-hover:text-white">
            View details
          </span>
        </div>
      </div>
    </motion.article>
  );
}
