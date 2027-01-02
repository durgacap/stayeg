'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, User, Briefcase, Shield, FileText, Phone, MapPin,
  CheckCircle2, ChevronRight, ChevronLeft, Loader2, AlertCircle,
  Clock, XCircle, ArrowRight, LayoutDashboard, Eye, Info, Send,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { CITIES } from '@/lib/constants';
import { AMENITIES_LIST } from '@/lib/constants';
import type { PGSetup, PGSetupStatus } from '@/lib/types';

// ── Constants ──
const OWNER_TYPES = [
  { value: 'INDIVIDUAL', label: 'Individual Owner', desc: 'Single person owning PG(s)' },
  { value: 'PARTNERSHIP', label: 'Partnership', desc: 'Co-owned by 2+ partners' },
  { value: 'COMPANY', label: 'Company / LLP', desc: 'Registered business entity' },
  { value: 'TRUST', label: 'Trust / NGO', desc: 'Charitable or institutional trust' },
];

const ID_PROOF_TYPES = [
  { value: 'AADHAAR', label: 'Aadhaar Card' },
  { value: 'PAN', label: 'PAN Card' },
  { value: 'DRIVING_LICENSE', label: 'Driving License' },
  { value: 'PASSPORT', label: 'Passport' },
];

const STEPS = [
  { id: 1, label: 'Business Info', icon: Briefcase },
  { id: 2, label: 'PG Details', icon: Building2 },
  { id: 3, label: 'Documents', icon: Shield },
  { id: 4, label: 'Review & Submit', icon: CheckCircle2 },
];

// ── Status configs ──
const STATUS_CONFIG: Record<PGSetupStatus, { label: string; icon: React.ReactNode; color: string; bg: string; description: string }> = {
  DRAFT: {
    label: 'Draft',
    icon: <FileText className="size-5" />,
    color: 'text-gray-600 dark:text-gray-400',
    bg: 'bg-gray-50 dark:bg-gray-900/20 border-gray-200 dark:border-gray-800',
    description: 'Your PG setup application is in draft mode. Complete and submit when ready.',
  },
  PENDING: {
    label: 'Under Review',
    icon: <Clock className="size-5" />,
    color: 'text-yellow-600 dark:text-yellow-400',
    bg: 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800',
    description: 'Your business profile is being reviewed by our team (usually 24-48 hours). Your account is fully active in the meantime — you can add rooms, beds and photos, and prepare your listings right now.',
  },
  SUBMITTED: {
    label: 'Submitted',
    icon: <Send className="size-5" />,
    color: 'text-blue-600 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800',
    description: 'Your application has been submitted and is awaiting review.',
  },
  APPROVED: {
    label: 'Approved',
    icon: <CheckCircle2 className="size-5" />,
    color: 'text-green-600 dark:text-green-400',
    bg: 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800',
    description: 'Your PG setup has been approved! You can now start posting beds and managing your properties.',
  },
  REJECTED: {
    label: 'Rejected',
    icon: <XCircle className="size-5" />,
    color: 'text-red-600 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800',
    description: 'Your application was not approved. Please review the feedback and resubmit.',
  },
};

// ── Initial form state ──
const initialForm = {
  ownerType: 'INDIVIDUAL' as PGSetup['ownerType'],
  businessName: '',
  businessAddress: '',
  businessCity: 'Bangalore',
  gstNumber: '',
  panNumber: '',
  yearsOfExperience: 0,
  totalPGs: 0,
  preferredAreas: '',
  pgDescription: '',
  amenities: [] as string[],
  emergencyContact: '',
  emergencyPhone: '',
  idProofType: 'AADHAAR' as PGSetup['idProofType'],
  idProofNumber: '',
};

// ── Step validators ──
function validateStep(step: number, form: typeof initialForm): string | null {
  switch (step) {
    case 1:
      if (!form.businessName.trim()) return 'Business name is required';
      if (!form.businessAddress.trim()) return 'Business address is required';
      if (!form.businessCity) return 'City is required';
      return null;
    case 2:
      if (form.yearsOfExperience < 0) return 'Years of experience cannot be negative';
      if (form.totalPGs < 0) return 'Total PGs cannot be negative';
      return null;
    case 3:
      if (!form.emergencyContact.trim()) return 'Emergency contact name is required';
      if (!form.emergencyPhone.trim()) return 'Emergency phone number is required';
      if (!form.idProofNumber.trim()) return 'ID proof number is required';
      return null;
    default:
      return null;
  }
}

export default function PGSetupPage() {
  const { currentUser, setCurrentView, showToast, setPGSetupApproved } = useAppStore();
  const [setupData, setSetupData] = useState<PGSetup | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentStep, setCurrentStep] = useState(1);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resubmitting, setResubmitting] = useState(false);

  // ── Load existing setup ──
  const loadSetup = useCallback(async () => {
    if (!currentUser?.id) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch(`/api/pg-setup?userId=${currentUser.id}`);
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setSetupData(json.data);
          // Pre-fill form from existing data if resubmitting
          if (json.data.status === 'REJECTED') {
            setForm({
              ownerType: json.data.ownerType || 'INDIVIDUAL',
              businessName: json.data.businessName || '',
              businessAddress: json.data.businessAddress || '',
              businessCity: json.data.businessCity || 'Bangalore',
              gstNumber: json.data.gstNumber || '',
              panNumber: json.data.panNumber || '',
              yearsOfExperience: json.data.yearsOfExperience || 0,
              totalPGs: json.data.totalPGs || 0,
              preferredAreas: json.data.preferredAreas || '',
              pgDescription: json.data.pgDescription || '',
              amenities: typeof json.data.amenities === 'string' ? json.data.amenities.split(',').filter(Boolean) : [],
              emergencyContact: json.data.emergencyContact || '',
              emergencyPhone: json.data.emergencyPhone || '',
              idProofType: json.data.idProofType || 'AADHAAR',
              idProofNumber: json.data.idProofNumber || '',
            });
          }
        }
      }
    } catch {
      /* silent */
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => { loadSetup(); }, [loadSetup]);

  // ── Toggle amenity ──
  const toggleAmenity = (amenityId: string) => {
    setForm(prev => ({
      ...prev,
      amenities: prev.amenities.includes(amenityId)
        ? prev.amenities.filter(a => a !== amenityId)
        : [...prev.amenities, amenityId],
    }));
  };

  // ── Step navigation ──
  const handleNext = () => {
    const validationError = validateStep(currentStep, form);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setCurrentStep(prev => Math.min(prev + 1, 4));
  };

  const handleBack = () => {
    setError('');
    setCurrentStep(prev => Math.max(prev - 1, 1));
  };

  // ── Submit for verification ──
  const handleSubmit = async () => {
    if (!currentUser?.id) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await authFetch('/api/pg-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          ...form,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Submission failed');
      }

      const json = await res.json();
      setSetupData(json.data);
      setPGSetupApproved(true);
      showToast('PG setup approved! Redirecting to dashboard...');
      setTimeout(() => setCurrentView('OWNER_DASHBOARD'), 800);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Submission failed';
      setError(msg);
      showToast(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ── Resubmit after rejection ──
  const handleResubmit = () => {
    setCurrentStep(1);
    setResubmitting(true);
    setSetupData(prev => prev ? { ...prev, status: 'PENDING' as PGSetupStatus } : null);
  };

  // ── Loading skeleton ──
  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <Skeleton className="h-12 w-64 rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <User className="size-12 text-muted-foreground" />
        <p className="text-muted-foreground">Please log in to set up your PG.</p>
        <Button onClick={() => setCurrentView('LOGIN')}>Go to Login</Button>
      </div>
    );
  }

  const progressPercent = (currentStep / 4) * 100;

  // ── If setup exists and is PENDING or APPROVED, show status page ──
  if (setupData && !resubmitting && (setupData.status === 'PENDING' || setupData.status === 'APPROVED')) {
    const statusConfig = STATUS_CONFIG[setupData.status];

    return (
      <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">PG Setup Status</h1>
          <p className="text-muted-foreground mt-1">Track your verification progress</p>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Card className={`rounded-xl border-2 ${statusConfig.bg}`}>
            <CardContent className="pt-6 pb-6">
              <div className="flex flex-col items-center text-center space-y-4">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 200, delay: 0.1 }}
                  className={`p-4 rounded-full ${statusConfig.color}`}
                >
                  {statusConfig.icon}
                </motion.div>
                <div>
                  <h2 className={`text-xl font-bold ${statusConfig.color}`}>{statusConfig.label}</h2>
                  <p className="text-sm text-muted-foreground mt-2 max-w-md">{statusConfig.description}</p>
                </div>

                {setupData.submittedAt && (
                  <p className="text-xs text-muted-foreground">
                    Submitted on {new Date(setupData.submittedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </p>
                )}

                {setupData.status === 'PENDING' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="w-full space-y-3 pt-2"
                  >
                    <Separator />
                    <div className="bg-brand-teal/5 border border-brand-teal/20 rounded-xl p-4">
                      <p className="text-sm font-medium text-brand-teal flex items-center gap-2">
                        <Shield className="size-4 shrink-0" />
                        You don&apos;t have to wait — your dashboard is unlocked.
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Add your PG properties, rooms and bed photos now. Publishing goes live once each listing is verified.
                      </p>
                    </div>
                    <Button
                      onClick={() => setCurrentView('OWNER_DASHBOARD')}
                      className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-11"
                    >
                      <LayoutDashboard className="size-4 mr-2" />
                      Go to Dashboard
                    </Button>
                  </motion.div>
                )}

                {setupData.status === 'APPROVED' && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="w-full space-y-3 pt-2"
                  >
                    <Separator />
                    <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
                      <p className="text-sm font-medium text-green-700 dark:text-green-400">
                        You&apos;re all set! Start managing your PG properties.
                      </p>
                    </div>
                    <Button
                      onClick={() => setCurrentView('OWNER_DASHBOARD')}
                      className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-11"
                    >
                      <LayoutDashboard className="size-4 mr-2" />
                      Go to Dashboard
                    </Button>
                  </motion.div>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Submitted details summary */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="rounded-xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Eye className="size-4 text-brand-teal" />Application Details
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
                {[
                  { label: 'Business Name', value: setupData.businessName },
                  { label: 'Business Address', value: setupData.businessAddress },
                  { label: 'City', value: setupData.businessCity },
                  { label: 'Owner Type', value: OWNER_TYPES.find(o => o.value === setupData.ownerType)?.label },
                  { label: 'Experience', value: `${setupData.yearsOfExperience} year${setupData.yearsOfExperience > 1 ? 's' : ''}` },
                  { label: 'Total PGs', value: String(setupData.totalPGs) },
                  { label: 'Preferred Areas', value: setupData.preferredAreas || 'N/A' },
                  { label: 'ID Proof', value: `${ID_PROOF_TYPES.find(t => t.value === setupData.idProofType)?.label}: ${setupData.idProofNumber.slice(-4).padStart(setupData.idProofNumber.length, 'X')}` },
                ].map((item, i) => (
                  <div key={i}>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">{item.label}</p>
                    <p className="text-sm text-foreground mt-0.5">{item.value || 'N/A'}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ── If setup exists and is REJECTED, show rejection with option to resubmit ──
  if (setupData && setupData.status === 'REJECTED' && !resubmitting) {
    const statusConfig = STATUS_CONFIG.REJECTED;

    return (
      <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">PG Setup Status</h1>
          <p className="text-muted-foreground mt-1">Review feedback and resubmit</p>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className={`rounded-xl border-2 ${statusConfig.bg}`}>
            <CardContent className="pt-6 pb-6 space-y-4">
              <div className="flex flex-col items-center text-center space-y-3">
                <div className={`p-4 rounded-full ${statusConfig.color}`}>
                  {statusConfig.icon}
                </div>
                <div>
                  <h2 className={`text-xl font-bold ${statusConfig.color}`}>Application Rejected</h2>
                  <p className="text-sm text-muted-foreground mt-2 max-w-md">{statusConfig.description}</p>
                </div>
              </div>

              {setupData.adminNotes && (
                <div className="bg-red-50 dark:bg-red-900/20 rounded-xl p-4 border border-red-200 dark:border-red-800">
                  <div className="flex items-start gap-2">
                    <Info className="size-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-sm font-medium text-red-700 dark:text-red-400">Admin Feedback</p>
                      <p className="text-sm text-red-600 dark:text-red-300 mt-1">{setupData.adminNotes}</p>
                    </div>
                  </div>
                </div>
              )}

              <Button
                onClick={handleResubmit}
                className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-11"
              >
                <ArrowRight className="size-4 mr-2" />
                Review & Resubmit
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  // ── Multi-step form ──
  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">PG Setup</h1>
        <p className="text-muted-foreground mt-1">
          {setupData?.status === 'REJECTED' ? 'Update your details and resubmit' : 'Complete your PG setup to start listing properties'}
        </p>
      </div>

      {/* Progress bar */}
      <Card className="rounded-xl">
        <CardContent className="py-4 px-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-foreground">Step {currentStep} of 4</span>
            <span className="text-sm text-muted-foreground">{STEPS[currentStep - 1].label}</span>
          </div>
          <Progress value={progressPercent} className="h-2 transition-all duration-500 ease-out" />
          <div className="flex items-center justify-between mt-3">
            {STEPS.map((step) => {
              const isActive = step.id === currentStep;
              const isDone = step.id < currentStep;
              return (
                <button
                  key={step.id}
                  onClick={() => {
                    if (isDone) setCurrentStep(step.id);
                  }}
                  className={`flex flex-col items-center gap-1 transition-colors ${
                    isActive ? 'text-brand-teal' : isDone ? 'text-green-600 dark:text-green-400 cursor-pointer' : 'text-muted-foreground'
                  }`}
                >
                  <div className={`size-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                    isActive
                      ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                      : isDone
                        ? 'border-green-500 bg-green-500 text-white'
                        : 'border-border bg-muted text-muted-foreground'
                  }`}>
                    {isDone ? <CheckCircle2 className="size-4" /> : step.id}
                  </div>
                  <span className="text-[10px] font-medium hidden sm:block">{step.label}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Error banner */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-start gap-2 p-3 rounded-xl bg-destructive/10 border border-destructive/20"
          >
            <AlertCircle className="size-4 text-destructive mt-0.5 shrink-0" />
            <p className="text-sm text-destructive font-medium">{error}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.2 }}
        >
          {/* Step 1: Business Info */}
          {currentStep === 1 && (
            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Briefcase className="size-4 text-brand-teal" />Business Information
                </CardTitle>
                <CardDescription>Tell us about your PG business</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Owner Type */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Owner Type *</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {OWNER_TYPES.map((ot) => (
                      <button
                        key={ot.value}
                        type="button"
                        onClick={() => setForm(p => ({ ...p, ownerType: ot.value as PGSetup['ownerType'] }))}
                        className={`flex flex-col items-start p-3.5 rounded-xl border-2 text-left transition-all ${
                          form.ownerType === ot.value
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

                {/* Business Name */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Business Name *</Label>
                  <Input
                    placeholder="e.g. Sunrise PG Accommodations"
                    value={form.businessName}
                    onChange={e => setForm(p => ({ ...p, businessName: e.target.value }))}
                  />
                </div>

                {/* Address */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Business Address *</Label>
                  <Input
                    placeholder="e.g. 42, 3rd Cross, Koramangala"
                    value={form.businessAddress}
                    onChange={e => setForm(p => ({ ...p, businessAddress: e.target.value }))}
                  />
                </div>

                {/* City */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">City *</Label>
                  <Select value={form.businessCity} onValueChange={v => setForm(p => ({ ...p, businessCity: v }))}>
                    <SelectTrigger><SelectValue placeholder="Select city" /></SelectTrigger>
                    <SelectContent>
                      {CITIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {/* GST & PAN */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">GST Number <span className="text-muted-foreground">(optional)</span></Label>
                    <Input
                      placeholder="e.g. 29AAACR1234F1ZG"
                      value={form.gstNumber}
                      onChange={e => setForm(p => ({ ...p, gstNumber: e.target.value.toUpperCase() }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">PAN Number <span className="text-muted-foreground">(optional)</span></Label>
                    <Input
                      placeholder="e.g. ABCDE1234F"
                      value={form.panNumber}
                      onChange={e => setForm(p => ({ ...p, panNumber: e.target.value.toUpperCase() }))}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 2: PG Details */}
          {currentStep === 2 && (
            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="size-4 text-brand-teal" />PG Operation Details
                </CardTitle>
                <CardDescription>Share your PG operation experience and preferences</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Experience & PG Count */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      Years of Experience *
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      placeholder="e.g. 3"
                      value={form.yearsOfExperience || ''}
                      onChange={e => setForm(p => ({ ...p, yearsOfExperience: parseInt(e.target.value) || 0 }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-1.5">
                      <Building2 className="size-3.5 text-brand-teal" />Total PGs Owned
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="e.g. 2"
                      value={form.totalPGs || ''}
                      onChange={e => setForm(p => ({ ...p, totalPGs: parseInt(e.target.value) || 0 }))}
                    />
                  </div>
                </div>

                {/* Preferred Areas */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-brand-teal" />Preferred Areas / Localities
                  </Label>
                  <Input
                    placeholder="e.g. Koramangala, HSR Layout, Indiranagar"
                    value={form.preferredAreas}
                    onChange={e => setForm(p => ({ ...p, preferredAreas: e.target.value }))}
                  />
                  <p className="text-xs text-muted-foreground">Separate multiple areas with commas</p>
                </div>

                {/* PG Description */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">PG Description</Label>
                  <Textarea
                    placeholder="Briefly describe your PG properties, specialties, etc."
                    value={form.pgDescription}
                    onChange={e => setForm(p => ({ ...p, pgDescription: e.target.value }))}
                    rows={3}
                  />
                </div>

                {/* Amenities */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Typical Amenities Offered</Label>
                  <div className="flex flex-wrap gap-2">
                    {AMENITIES_LIST.map((amenity) => (
                      <button
                        key={amenity.id}
                        type="button"
                        onClick={() => toggleAmenity(amenity.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          form.amenities.includes(amenity.id)
                            ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                            : 'border-border hover:border-brand-teal/40 text-muted-foreground'
                        }`}
                      >
                        {amenity.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">{form.amenities.length} amenit{form.amenities.length === 1 ? 'y' : 'ies'} selected</p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 3: Documents & Emergency */}
          {currentStep === 3 && (
            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Shield className="size-4 text-brand-teal" />Emergency Contact & ID Proof
                </CardTitle>
                <CardDescription>Required for verification and safety</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Emergency Contact */}
                <div className="space-y-1">
                  <Label className="text-sm font-medium flex items-center gap-1.5">
                    <Phone className="size-3.5 text-red-500" />Emergency Contact Person *
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                      placeholder="Contact person name"
                      value={form.emergencyContact}
                      onChange={e => setForm(p => ({ ...p, emergencyContact: e.target.value }))}
                    />
                    <Input
                      placeholder="Phone number"
                      value={form.emergencyPhone}
                      onChange={e => setForm(p => ({ ...p, emergencyPhone: e.target.value }))}
                    />
                  </div>
                </div>

                <Separator />

                {/* ID Proof */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <FileText className="size-4 text-brand-teal" />
                    <Label className="text-sm font-medium">Identity Verification *</Label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">ID Proof Type</Label>
                      <Select
                        value={form.idProofType}
                        onValueChange={v => setForm(p => ({ ...p, idProofType: v as PGSetup['idProofType'] }))}
                      >
                        <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                        <SelectContent>
                          {ID_PROOF_TYPES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">ID Proof Number</Label>
                      <Input
                        placeholder="Enter your ID number"
                        value={form.idProofNumber}
                        onChange={e => setForm(p => ({ ...p, idProofNumber: e.target.value.toUpperCase() }))}
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Step 4: Review & Submit */}
          {currentStep === 4 && (
            <Card className="rounded-xl">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-brand-teal" />Review Your Details
                </CardTitle>
                <CardDescription>Please verify all information before submitting</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {/* Business Info Summary */}
                <div>
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5 mb-3">
                    <Briefcase className="size-3.5 text-brand-teal" />Business Information
                  </h3>
                  <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                    {[
                      { label: 'Owner Type', value: OWNER_TYPES.find(o => o.value === form.ownerType)?.label },
                      { label: 'Business Name', value: form.businessName },
                      { label: 'Address', value: `${form.businessAddress}, ${form.businessCity}` },
                      { label: 'GST Number', value: form.gstNumber || 'Not provided' },
                      { label: 'PAN Number', value: form.panNumber || 'Not provided' },
                    ].map((item, i) => (
                      <div key={i} className="flex justify-between items-start gap-4">
                        <span className="text-xs text-muted-foreground shrink-0">{item.label}</span>
                        <span className="text-xs text-foreground font-medium text-right">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PG Details Summary */}
                <div>
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5 mb-3">
                    <Building2 className="size-3.5 text-brand-teal" />PG Details
                  </h3>
                  <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                    {[
                      { label: 'Experience', value: `${form.yearsOfExperience} year${form.yearsOfExperience > 1 ? 's' : ''}` },
                      { label: 'Total PGs', value: String(form.totalPGs) },
                      { label: 'Preferred Areas', value: form.preferredAreas || 'Not specified' },
                    ].map((item, i) => (
                      <div key={i} className="flex justify-between items-start gap-4">
                        <span className="text-xs text-muted-foreground shrink-0">{item.label}</span>
                        <span className="text-xs text-foreground font-medium text-right">{item.value}</span>
                      </div>
                    ))}
                    {form.amenities.length > 0 && (
                      <div className="pt-1">
                        <span className="text-xs text-muted-foreground">Amenities: </span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {form.amenities.map(a => (
                            <Badge key={a} variant="outline" className="text-[10px]">{a}</Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Documents Summary */}
                <div>
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-1.5 mb-3">
                    <Shield className="size-3.5 text-brand-teal" />Emergency & Verification
                  </h3>
                  <div className="bg-muted/50 rounded-xl p-4 space-y-2">
                    {[
                      { label: 'Emergency Contact', value: `${form.emergencyContact} (${form.emergencyPhone})` },
                      { label: 'ID Proof', value: `${ID_PROOF_TYPES.find(t => t.value === form.idProofType)?.label}: ${form.idProofNumber}` },
                    ].map((item, i) => (
                      <div key={i} className="flex justify-between items-start gap-4">
                        <span className="text-xs text-muted-foreground shrink-0">{item.label}</span>
                        <span className="text-xs text-foreground font-medium text-right">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Terms */}
                <div className="bg-brand-teal/5 rounded-xl p-4 border border-brand-teal/20">
                  <p className="text-xs text-muted-foreground">
                    By submitting, you confirm that all information provided is accurate. Our team will review your application within 24-48 hours. You&apos;ll be notified once your setup is approved.
                  </p>
                </div>
              </CardContent>
            </Card>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Navigation buttons */}
      <div className="flex items-center justify-between pt-2">
        <Button
          variant="outline"
          onClick={handleBack}
          disabled={currentStep === 1}
          className="rounded-xl"
        >
          <ChevronLeft className="size-4 mr-1" />
          Back
        </Button>

        {currentStep < 4 ? (
          <Button
            onClick={handleNext}
            className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl"
          >
            Next
            <ChevronRight className="size-4 ml-1" />
          </Button>
        ) : (
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl px-6"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 mr-2 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                Submit for Verification
                <CheckCircle2 className="size-4 ml-2" />
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
