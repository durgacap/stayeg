'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  UserIcon, Mail, Phone, MapPin, Edit3, Save, X, Building2, Shield, CreditCard, QrCode, Crown, Bell, BellOff, CheckCircle2, Clock, XCircle, AlertCircle, ChevronRight, FileText, Eye, UserPlus, Briefcase, Calendar, ShieldCheck, TrendingUp,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { useAppStore } from '@/store/use-app-store';
import { PRICING_PLANS, CITIES } from '@/lib/constants';
import type { KYCStatus, PGOwnerProfile, User } from '@/lib/types';

// ── KYC status config ──
const KYC_CONFIG: Record<KYCStatus, { label: string; icon: React.ReactNode; color: string; progress: number }> = {
  NOT_STARTED: { label: 'Not Started', icon: <AlertCircle className="size-4" />, color: 'text-muted-foreground', progress: 0 },
  PENDING: { label: 'Under Review', icon: <Clock className="size-4" />, color: 'text-yellow-600 dark:text-yellow-400', progress: 50 },
  VERIFIED: { label: 'Verified', icon: <CheckCircle2 className="size-4" />, color: 'text-green-600 dark:text-green-400', progress: 100 },
  REJECTED: { label: 'Rejected', icon: <XCircle className="size-4" />, color: 'text-red-600 dark:text-red-400', progress: 25 },
};

const OWNER_TYPES = [
  { value: 'INDIVIDUAL', label: 'Individual Owner', desc: 'Single person owning PG(s)' },
  { value: 'PARTNERSHIP', label: 'Partnership', desc: 'Co-owned by 2 or more partners' },
  { value: 'COMPANY', label: 'Company / LLP', desc: 'Registered business entity' },
  { value: 'TRUST', label: 'Trust / NGO', desc: 'Charitable or institutional trust' },
];

const ID_PROOF_TYPES = [
  { value: 'AADHAAR', label: 'Aadhaar Card' },
  { value: 'PAN', label: 'PAN Card' },
  { value: 'DRIVING_LICENSE', label: 'Driving License' },
  { value: 'PASSPORT', label: 'Passport' },
];

// ── Profile completion calculator ──
function calcCompletion(user: User | null, profile: PGOwnerProfile | null): number {
  if (!user || !profile) return 0;
  let filled = 0;
  let total = 14;
  if (user.name) filled++;
  if (user.email) filled++;
  if (user.phone) filled++;
  if (user.gender) filled++;
  if (user.city) filled++;
  if (user.bio) filled++;
  if (user.businessName) filled++;
  if (user.gstNumber) filled++;
  if (user.panNumber) filled++;
  if (profile.ownerType) filled++;
  if (profile.yearsOfExperience > 0) filled++;
  if (profile.emergencyContact) filled++;
  if (profile.emergencyPhone) filled++;
  if (profile.preferredAreas) filled++;
  return Math.round((filled / total) * 100);
}

export default function OwnerProfile() {
  const { currentUser, setCurrentUser, setCurrentView, showToast } = useAppStore();
  const [ownerProfile, setOwnerProfile] = useState<PGOwnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileExists, setProfileExists] = useState(false);

  // Edit states
  const [isEditingPersonal, setIsEditingPersonal] = useState(false);
  const [isEditingBusiness, setIsEditingBusiness] = useState(false);
  const [isEditingPGDetails, setIsEditingPGDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form states — personal
  const [personalForm, setPersonalForm] = useState({ name: '', email: '', phone: '', gender: '', city: '', bio: '' });
  // Form states — business
  const [businessForm, setBusinessForm] = useState({ businessName: '', gstNumber: '', panNumber: '', bankAccount: '' });
  // Form states — PG details
  const [pgForm, setPgForm] = useState({
    ownerType: 'INDIVIDUAL' as PGOwnerProfile['ownerType'],
    yearsOfExperience: 0,
    totalPGs: 0,
    preferredAreas: '',
    emergencyContact: '',
    emergencyPhone: '',
    idProofType: 'AADHAAR' as PGOwnerProfile['idProofType'],
    idProofNumber: '',
  });
  const [notifications, setNotifications] = useState<Record<string, boolean>>({ email: true, sms: true, push: true, rentReminders: true });
  const [localKycStatus, setLocalKycStatus] = useState<KYCStatus | null>(null);

  // ── Handle notification toggle with localStorage persistence ──
  const handleNotificationChange = useCallback((key: string, checked: boolean) => {
    setNotifications((prev) => {
      const updated = { ...prev, [key]: checked };
      try { localStorage.setItem('ownerNotificationPrefs', JSON.stringify(updated)); } catch { /* ignore */ }
      return updated;
    });
    showToast('Preferences updated');
  }, [showToast]);

  // ── Handle KYC verification start ──
  const handleStartKYC = useCallback(() => {
    const newStatus: KYCStatus = 'PENDING';
    setLocalKycStatus(newStatus);
    try { localStorage.setItem('ownerKycStatus', newStatus); } catch { /* ignore */ }
    showToast('KYC verification request submitted successfully!');
  }, [showToast]);

  // ── Load profile data from currentUser + API ──
  const loadProfile = useCallback(async () => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    try {
      // Fetch PG owner profile
      const res = await fetch(`/api/pg-owner-profile?userId=${currentUser.id}`);
      if (res.ok) {
        const json = await res.json();
        const data = json.data as PGOwnerProfile | null;
        if (data) {
          setOwnerProfile(data);
          setProfileExists(true);
          setPgForm({
            ownerType: data.ownerType || 'INDIVIDUAL',
            yearsOfExperience: data.yearsOfExperience || 0,
            totalPGs: data.totalPGs || 0,
            preferredAreas: data.preferredAreas || '',
            emergencyContact: data.emergencyContact || '',
            emergencyPhone: data.emergencyPhone || '',
            idProofType: data.idProofType || 'AADHAAR',
            idProofNumber: data.idProofNumber || '',
          });
        } else {
          setProfileExists(false);
        }
      }
      // Populate personal & business forms from currentUser
      setPersonalForm({
        name: currentUser.name || '',
        email: currentUser.email || '',
        phone: currentUser.phone || '',
        gender: currentUser.gender || '',
        city: currentUser.city || '',
        bio: currentUser.bio || '',
      });
      setBusinessForm({
        businessName: currentUser.businessName || '',
        gstNumber: currentUser.gstNumber || '',
        panNumber: currentUser.panNumber || '',
        bankAccount: (currentUser as unknown as Record<string, unknown>).bankAccount as string || '',
      });
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  // ── Load notification preferences from localStorage ──
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ownerNotificationPrefs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed === 'object') setNotifications(parsed);
      }
    } catch { /* ignore */ }
  }, []);

  // ── Load KYC status from localStorage ──
  useEffect(() => {
    try {
      const saved = localStorage.getItem('ownerKycStatus');
      if (saved && ['NOT_STARTED', 'PENDING', 'VERIFIED', 'REJECTED'].includes(saved)) {
        setLocalKycStatus(saved as KYCStatus);
      }
    } catch { /* ignore */ }
  }, []);

  // ── Save personal info → PUT /api/auth ──
  const handleSavePersonal = async () => {
    if (!currentUser?.id) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentUser.id, ...personalForm }),
      });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (json.data) {
        setCurrentUser({ ...currentUser, ...personalForm });
      }
      showToast('Personal info updated!');
      setIsEditingPersonal(false);
    } catch {
      showToast('Failed to update personal info');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Save business details → PUT /api/auth ──
  const handleSaveBusiness = async () => {
    if (!currentUser?.id) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentUser.id, ...businessForm }),
      });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (json.data) {
        setCurrentUser({ ...currentUser, ...businessForm });
      }
      showToast('Business details updated!');
      setIsEditingBusiness(false);
    } catch {
      showToast('Failed to update business details');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Save PG details → POST or PUT /api/pg-owner-profile ──
  const handleSavePGDetails = async () => {
    if (!currentUser?.id) return;
    setSubmitting(true);
    try {
      const payload = { userId: currentUser.id, ...pgForm, profileCompleted: true };
      const method = profileExists ? 'PUT' : 'POST';
      const res = await fetch('/api/pg-owner-profile', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      const json = await res.json();
      if (json.data) {
        setOwnerProfile(json.data);
        setProfileExists(true);
      }
      showToast('PG details saved!');
      setIsEditingPGDetails(false);
    } catch {
      showToast('Failed to save PG details');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Completion calculation ──
  const completion = calcCompletion(currentUser, ownerProfile);
  const completionLabel = completion < 30 ? 'Just started' : completion < 60 ? 'In progress' : completion < 90 ? 'Almost there' : 'Complete';

  // ── Derived data ──
  // Use localStorage kycStatus if set (for PENDING state after user initiated verification)
  const kycStatus = localKycStatus || currentUser?.kycStatus || 'NOT_STARTED';
  const kycConfig = KYC_CONFIG[kycStatus];
  const aadhaarStatus = (currentUser?.aadhaarNumber ? 'VERIFIED' : 'NOT_STARTED') as KYCStatus;
  const panStatus = (currentUser?.panNumber ? 'VERIFIED' : 'NOT_STARTED') as KYCStatus;
  const currentPlan = PRICING_PLANS[0];
  const kycProgress = ([aadhaarStatus, panStatus].filter((s) => s === 'VERIFIED').length / 2) * 100;

  // ── Loading skeleton ──
  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <Skeleton className="h-40 w-full rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  // ── No user guard ──
  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <UserIcon className="size-12 text-muted-foreground" />
        <p className="text-muted-foreground">Please log in to view your profile.</p>
        <Button onClick={() => setCurrentView('LOGIN')}>Go to Login</Button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Owner Profile</h1>
          <p className="text-muted-foreground mt-1">Manage your personal info, business details & PG information</p>
        </div>
        <Badge variant="outline" className="self-start text-brand-teal border-brand-teal/20 bg-brand-teal/10 px-3 py-1.5">
          <Building2 className="size-3.5 mr-1.5" />PG Owner Account
        </Badge>
      </div>

      {/* Profile Completion Bar */}
      {profileExists && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="rounded-xl border-brand-teal/20 bg-gradient-to-r from-brand-teal/5 to-brand-deep/5">
            <CardContent className="py-4 px-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-foreground flex items-center gap-2">
                  <TrendingUp className="size-4 text-brand-teal" />Profile Completion
                </span>
                <span className="text-sm font-bold text-brand-teal">{completion}% — {completionLabel}</span>
              </div>
              <Progress value={completion} className="h-2.5" />
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* Profile Header Card */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="overflow-hidden rounded-xl">
          <div className="h-24 bg-gradient-to-r from-brand-deep to-brand-teal relative">
            <div className="absolute -bottom-10 left-6">
              <div className="relative">
                <Avatar className="size-20 ring-4 ring-card shadow-lg">
                  <AvatarImage src={currentUser?.avatar} alt={currentUser?.name} />
                  <AvatarFallback className="bg-brand-teal/15 text-brand-teal text-2xl font-bold">
                    {currentUser?.name?.charAt(0).toUpperCase() || 'O'}
                  </AvatarFallback>
                </Avatar>
              </div>
            </div>
          </div>
          <CardContent className="pt-14 pb-6 px-6">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-foreground">{currentUser?.name || 'Owner'}</h2>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1"><Mail className="size-3.5" />{currentUser?.email || 'N/A'}</span>
                  <span className="flex items-center gap-1"><Phone className="size-3.5" />{currentUser?.phone || 'N/A'}</span>
                  {currentUser?.city && <span className="flex items-center gap-1"><MapPin className="size-3.5" />{currentUser.city}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {currentUser?.isVerified && (
                  <Badge className="bg-emerald-50 text-emerald-600 border-emerald-200 px-2.5 py-0.5 text-xs font-medium rounded-full">
                    <CheckCircle2 className="size-3 mr-1" />Verified
                  </Badge>
                )}
                {ownerProfile?.profileCompleted && (
                  <Badge className="bg-blue-50 text-blue-600 border-blue-200 px-2.5 py-0.5 text-xs font-medium rounded-full">
                    <ShieldCheck className="size-3 mr-1" />Profile Complete
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ── CREATE PROFILE SECTION (shown when no profile exists) ── */}
      <AnimatePresence>
        {!profileExists && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
            <Card className="rounded-xl border-2 border-dashed border-brand-teal/40 bg-brand-teal/5">
              <CardHeader className="text-center pb-2">
                <div className="mx-auto mb-3 bg-brand-teal/10 p-3 rounded-full w-fit">
                  <UserPlus className="size-8 text-brand-teal" />
                </div>
                <CardTitle className="text-xl font-bold">Complete Your PG Owner Profile</CardTitle>
                <CardDescription>
                  Tell us about yourself and your PG business. This helps tenants trust your listings and improves your visibility on StayEg.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 pt-4">
                {/* Owner Type */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Owner Type *</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {OWNER_TYPES.map((ot) => (
                      <button
                        key={ot.value}
                        type="button"
                        onClick={() => setPgForm((p) => ({ ...p, ownerType: ot.value as PGOwnerProfile['ownerType'] }))}
                        className={`flex flex-col items-start p-4 rounded-xl border-2 text-left transition-all ${
                          pgForm.ownerType === ot.value
                            ? 'border-brand-teal bg-brand-teal/10 shadow-sm'
                            : 'border-border hover:border-brand-teal/40 bg-card'
                        }`}
                      >
                        <span className="font-medium text-sm text-foreground">{ot.label}</span>
                        <span className="text-xs text-muted-foreground mt-0.5">{ot.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Experience & PG Count */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <Calendar className="size-3.5 text-brand-teal" />Years of Experience *
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={50}
                      placeholder="e.g. 3"
                      value={pgForm.yearsOfExperience || ''}
                      onChange={(e) => setPgForm((p) => ({ ...p, yearsOfExperience: parseInt(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <Building2 className="size-3.5 text-brand-teal" />Total PGs Owned *
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="e.g. 2"
                      value={pgForm.totalPGs || ''}
                      onChange={(e) => setPgForm((p) => ({ ...p, totalPGs: parseInt(e.target.value) || 0 }))}
                    />
                  </div>
                </div>

                {/* Preferred Areas */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-brand-teal" />Preferred Areas / Cities
                  </Label>
                  <Input
                    placeholder="e.g. Koramangala, HSR Layout, Indiranagar"
                    value={pgForm.preferredAreas}
                    onChange={(e) => setPgForm((p) => ({ ...p, preferredAreas: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">Separate multiple areas with commas</p>
                </div>

                {/* Emergency Contact */}
                <div className="space-y-1">
                  <Label className="text-sm font-medium flex items-center gap-1.5">
                    <Phone className="size-3.5 text-red-500" />Emergency Contact
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      placeholder="Contact person name"
                      value={pgForm.emergencyContact}
                      onChange={(e) => setPgForm((p) => ({ ...p, emergencyContact: e.target.value }))}
                    />
                    <Input
                      placeholder="Contact phone number"
                      value={pgForm.emergencyPhone}
                      onChange={(e) => setPgForm((p) => ({ ...p, emergencyPhone: e.target.value }))}
                    />
                  </div>
                </div>

                {/* ID Proof */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">ID Proof Type</Label>
                    <Select
                      value={pgForm.idProofType}
                      onValueChange={(v) => setPgForm((p) => ({ ...p, idProofType: v as PGOwnerProfile['idProofType'] }))}
                    >
                      <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        {ID_PROOF_TYPES.map((t) => (
                          <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">ID Proof Number</Label>
                    <Input
                      placeholder="Enter ID number"
                      value={pgForm.idProofNumber}
                      onChange={(e) => setPgForm((p) => ({ ...p, idProofNumber: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Submit */}
                <div className="flex justify-end gap-3 pt-2">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentView('OWNER_DASHBOARD')}
                    className="rounded-xl"
                  >
                    Skip for now
                  </Button>
                  <Button
                    onClick={handleSavePGDetails}
                    disabled={submitting || pgForm.yearsOfExperience === 0}
                    className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl px-6"
                  >
                    {submitting ? 'Saving...' : 'Create Profile'}
                    {!submitting && <CheckCircle2 className="size-4 ml-2" />}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── PERSONAL INFORMATION ── */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="rounded-xl">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <UserIcon className="size-4 text-brand-teal" />Personal Information
              </CardTitle>
              {!isEditingPersonal ? (
                <Button variant="ghost" size="sm" onClick={() => setIsEditingPersonal(true)} className="text-brand-teal hover:text-brand-deep">
                  <Edit3 className="size-3.5 mr-1.5" />Edit
                </Button>
              ) : (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={handleSavePersonal} disabled={submitting} className="text-green-600 hover:text-green-700">
                    <Save className="size-3.5 mr-1.5" />Save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setIsEditingPersonal(false)}>
                    <X className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isEditingPersonal ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input value={personalForm.name} onChange={(e) => setPersonalForm((p) => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input type="email" value={personalForm.email} onChange={(e) => setPersonalForm((p) => ({ ...p, email: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Phone</Label>
                  <Input value={personalForm.phone} onChange={(e) => setPersonalForm((p) => ({ ...p, phone: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Gender</Label>
                  <Select value={personalForm.gender} onValueChange={(v) => setPersonalForm((p) => ({ ...p, gender: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Male">Male</SelectItem>
                      <SelectItem value="Female">Female</SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>City</Label>
                  <Select value={personalForm.city} onValueChange={(v) => setPersonalForm((p) => ({ ...p, city: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                    <SelectContent>
                      {CITIES.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Bio</Label>
                  <Textarea value={personalForm.bio} onChange={(e) => setPersonalForm((p) => ({ ...p, bio: e.target.value }))} rows={3} />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
                {[
                  { label: 'Name', value: currentUser?.name },
                  { label: 'Email', value: currentUser?.email },
                  { label: 'Phone', value: currentUser?.phone },
                  { label: 'Gender', value: currentUser?.gender },
                  { label: 'City', value: currentUser?.city },
                  { label: 'Member Since', value: currentUser?.createdAt ? new Date(currentUser.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : 'N/A' },
                ].map((item, i) => (
                  <div key={i}>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{item.label}</p>
                    <p className="text-sm text-foreground mt-0.5">{item.value || 'Not set'}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── BUSINESS DETAILS ── */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <Card className="rounded-xl">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Briefcase className="size-4 text-brand-teal" />Business Details
              </CardTitle>
              {!isEditingBusiness ? (
                <Button variant="ghost" size="sm" onClick={() => setIsEditingBusiness(true)} className="text-brand-teal hover:text-brand-deep">
                  <Edit3 className="size-3.5 mr-1.5" />Edit
                </Button>
              ) : (
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="sm" onClick={handleSaveBusiness} disabled={submitting} className="text-green-600 hover:text-green-700">
                    <Save className="size-3.5 mr-1.5" />Save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setIsEditingBusiness(false)}>
                    <X className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isEditingBusiness ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2 sm:col-span-2">
                  <Label>Business Name</Label>
                  <Input value={businessForm.businessName} onChange={(e) => setBusinessForm((p) => ({ ...p, businessName: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>GST Number</Label>
                  <Input value={businessForm.gstNumber} onChange={(e) => setBusinessForm((p) => ({ ...p, gstNumber: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>PAN Number</Label>
                  <Input value={businessForm.panNumber} onChange={(e) => setBusinessForm((p) => ({ ...p, panNumber: e.target.value }))} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label>Bank Account</Label>
                  <Input value={businessForm.bankAccount} onChange={(e) => setBusinessForm((p) => ({ ...p, bankAccount: e.target.value }))} />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
                {[
                  { label: 'Business Name', value: businessForm.businessName },
                  { label: 'GST Number', value: businessForm.gstNumber },
                  { label: 'PAN Number', value: businessForm.panNumber },
                  { label: 'Bank Account', value: businessForm.bankAccount ? `XXXX XXXX ${String(businessForm.bankAccount).slice(-4)}` : 'Not set' },
                ].map((item, i) => (
                  <div key={i}>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{item.label}</p>
                    <p className="text-sm text-foreground mt-0.5">{item.value || 'Not set'}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ── PG DETAILS (shown only when profile exists) ── */}
      {profileExists && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Building2 className="size-4 text-brand-teal" />PG Information
                </CardTitle>
                {!isEditingPGDetails ? (
                  <Button variant="ghost" size="sm" onClick={() => setIsEditingPGDetails(true)} className="text-brand-teal hover:text-brand-deep">
                    <Edit3 className="size-3.5 mr-1.5" />Edit
                  </Button>
                ) : (
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={handleSavePGDetails} disabled={submitting} className="text-green-600 hover:text-green-700">
                      <Save className="size-3.5 mr-1.5" />Save
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setIsEditingPGDetails(false)}>
                      <X className="size-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {isEditingPGDetails ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Owner Type</Label>
                    <Select value={pgForm.ownerType} onValueChange={(v) => setPgForm((p) => ({ ...p, ownerType: v as PGOwnerProfile['ownerType'] }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {OWNER_TYPES.map((ot) => (
                          <SelectItem key={ot.value} value={ot.value}>{ot.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Years of Experience</Label>
                    <Input type="number" min={0} value={pgForm.yearsOfExperience || ''} onChange={(e) => setPgForm((p) => ({ ...p, yearsOfExperience: parseInt(e.target.value) || 0 }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Total PGs Owned</Label>
                    <Input type="number" min={0} value={pgForm.totalPGs || ''} onChange={(e) => setPgForm((p) => ({ ...p, totalPGs: parseInt(e.target.value) || 0 }))} />
                  </div>
                  <div className="space-y-2 sm:col-span-2">
                    <Label>Preferred Areas</Label>
                    <Input placeholder="e.g. Koramangala, HSR Layout" value={pgForm.preferredAreas} onChange={(e) => setPgForm((p) => ({ ...p, preferredAreas: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Emergency Contact Name</Label>
                    <Input value={pgForm.emergencyContact} onChange={(e) => setPgForm((p) => ({ ...p, emergencyContact: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Emergency Phone</Label>
                    <Input value={pgForm.emergencyPhone} onChange={(e) => setPgForm((p) => ({ ...p, emergencyPhone: e.target.value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>ID Proof Type</Label>
                    <Select value={pgForm.idProofType} onValueChange={(v) => setPgForm((p) => ({ ...p, idProofType: v as PGOwnerProfile['idProofType'] }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {ID_PROOF_TYPES.map((t) => (
                          <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>ID Proof Number</Label>
                    <Input value={pgForm.idProofNumber} onChange={(e) => setPgForm((p) => ({ ...p, idProofNumber: e.target.value }))} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
                  {[
                    { label: 'Owner Type', value: OWNER_TYPES.find((o) => o.value === pgForm.ownerType)?.label || pgForm.ownerType },
                    { label: 'Experience', value: pgForm.yearsOfExperience ? `${pgForm.yearsOfExperience} year${pgForm.yearsOfExperience > 1 ? 's' : ''}` : 'Not set' },
                    { label: 'Total PGs', value: pgForm.totalPGs || 'Not set' },
                    { label: 'Preferred Areas', value: pgForm.preferredAreas || 'Not set' },
                    { label: 'Emergency Contact', value: pgForm.emergencyContact ? `${pgForm.emergencyContact} (${pgForm.emergencyPhone})` : 'Not set' },
                    { label: 'ID Proof', value: pgForm.idProofNumber ? `${ID_PROOF_TYPES.find((t) => t.value === pgForm.idProofType)?.label}: ${pgForm.idProofNumber.slice(-4).padStart(pgForm.idProofNumber.length, 'X')}` : 'Not set' },
                  ].map((item, i) => (
                    <div key={i}>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{item.label}</p>
                      <p className="text-sm text-foreground mt-0.5">{item.value}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      )}

      {/* ── KYC + Subscription ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <Card className="h-full rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Shield className="size-4 text-brand-teal" />KYC Verification
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Overall Status</span>
                <div className={`flex items-center gap-1.5 ${kycConfig.color}`}>{kycConfig.icon}<span className="text-sm font-medium">{kycConfig.label}</span></div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span>{[aadhaarStatus, panStatus].filter((s) => s === 'VERIFIED').length}/2 verified</span>
                </div>
                <Progress value={kycProgress} className="h-2" />
              </div>
              <Separator />
              {[
                { label: 'Aadhaar Card', info: currentUser?.aadhaarNumber ? `XXXX XXXX ${currentUser.aadhaarNumber.slice(-4)}` : 'Not uploaded', status: aadhaarStatus, icon: FileText },
                { label: 'PAN Card', info: currentUser?.panNumber || 'Not uploaded', status: panStatus, icon: CreditCard },
              ].map((item, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-muted/50">
                  <div className="flex items-center gap-3">
                    <div className="bg-brand-teal/10 p-2 rounded-lg"><item.icon className="size-4 text-brand-teal" /></div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{item.label}</p>
                      <p className="text-xs text-muted-foreground">{item.info}</p>
                    </div>
                  </div>
                  <div className={`flex items-center gap-1.5 text-xs font-medium ${KYC_CONFIG[item.status as KYCStatus].color}`}>
                    {KYC_CONFIG[item.status as KYCStatus].icon}
                    {KYC_CONFIG[item.status as KYCStatus].label}
                  </div>
                </div>
              ))}
              {kycStatus !== 'VERIFIED' && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" className="w-full border-brand-teal/20 text-brand-teal hover:bg-brand-teal/10 rounded-xl h-10">
                      {kycStatus === 'PENDING' ? <><Clock className="size-4 mr-2" />Verification In Progress</> : kycStatus === 'NOT_STARTED' ? <><Eye className="size-4 mr-2" />Start KYC Verification</> : <><Eye className="size-4 mr-2" />View KYC Status</>}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>KYC Verification</AlertDialogTitle>
                      <AlertDialogDescription>
                        {kycStatus === 'NOT_STARTED'
                          ? 'KYC verification request will be submitted. Our team will review your documents within 48 hours.'
                          : kycStatus === 'PENDING'
                            ? 'Your KYC verification is currently under review. Our team will process it within 48 hours. You will be notified once the review is complete.'
                            : `Your KYC verification was ${kycStatus === 'REJECTED' ? 'rejected. Please re-submit with updated documents.' : 'submitted.'}`}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      {kycStatus !== 'PENDING' && (
                        <AlertDialogAction onClick={handleStartKYC}>
                          Submit Verification
                        </AlertDialogAction>
                      )}
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
          <Card className="h-full rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Crown className="size-4 text-brand-sage" />Subscription Plan
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 rounded-xl border border-brand-teal/20 bg-gradient-to-br from-brand-teal/5 to-brand-deep/5">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="font-bold text-foreground">{currentPlan.name}</h3>
                    <p className="text-sm text-muted-foreground">{currentPlan.duration}</p>
                  </div>
                  {currentPlan.badge && <Badge className="bg-brand-teal text-white hover:bg-brand-teal/90 text-xs px-2.5 py-0.5 font-medium rounded-full">{currentPlan.badge}</Badge>}
                </div>
                <div className="flex items-baseline gap-1 mb-4">
                  <span className="text-3xl font-bold text-brand-teal">₹{currentPlan.price.toLocaleString('en-IN')}</span>
                  <span className="text-sm text-muted-foreground">/ {currentPlan.duration.toLowerCase()}</span>
                </div>
                <ul className="space-y-1.5">
                  {currentPlan.features.slice(0, 5).map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <CheckCircle2 className="size-3.5 text-green-500 mt-0.5 shrink-0" />{f}
                    </li>
                  ))}
                </ul>
              </div>
              <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-10" onClick={() => setCurrentView('OWNER_PRICING')}>
                View All Plans<ChevronRight className="size-4 ml-1" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* ── QR Code + Notifications ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
          <Card className="h-full rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <QrCode className="size-4 text-brand-teal" />QR Code Entry
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">Generate QR codes for your PGs so tenants can scan and get details instantly.</p>
              <Button className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-10" onClick={() => setCurrentView('OWNER_QR')}>
                <QrCode className="size-4 mr-2" />Generate QR Codes<ChevronRight className="size-4 ml-1" />
              </Button>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
          <Card className="h-full rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Bell className="size-4 text-brand-teal" />Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'email', label: 'Email Notifications', desc: 'Booking confirmations & updates', icon: Mail },
                { key: 'sms', label: 'SMS Notifications', desc: 'Important alerts via SMS', icon: Phone },
                { key: 'push', label: 'Push Notifications', desc: 'Browser push alerts', icon: BellOff },
                { key: 'rentReminders', label: 'Rent Reminders', desc: 'Monthly rent due reminders', icon: CreditCard },
              ].map((item, i) => (
                <div key={item.key}>
                  <Separator className="mb-4" />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="bg-brand-teal/10 p-2 rounded-lg"><item.icon className="size-4 text-brand-teal" /></div>
                      <div>
                        <p className="text-sm font-medium text-foreground">{item.label}</p>
                        <p className="text-xs text-muted-foreground">{item.desc}</p>
                      </div>
                    </div>
                    <Switch
                      checked={!!notifications[item.key]}
                      onCheckedChange={(checked) => handleNotificationChange(item.key, checked)}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
