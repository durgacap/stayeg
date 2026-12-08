'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Coffee, UtensilsCrossed, Cookie, Moon, Loader2, Check, Save, Utensils,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';

// Display order: Monday..Saturday first, Sunday last.
// Stored dayOfWeek follows the API convention: 0=Sunday..6=Saturday.
const DAYS = [
  { dow: 1, label: 'Monday' },
  { dow: 2, label: 'Tuesday' },
  { dow: 3, label: 'Wednesday' },
  { dow: 4, label: 'Thursday' },
  { dow: 5, label: 'Friday' },
  { dow: 6, label: 'Saturday' },
  { dow: 0, label: 'Sunday' },
];

const MEALS = [
  { value: 'BREAKFAST', label: 'Breakfast', icon: Coffee },
  { value: 'LUNCH', label: 'Lunch', icon: UtensilsCrossed },
  { value: 'SNACKS', label: 'Evening Snacks', icon: Cookie },
  { value: 'DINNER', label: 'Dinner', icon: Moon },
];

type MenuMap = Record<number, Record<string, string>>;

interface PGData { id: string; name: string; }
interface MenuEntry { id?: string; dayOfWeek: number; mealType: string; items?: string; }

const emptyMenu = (): MenuMap => {
  const map: MenuMap = {};
  [0, 1, 2, 3, 4, 5, 6].forEach((dow) => {
    map[dow] = { BREAKFAST: '', LUNCH: '', SNACKS: '', DINNER: '' };
  });
  return map;
};

const buildMenuMap = (entries: MenuEntry[] | undefined | null): MenuMap => {
  const next = emptyMenu();
  (Array.isArray(entries) ? entries : []).forEach((entry) => {
    const dow = Number(entry.dayOfWeek);
    if (next[dow] && entry.mealType in next[dow]) next[dow][entry.mealType] = entry.items || '';
  });
  return next;
};

/**
 * Inner editor, remounted via `key` when the server menu (or PG) changes —
 * state initializes from props instead of an effect (no set-state-in-effect
 * cascade), and refetches only remount when the saved snapshot changes.
 */
function MenuEditor({ pgId, initial }: { pgId: string; initial: MenuMap }) {
  const queryClient = useQueryClient();
  const [map, setMap] = useState<MenuMap>(initial);
  const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(initial));

  const isDirty = useMemo(() => JSON.stringify(map) !== savedSnapshot, [map, savedSnapshot]);

  const handleCellChange = (dow: number, meal: string, value: string) => {
    setMap((prev) => ({ ...prev, [dow]: { ...prev[dow], [meal]: value } }));
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      // Only send cells that actually have menu items
      const entries = DAYS.flatMap((day) =>
        MEALS
          .filter((meal) => (map[day.dow]?.[meal.value] || '').trim() !== '')
          .map((meal) => ({
            dayOfWeek: day.dow,
            mealType: meal.value,
            items: (map[day.dow]?.[meal.value] || '').trim(),
          }))
      );
      const res = await authFetch('/api/owner/menu', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pgId, entries }),
      });
      if (!res.ok) throw new Error('Failed to save menu');
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-menu', pgId] });
      queryClient.invalidateQueries({ queryKey: ['tenant-menu'] });
      toast.success('Menu saved');
      setSavedSnapshot(JSON.stringify(map));
    },
    onError: () => toast.error('Failed to save menu'),
  });

  return (
    <>
      <div className="max-h-[60vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {DAYS.map((day, index) => (
            <motion.div key={day.dow} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
              <Card className="hover:shadow-md transition-shadow h-full">
                <CardContent className="p-4">
                  <h3 className="font-semibold text-foreground mb-3">{day.label}</h3>
                  <div className="space-y-3">
                    {MEALS.map((meal) => (
                      <div key={meal.value} className="space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <meal.icon className="size-3.5 text-brand-teal" />{meal.label}
                        </Label>
                        <Textarea
                          rows={2}
                          className="text-sm min-h-[56px] resize-none"
                          placeholder="Menu items..."
                          value={map[day.dow]?.[meal.value] || ''}
                          onChange={(e) => handleCellChange(day.dow, meal.value, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Sticky save bar */}
      <div className="sticky bottom-4 z-10">
        <Card className="shadow-lg border-brand-teal/20 bg-background/95 backdrop-blur">
          <CardContent className="p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              {isDirty ? (
                <><span className="size-2 rounded-full bg-amber-500" /><span className="font-medium text-amber-600">Unsaved changes</span></>
              ) : (
                <><Check className="size-4 text-brand-teal" /><span className="text-muted-foreground">All changes saved</span></>
              )}
            </div>
            <Button
              className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
              onClick={() => saveMutation.mutate()}
              disabled={!pgId || saveMutation.isPending}
            >
              {saveMutation.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />}
              Save Menu
            </Button>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function MenuManagement() {
  const { showToast, currentUser } = useAppStore();
  const [pgId, setPgId] = useState('');

  // The logged-in owner — never fetch a foreign owner's identity
  const ownerId = currentUser?.id || null;

  const { data: pgs } = useQuery({
    queryKey: ['owner-pgs-menu', ownerId],
    queryFn: async () => {
      const res = await authFetch(`/api/pgs?ownerId=${ownerId}`);
      if (!res.ok) throw new Error('Failed to fetch PGs');
      return res.json();
    },
    enabled: !!ownerId,
    retry: 2,
  });
  // Array guard: a non-array payload (e.g. an error object) must never leak into .map()
  const pgList: PGData[] = Array.isArray(pgs) ? pgs : [];

  // Derived selection (no effect): fall back to the first PG
  const activePgId = pgId || pgList[0]?.id || '';

  const { data: menuData, isLoading, isError, refetch } = useQuery({
    queryKey: ['owner-menu', activePgId],
    queryFn: async () => {
      const res = await authFetch(`/api/owner/menu?pgId=${activePgId}`);
      if (!res.ok) throw new Error('Failed to load menu');
      return res.json();
    },
    enabled: !!activePgId,
    retry: 2,
    staleTime: 30_000,
  });

  const initialMap = useMemo(() => buildMenuMap(menuData?.entries), [menuData]);

  const handlePGChange = (value: string) => {
    setPgId(value);
  };

  const selectedPG = pgList.find((pg) => pg.id === activePgId);

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Menu Plans</h1>
          <p className="text-muted-foreground mt-1">Weekly food menu your tenants see</p>
        </div>
        <Badge variant="outline" className="text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5 w-fit">
          <Utensils className="size-3.5 mr-1.5" />7 Days x 4 Meals
        </Badge>
      </div>

      {/* PG selector */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <Label className="text-sm text-muted-foreground sm:w-24 shrink-0">Property</Label>
        <Select value={activePgId} onValueChange={handlePGChange}>
          <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Select PG..." /></SelectTrigger>
          <SelectContent>
            {pgList.map((pg) => <SelectItem key={pg.id} value={pg.id}>{pg.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {selectedPG && (
          <span className="text-sm text-muted-foreground">
            Editing menu for <span className="font-medium text-foreground">{selectedPG.name}</span>
          </span>
        )}
      </div>

      {pgList.length === 0 ? (
        <Card className="border-dashed"><CardContent className="p-12 text-center">
          <Utensils className="size-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">No PG Properties</h3>
          <p className="text-sm text-muted-foreground mt-1">Add a PG property first to plan its weekly menu</p>
        </CardContent></Card>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => <Card key={i} className="animate-pulse"><CardContent className="p-6"><div className="h-48 bg-muted rounded" /></CardContent></Card>)}
        </div>
      ) : isError ? (
        /* Visible failure state — the page must never blank out silently */
        <Card className="border-dashed border-destructive/40"><CardContent className="p-12 text-center">
          <Utensils className="size-12 text-destructive/60 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground">Couldn&apos;t load menu</h3>
          <p className="text-sm text-muted-foreground mt-1 mb-4">A temporary network or server issue interrupted this page.</p>
          <Button onClick={() => refetch()} className="bg-gradient-to-r from-brand-deep to-brand-teal text-white">Try Again</Button>
        </CardContent></Card>
      ) : (
        <MenuEditor key={`${activePgId}|${initialMap[1]?.BREAKFAST ?? ''}|${initialMap[3]?.LUNCH ?? ''}|${initialMap[5]?.DINNER ?? ''}`} pgId={activePgId} initial={initialMap} />
      )}
    </div>
  );
}
