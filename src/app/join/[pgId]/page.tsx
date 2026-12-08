'use client';

import { useState, useEffect, use, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, MapPin, Star, BedDouble, Users, UtensilsCrossed, Shirt, Car, Dumbbell, Camera, Zap, Thermometer, BookOpen, Archive, Sparkles, Tv, Refrigerator, Wifi, Snowflake,
  Phone, Mail, User, Shield, Check, Loader2, AlertCircle, Send, QrCode, LogIn, UserPlus, CalendarDays, KeyRound, IndianRupee,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import type { User } from '@/lib/types';

interface RoomData { id: string; roomCode: string; roomType: string; floor: number; beds: BedData[]; }
interface BedData { id: string; bedNumber: number; status: string; price: number | null; }
interface PGData {
  id: string; ownerId: string; name: string; description: string | null; address: string; city: string;
  gender: string | null; price: number; securityDeposit: number; rating: number; totalReviews: number;
  totalBeds: number; availableBeds: number; amenitiesList: string[]; imagesList: string[]; rooms: RoomData[];
}

const AMENITY_ICONS: Record<string, React.ElementType> = { wifi: Wifi, ac: Snowflake, food: UtensilsCrossed, laundry: Shirt, parking: Car, gym: Dumbbell, cctv: Camera, power_backup: Zap, water_heater: Thermometer, study_table: BookOpen, wardrobe: Archive, housekeeping: Sparkles, tv: Tv, refrigerator: Refrigerator };

type JoinResponse = {
  success: boolean;
  error?: string;
  code?: string;
  data?: {
    user: Record<string, unknown> & { id: string; name?: string; email?: string | null; phone?: string | null; role?: string; avatar?: string | null; gender?: string | null; city?: string | null; occupation?: string | null; bio?: string | null; };
    token: string | null;
    isNewAccount: boolean;
    booking: { id: string; pgName: string; bedNumber: number | null; checkInDate: string; status: string };
  };
};

export default function JoinPGPage({ params }: { params: Promise<{ pgId: string }> }) {
  const { pgId } = use(params);
  const [pg, setPg] = useState<PGData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Session (persisted store — shared with the main app on this origin)
  const [storeReady, setStoreReady] = useState(false);
  const isLoggedIn = useAppStore((s) => s.isLoggedIn);
  const currentUser = useAppStore((s) => s.currentUser);

  // Join form state
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [checkInDate, setCheckInDate] = useState(() => new Date().toISOString().split('T')[0]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState<JoinResponse['data'] | null>(null);

  // Rehydrate the persisted session (skipHydration store — manual, like page.tsx)
  useEffect(() => {
    try { useAppStore.persist.rehydrate(); } catch { /* noop */ }
    const t = setTimeout(() => setStoreReady(true), 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const fetchPG = async () => {
      try {
        const res = await fetch(`/api/qr/${pgId}`);
        if (!res.ok) throw new Error('PG not found');
        const json = await res.json();
        if (!json.success || !json.data) throw new Error('PG not found');
        setPg(json.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load PG details');
      } finally {
        setLoading(false);
      }
    };
    fetchPG();
  }, [pgId]);

  const roomsWithBeds = useMemo(
    () => (pg?.rooms || []).filter((r) => r.beds?.some((b) => b.status === 'AVAILABLE')),
    [pg]
  );
  const selectedRoom = roomsWithBeds.find((r) => r.id === selectedRoomId);
  const availableBeds = selectedRoom?.beds?.filter((b) => b.status === 'AVAILABLE') || [];

  const isProfileMode = storeReady && isLoggedIn && !!currentUser;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!pg) {
      setFormError('PG details not loaded. Please try again.');
      return;
    }

    setSubmitting(true);
    try {
      let payload: Record<string, unknown>;

      if (isProfileMode) {
        // Already logged in — their profile is used as-is
        payload = { pgId, bedId: selectedBedId || undefined, roomId: selectedRoomId || undefined, checkInDate };
      } else if (mode === 'signup') {
        if (!name.trim() || !phone.trim()) {
          setFormError('Name and phone number are required');
          setSubmitting(false);
          return;
        }
        if (!email.trim()) {
          setFormError('Email is required — it becomes your login');
          setSubmitting(false);
          return;
        }
        if (password.length < 8) {
          setFormError('Create a password with at least 8 characters — you will use it to log in');
          setSubmitting(false);
          return;
        }
        payload = {
          pgId, mode: 'signup',
          name: name.trim(), phone: phone.trim(), email: email.trim(), password,
          bedId: selectedBedId || undefined, roomId: selectedRoomId || undefined, checkInDate,
        };
      } else {
        if (!identifier.trim() || !loginPassword) {
          setFormError('Enter your email / User ID and password to log in');
          setSubmitting(false);
          return;
        }
        payload = {
          pgId, mode: 'login',
          identifier: identifier.trim(), password: loginPassword,
          bedId: selectedBedId || undefined, roomId: selectedRoomId || undefined, checkInDate,
        };
      }

      const res = await authFetch('/api/qr/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json: JoinResponse = await res.json().catch(() => ({ success: false, error: 'Something went wrong' }));

      if (!res.ok || !json.success || !json.data) {
        const code = json.code;
        if (code === 'ACCOUNT_EXISTS') {
          // They already have an account — flip to the login tab with the email prefilled
          setMode('login');
          if (email.trim()) setIdentifier(email.trim());
        }
        if (code === 'BED_TAKEN') {
          setSelectedBedId('');
          // Refresh bed availability in the background
          fetch(`/api/qr/${pgId}`).then((r) => r.json()).then((j) => { if (j?.success) setPg(j.data); }).catch(() => {});
        }
        throw new Error(json.error || 'Could not complete your check-in. Please try again.');
      }

      // Auto-login: the tenant now has a real StayEg account + session
      if (json.data.token && json.data.user) {
        const u = json.data.user;
        useAppStore.getState().login({
          id: u.id,
          name: u.name || '',
          email: u.email || '',
          phone: u.phone || '',
          role: (u.role as User['role']) || 'TENANT',
          avatar: u.avatar || '',
          gender: u.gender || '',
          city: u.city || '',
          occupation: u.occupation || '',
          bio: u.bio || '',
        } as User, json.data.token);
      }
      setSuccess(json.data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Loading ──
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
        <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
          <Skeleton className="h-8 w-48 mx-auto" />
          <Skeleton className="h-[300px] rounded-2xl" />
          <Skeleton className="h-[380px] rounded-2xl" />
        </div>
      </div>
    );
  }

  // ── Invalid QR ──
  if (error || !pg) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center px-4">
        <Card className="max-w-md w-full rounded-2xl border-destructive/20">
          <CardContent className="p-8 text-center">
            <div className="size-16 bg-red-50 dark:bg-red-900/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="size-8 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-foreground">Invalid QR Code</h2>
            <p className="text-muted-foreground mt-2">{error || 'This QR code is invalid or the PG has been removed.'}</p>
            <Button onClick={() => { window.location.href = '/'; }} className="mt-6 bg-gradient-to-r from-brand-deep to-brand-teal text-white">Go to StayEg</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── Success ──
  if (success) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center px-4">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 16 }} className="max-w-md w-full">
          <Card className="rounded-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-brand-deep to-brand-teal p-8 text-center text-white">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15, type: 'spring' }} className="size-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="size-10" />
              </motion.div>
              <h2 className="text-2xl font-bold">You&apos;re checked in!</h2>
              <p className="text-white/85 mt-1 text-sm">Welcome to {success.booking.pgName || pg.name}</p>
            </div>
            <CardContent className="p-6 space-y-4">
              <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2 text-sm">
                {success.booking.bedNumber != null && (
                  <div className="flex justify-between"><span className="text-muted-foreground">Bed</span><span className="font-semibold text-foreground">#{success.booking.bedNumber}</span></div>
                )}
                <div className="flex justify-between"><span className="text-muted-foreground">Move-in</span><span className="font-semibold text-foreground">{new Date(success.booking.checkInDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  {success.booking.status === 'PENDING' ? (
                    <Badge className="bg-amber-100 text-amber-700 border-0">Waiting for owner approval</Badge>
                  ) : (
                    <Badge className="bg-green-100 text-green-700 border-0">Confirmed</Badge>
                  )}
                </div>
              </div>
              {success.booking.status === 'PENDING' ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-center">
                  <p className="text-sm font-medium text-amber-900">The PG owner will approve your request shortly</p>
                  <p className="text-xs text-amber-700/80 mt-0.5">You will get a notification the moment it is approved. Remember your login{success.isNewAccount ? ' — your account was just created' : ''}!</p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground text-center">
                  The PG owner can see your check-in instantly in their StayEg dashboard. Remember your login{success.isNewAccount ? ' — your account was just created' : ''}!
                </p>
              )}
              <Button
                onClick={() => { window.location.href = '/?view=TENANT_MY_STAY'; }}
                className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl font-semibold"
              >
                <Building2 className="size-4 mr-2" />Open my StayEg app
              </Button>
              <Button variant="outline" onClick={() => { window.location.href = '/'; }} className="w-full rounded-xl">
                Explore more PGs
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ── Join form ──
  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-6 pb-24">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-brand-teal/10 text-brand-teal px-4 py-1.5 rounded-full text-xs font-medium">
            <QrCode className="size-3.5" />StayEg Smart Check-in
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Join {pg.name}</h1>
          <div className="flex items-center justify-center gap-1.5 text-muted-foreground text-sm">
            <MapPin className="size-3.5" />{pg.address}, {pg.city}
          </div>
        </div>

        {/* PG Info Card */}
        <Card className="rounded-2xl overflow-hidden border-border">
          {pg.imagesList?.length > 0 && (
            <div className="h-48 sm:h-56 bg-muted overflow-hidden">
              <img src={pg.imagesList[0]} alt={pg.name} className="w-full h-full object-cover" />
            </div>
          )}
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">{pg.name}</h2>
                {pg.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{pg.description}</p>}
              </div>
              <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-full shrink-0">
                <Star className="size-3.5 text-amber-500 fill-amber-500" />
                <span className="text-sm font-semibold text-amber-700 dark:text-amber-400">{pg.rating || 'New'}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <Shield className="size-4 text-brand-teal mx-auto" />
                <p className="text-base font-bold text-foreground mt-1">₹{(pg.price || 0).toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-muted-foreground">per month</p>
              </div>
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <BedDouble className="size-4 text-emerald-500 mx-auto" />
                <p className="text-base font-bold text-foreground mt-1">{pg.availableBeds}</p>
                <p className="text-[10px] text-muted-foreground">beds available</p>
              </div>
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <IndianRupee className="size-4 text-amber-500 mx-auto" />
                <p className="text-base font-bold text-foreground mt-1">₹{(pg.securityDeposit || 0).toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-muted-foreground">deposit</p>
              </div>
            </div>

            {pg.amenitiesList?.length > 0 && (
              <>
                <Separator />
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Amenities</p>
                  <div className="flex flex-wrap gap-2">
                    {pg.amenitiesList.map((amenity) => {
                      const Icon = AMENITY_ICONS[amenity] || Zap;
                      return (
                        <Badge key={amenity} variant="secondary" className="gap-1.5 px-3 py-1 rounded-full text-xs font-normal capitalize">
                          <Icon className="size-3" />{amenity.replace(/_/g, ' ')}
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {pg.gender && (
              <Badge variant="outline" className={`px-3 py-1 rounded-full text-xs ${pg.gender === 'MALE' ? 'border-sky-200 text-sky-600 bg-sky-50 dark:bg-sky-900/20' : pg.gender === 'FEMALE' ? 'border-pink-200 text-pink-600 bg-pink-50 dark:bg-pink-900/20' : 'border-purple-200 text-purple-600 bg-purple-50 dark:bg-purple-900/20'}`}>
                <Users className="size-3 mr-1" />{pg.gender === 'MALE' ? 'Boys PG' : pg.gender === 'FEMALE' ? 'Girls PG' : 'Co-living'}
              </Badge>
            )}
          </CardContent>
        </Card>

        {/* Join Form */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="rounded-2xl">
            <CardContent className="p-5 sm:p-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                {formError && (
                  <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2.5">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" /><span>{formError}</span>
                  </div>
                )}

                {/* ── Identity ── */}
                {isProfileMode ? (
                  <div className="space-y-1.5">
                    <p className="text-sm font-semibold text-foreground">Your profile</p>
                    <div className="flex items-center gap-3 rounded-xl border border-brand-teal/25 bg-brand-teal/5 p-3.5">
                      <div className="size-10 rounded-full bg-gradient-to-br from-brand-deep to-brand-teal text-white flex items-center justify-center font-bold shrink-0">
                        {(currentUser?.name || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground text-sm truncate">{currentUser?.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{currentUser?.email || currentUser?.phone || 'StayEg member'}</p>
                      </div>
                      <Badge className="ml-auto shrink-0 bg-brand-teal/10 text-brand-teal border-0">Logged in</Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground">You are joining with your existing StayEg profile — no new account needed.</p>
                  </div>
                ) : (
                  <Tabs value={mode} onValueChange={(v) => { setMode(v as 'signup' | 'login'); setFormError(''); }}>
                    <TabsList className="grid grid-cols-2 w-full h-11 rounded-xl">
                      <TabsTrigger value="signup" className="gap-1.5 rounded-lg data-[state=active]:bg-background"><UserPlus className="size-4" />New here</TabsTrigger>
                      <TabsTrigger value="login" className="gap-1.5 rounded-lg data-[state=active]:bg-background"><LogIn className="size-4" />I have an account</TabsTrigger>
                    </TabsList>

                    <TabsContent value="signup" className="mt-4 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label htmlFor="name">Full Name <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="name" placeholder="Enter your full name" value={name} onChange={(e) => setName(e.target.value)} className="pl-10" />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="phone">Phone Number <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="phone" type="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} className="pl-10" />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="email">Email <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="email" type="email" placeholder="you@email.com" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-10" />
                          </div>
                        </div>
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label htmlFor="password">Create Password <span className="text-red-500">*</span></Label>
                          <div className="relative">
                            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="password" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-10" autoComplete="new-password" />
                          </div>
                          <p className="text-[11px] text-muted-foreground">This creates your StayEg login — use it next time to find your profile instantly.</p>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="login" className="mt-4 space-y-4">
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="identifier">Email or User ID</Label>
                          <div className="relative">
                            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="identifier" placeholder="you@email.com or youruserid" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="pl-10" />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="login-password">Password</Label>
                          <div className="relative">
                            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                            <Input id="login-password" type="password" placeholder="Your StayEg password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} className="pl-10" autoComplete="current-password" />
                          </div>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Already a member? Log in and your profile is filled in automatically.</p>
                      </div>
                    </TabsContent>
                  </Tabs>
                )}

                <Separator />

                {/* ── Stay details ── */}
                <div className="space-y-4">
                  <p className="text-sm font-semibold text-foreground">Stay details</p>
                  {pg.availableBeds === 0 ? (
                    <div className="flex items-start gap-2 text-sm text-amber-700 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2.5">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>This PG is currently full — all beds are taken. Please contact the owner or explore other PGs on StayEg.</span>
                    </div>
                  ) : roomsWithBeds.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <Label>Room</Label>
                        <Select value={selectedRoomId} onValueChange={(v) => { setSelectedRoomId(v); setSelectedBedId(''); }}>
                          <SelectTrigger><SelectValue placeholder="Choose a room" /></SelectTrigger>
                          <SelectContent>
                            {roomsWithBeds.map((room) => (
                              <SelectItem key={room.id} value={room.id}>
                                {room.roomCode} ({room.roomType}) — {room.beds.filter((b) => b.status === 'AVAILABLE').length} free
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label>Bed</Label>
                        <Select value={selectedBedId} onValueChange={setSelectedBedId} disabled={!selectedRoomId}>
                          <SelectTrigger><SelectValue placeholder={selectedRoomId ? 'Choose a bed' : 'Select a room first'} /></SelectTrigger>
                          <SelectContent>
                            {availableBeds.map((bed) => (
                              <SelectItem key={bed.id} value={bed.id}>
                                Bed #{bed.bedNumber}{bed.price ? ` — ₹${Number(bed.price).toLocaleString('en-IN')}/mo` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground rounded-lg bg-muted/50 px-3 py-2.5">
                      No beds are open for self-selection right now — the owner will assign your bed at move-in.
                    </p>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="checkin">Move-in Date</Label>
                    <div className="relative sm:max-w-xs">
                      <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
                      <Input id="checkin" type="date" value={checkInDate} min={new Date().toISOString().split('T')[0]} onChange={(e) => setCheckInDate(e.target.value)} className="pl-10" />
                    </div>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={submitting || pg.availableBeds === 0}
                  className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-12 text-base font-semibold shadow-lg"
                >
                  {submitting ? <Loader2 className="size-5 mr-2 animate-spin" /> : <Send className="size-5 mr-2" />}
                  {submitting
                    ? 'Checking you in...'
                    : isProfileMode
                      ? 'Confirm & Join this PG'
                      : mode === 'signup'
                        ? 'Create my account & Join'
                        : 'Log in & Join this PG'}
                </Button>

                <p className="text-[10px] text-center text-muted-foreground">
                  Your check-in is saved to the PG owner&apos;s StayEg dashboard instantly. By joining you accept the PG house rules.
                </p>
              </form>
            </CardContent>
          </Card>
        </motion.div>

        {/* Footer */}
        <div className="text-center py-4">
          <p className="text-xs text-muted-foreground">Powered by <span className="font-semibold text-foreground">Stay<span className="text-brand-teal">Eg</span></span> — India&apos;s Smart PG Ecosystem</p>
        </div>
      </div>
    </div>
  );
}
