'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Users, Building2, BedDouble, X, ArrowRight,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAppStore } from '@/store/use-app-store';
import { Badge } from '@/components/ui/badge';
import { CARD_BG } from '@/lib/constants';
import type { AppView } from '@/lib/types';

interface SearchResult {
  id: string;
  type: 'tenant' | 'pg' | 'room';
  label: string;
  sublabel: string;
  view: AppView;
}

export default function GlobalSearch() {
  const { setCurrentView, setSelectedPG, currentUser } = useAppStore();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;

  const { data: pgs } = useQuery({
    queryKey: ['search-pgs', ownerId],
    queryFn: async () => {
      const res = await fetch(`/api/pgs?ownerId=${ownerId}`, {
        headers: { authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}` },
      });
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
  });

  const { data: bookings } = useQuery({
    queryKey: ['search-bookings', ownerId],
    queryFn: async () => {
      if (!pgs?.length) return [];
      const token = localStorage.getItem('stayeg-jwt-token') || '';
      const results = await Promise.all(
        (pgs as { id: string }[]).map((pg) =>
          fetch(`/api/bookings?pgId=${pg.id}`, {
            headers: { authorization: `Bearer ${token}` },
          }).then((r) => (r.ok ? r.json() : [])).catch(() => [])
        )
      );
      return results.flat();
    },
    enabled: !!ownerId && !!pgs?.length,
  });

  const results = useMemo<SearchResult[]>(() => {
    if (!query.trim() || query.length < 2) return [];
    const q = query.toLowerCase();
    const items: SearchResult[] = [];

    // Search PGs
    (pgs || []).forEach((pg: { id: string; name: string; address: string; city: string }) => {
      if (pg.name.toLowerCase().includes(q) || pg.address.toLowerCase().includes(q) || pg.city.toLowerCase().includes(q)) {
        items.push({
          id: pg.id,
          type: 'pg',
          label: pg.name,
          sublabel: `${pg.address}, ${pg.city}`,
          view: 'OWNER_PGS',
        });
      }
    });

    // Search tenants
    (bookings || []).forEach((b: { id: string; user?: { name: string; email: string }; pg?: { name: string }; status: string }) => {
      if ((b.status === 'ACTIVE' || b.status === 'CONFIRMED') &&
          (b.user?.name?.toLowerCase().includes(q) || b.user?.email?.toLowerCase().includes(q))) {
        items.push({
          id: b.id,
          type: 'tenant',
          label: b.user?.name || 'Unknown',
          sublabel: b.pg?.name || 'PG',
          view: 'OWNER_TENANTS',
        });
      }
    });

    // Search rooms within PGs
    (pgs || []).forEach((pg: { id: string; name: string; rooms?: { id: string; roomCode: string }[] }) => {
      (pg.rooms || []).forEach((room) => {
        if (room.roomCode.toLowerCase().includes(q)) {
          items.push({
            id: room.id,
            type: 'room',
            label: room.roomCode,
            sublabel: pg.name,
            view: 'OWNER_ROOMS',
          });
        }
      });
    });

    return items.slice(0, 8);
  }, [query, pgs, bookings]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (result: SearchResult) => {
    setOpen(false);
    setQuery('');
    if (result.type === 'pg' && pgs) {
      const pg = (pgs as { id: string }[]).find((p) => p.id === result.id);
      if (pg) setSelectedPG(pg as any);
    }
    setCurrentView(result.view);
  };

  const typeIcon = (type: string) => {
    switch (type) {
      case 'tenant': return <Users className="size-4 text-brand-teal" />;
      case 'pg': return <Building2 className="size-4 text-purple-600" />;
      case 'room': return <BedDouble className="size-4 text-amber-600" />;
      default: return <Search className="size-4 text-muted-foreground" />;
    }
  };

  const typeBadge = (type: string) => {
    switch (type) {
      case 'tenant': return 'bg-brand-teal/10 text-brand-teal';
      case 'pg': return 'bg-purple-100 text-purple-700';
      case 'room': return 'bg-amber-100 text-amber-700';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <div ref={containerRef} className="relative w-full max-w-xs sm:max-w-sm">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search tenants, PGs, rooms..."
          className="w-full pl-9 pr-8 py-2 rounded-xl border border-border bg-background text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand-teal/30 focus:border-brand-teal transition-all"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => query.length >= 2 && setOpen(true)}
        />
        {query && (
          <button
            onClick={() => { setQuery(''); setOpen(false); }}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {open && results.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full left-0 right-0 mt-1.5 bg-background border border-border rounded-xl shadow-lg z-50 overflow-hidden"
          >
            <div className="max-h-64 overflow-y-auto">
              {results.map((result) => (
                <button
                  key={`${result.type}-${result.id}`}
                  onClick={() => handleSelect(result)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-muted transition-colors text-left"
                >
                  <div className={`${CARD_BG.blue} p-2 rounded-lg shrink-0`}>
                    {typeIcon(result.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{result.label}</p>
                    <p className="text-xs text-muted-foreground truncate">{result.sublabel}</p>
                  </div>
                  <Badge className={`text-[10px] px-1.5 py-0 ${typeBadge(result.type)}`}>
                    {result.type}
                  </Badge>
                  <ArrowRight className="size-3.5 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && query.length >= 2 && results.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="absolute top-full left-0 right-0 mt-1.5 bg-background border border-border rounded-xl shadow-lg z-50 p-4 text-center"
          >
            <p className="text-sm text-muted-foreground">No results found for &ldquo;{query}&rdquo;</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
