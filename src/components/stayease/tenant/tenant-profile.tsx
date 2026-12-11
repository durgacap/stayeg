'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles,
  User as UserIcon, Mail, Phone, MapPin, Briefcase, ShieldCheck,
  ShieldX, Clock, Camera, ChevronRight, LogOut, Bell, CreditCard,
  Star, FileText, Info, KeyRound, Lock, PlayCircle,
  HelpCircle, Share2, BadgeCheck,
  Loader2, Upload, BadgeCheck as BadgeVerified, AlertCircle, CheckCircle2, X,
  Heart, BarChart3, MessageSquareHeart, Building2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Avatar, AvatarFallback, AvatarImage,
} from '@/components/ui/avatar';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  InputOTP, InputOTPGroup, InputOTPSlot,
} from '@/components/ui/input-otp';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { useAppStore } from '@/store/use-app-store';
import LockedFeatureCard from '@/components/stayease/locked-feature';
import { locksForSurface } from '@/lib/feature-locks';
import { authFetch } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { fadeIn } from '@/lib/animations';
import type { AppView } from '@/lib/types';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface MyInterestRow {
  id: string;
  directoryId: string;
  type: string;
  status: string;
  moveInDate?: string | null;
  sharing?: string | null;
  createdAt: string;
  listing: { id: string; pg_name: string; area: string; directory_status: string } | null;
}

interface KycInfo {
  kycStatus: 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';
  fullName?: string | null;
  aadhaarNumber?: string | null;
  panNumber?: string | null;
  hasDocuments?: boolean;
  submittedAt?: string | null;
  rejectionReason?: string | null;
  verification?: {
    emailVerified: boolean;
    phoneVerified: boolean;
    phoneOnRecord: string | null;
  };
}

interface KycFormState {
  fullName: string;
  dateOfBirth: string;
  address: string;
  city: string;
  occupation: string;
  aadhaarNumber: string;
  panNumber: string;
  termsAccepted: boolean;
}

const KYC_FORM_DEFAULT: KycFormState = {
  fullName: '',
  dateOfBirth: '',
  address: '',
  city: '',
  occupation: '',
  aadhaarNumber: '',
  panNumber: '',
  termsAccepted: false,
};

// ---------------------------------------------------------------------------
// Profile Section Item
// ---------------------------------------------------------------------------
function ProfileItem({
  icon: Icon, label, value, action, iconColor = 'text-brand-teal', trailing,
}: {
  icon: typeof UserIcon;
  label: string;
  value?: string;
  action?: () => void;
  iconColor?: string;
  trailing?: React.ReactNode;
}) {
  return (
    <button
      onClick={action}
      className="w-full flex items-center gap-3 py-3 first:pt-0 last:pb-0"
    >
      <div className="size-8 rounded-lg bg-muted/60 flex items-center justify-center shrink-0">
        <Icon className={`size-4 ${iconColor}`} />
      </div>
      <div className="flex-1 min-w-0 text-left">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-xs font-medium text-foreground truncate">{value || '—'}</p>
      </div>
      {trailing}
      {action && !trailing && <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />}
    </button>
  );
}

// ---------------------------------------------------------------------------
// KYC Document Upload Row
// ---------------------------------------------------------------------------
function DocUploadButton({
  label, value, onClick, onClear,
}: {
  label: string;
  value: string | null;
  onClick: () => void;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <Upload className={`size-4 shrink-0 ${value ? 'text-green-600' : 'text-muted-foreground'}`} />
        <span className="text-xs font-medium text-foreground truncate">{label}</span>
      </div>
      {value ? (
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge className="bg-green-100 text-green-700 text-[10px] border-0">Attached</Badge>
          <button onClick={onClear} aria-label="Remove file" className="text-muted-foreground hover:text-red-500">
            <X className="size-3.5" />
          </button>
        </div>
      ) : (
        <Button type="button" variant="outline" size="sm" className="h-7 text-[11px] rounded-lg" onClick={onClick}>
          Upload
        </Button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantProfile() {
  const { currentUser, logout, setCurrentView, setSelectedDirectoryId } = useAppStore();
  const [myInterests, setMyInterests] = useState<MyInterestRow[] | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);

  // ── Rate the App (real submission to /api/app-feedback) ──
  const [rateOpen, setRateOpen] = useState(false);
  const [rateStars, setRateStars] = useState(5);
  const [rateText, setRateText] = useState('');
  const [rateSubmitting, setRateSubmitting] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [emailUpdates, setEmailUpdates] = useState(true);

  // Security: does this account have a password? (OTP-only accounts do not)
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwNew, setPwNew] = useState('');
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    const email = currentUser?.email || '';
    if (!email) return;
    fetch(`/api/auth/credential?identifier=${encodeURIComponent(email)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setHasPassword(!!d?.hasPassword))
      .catch(() => setHasPassword(true));
  }, [currentUser?.email]);

  const handleSavePassword = useCallback(async () => {
    const isFirstSetup = hasPassword === false;
    if (!isFirstSetup && !pwCurrent) { toast.error('Please enter your current password'); return; }
    if (pwNew.length < 8) { toast.error('Password must be at least 8 characters'); return; }
    if (pwNew !== pwConfirm) { toast.error('Passwords do not match'); return; }
    setPwSaving(true);
    try {
      const token = localStorage.getItem('stayeg-jwt-token') || '';
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(isFirstSetup ? { newPassword: pwNew } : { currentPassword: pwCurrent, newPassword: pwNew }),
      });
      const data = await res.json();
      if (res.ok && (data.success || data.ok)) {
        setPwNew(''); setPwCurrent(''); setPwConfirm(''); setPwOpen(false); setHasPassword(true);
        toast.success(isFirstSetup ? 'Password created! Use it next time you sign in.' : 'Password updated.');
      } else {
        toast.error(data.error || 'Could not update password');
      }
    } catch {
      toast.error('Network error — please try again');
    }
    setPwSaving(false);
  }, [hasPassword, pwCurrent, pwNew, pwConfirm]);

  // Load my PG interests (real directory) — async, never setState synchronously
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!currentUser?.id) return [];
      try {
        const res = await authFetch('/api/pg-directory/interest');
        if (!res.ok) return [];
        const d = await res.json();
        return (d.interests || []) as MyInterestRow[];
      } catch {
        return [];
      }
    };
    run().then((rows) => { if (!cancelled) setMyInterests(rows); });
    return () => { cancelled = true; };
  }, [currentUser?.id]);

  const openInterestListing = (directoryId: string) => {
    setSelectedDirectoryId(directoryId);
    setCurrentView('PG_DIRECTORY_DETAIL');
  };

  // ── Rate the App: POST /api/app-feedback (real ledger row) ──
  const submitRating = async () => {
    setRateSubmitting(true);
    try {
      const res = await authFetch('/api/app-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: 'UX_DESIGN',
          rating: rateStars,
          message: rateText.trim() || `App rated ${rateStars}/5 from Profile`,
        }),
      });
      if (!res.ok) throw new Error('Could not submit your rating');
      setRateOpen(false);
      setRateText('');
      toast.success(`Thanks for rating StayEg ${rateStars}/5! Your feedback shapes the roadmap.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not submit your rating');
    } finally {
      setRateSubmitting(false);
    }
  };

  // ── Share with Friends: native share with clipboard fallback ──
  const shareApp = async () => {
    const shareData = {
      title: 'StayEg — Find Your PG Home',
      text: 'I use StayEg to find and manage PG stays in Bangalore — free booking, zero brokerage, real 2,400+ PGs. Try it:',
      url: typeof window !== 'undefined' ? window.location.origin : 'https://stayeg.in',
    };
    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        await navigator.share(shareData);
        return;
      }
      await navigator.clipboard.writeText(`${shareData.text} ${shareData.url}`);
      toast.success('Invite link copied — share it with your friends!');
    } catch {
      toast.info('Sharing cancelled');
    }
  };

  const user = currentUser;

  /* ── KYC state ── */
  const [kycInfo, setKycInfo] = useState<KycInfo | null>(null);
  const [kycFetching, setKycFetching] = useState(!!user);
  const [kycDialogOpen, setKycDialogOpen] = useState(false);
  const [kycForm, setKycForm] = useState<KycFormState>(KYC_FORM_DEFAULT);
  const [kycDocs, setKycDocs] = useState<{ aadhaarFront: string | null; aadhaarBack: string | null; panFront: string | null }>({
    aadhaarFront: null, aadhaarBack: null, panFront: null,
  });
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [kycError, setKycError] = useState('');
  const aadhaarFrontRef = useRef<HTMLInputElement>(null);
  const aadhaarBackRef = useRef<HTMLInputElement>(null);
  const panFrontRef = useRef<HTMLInputElement>(null);

  /* ── Phone verification state ── */
  const [phoneDialogOpen, setPhoneDialogOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneOtp, setPhoneOtp] = useState('');
  const [phoneStage, setPhoneStage] = useState<'input' | 'otp'>('input');
  // Verification code shown in-app when SMS delivery is busy
  const [phoneInstantCode, setPhoneInstantCode] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  /* ── Edit profile state ── */
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [editCity, setEditCity] = useState(user?.city || '');
  const [editOccupation, setEditOccupation] = useState(user?.occupation || '');
  const [editSaving, setEditSaving] = useState(false);

  const kycStatus = kycInfo?.kycStatus || 'NOT_STARTED';
  const phoneVerified = !!kycInfo?.verification?.phoneVerified;

  /* Load KYC info */
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetch('/api/kyc', { headers: { Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setKycInfo(data as KycInfo);
      })
      .catch(() => null)
      .finally(() => { if (!cancelled) setKycFetching(false); });
    return () => { cancelled = true; };
  }, [user?.id]);

  /* Refresh KYC info helper */
  const refreshKycInfo = () => {
    if (!user) return;
    fetch('/api/kyc', { headers: { Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setKycInfo(d))
      .catch(() => null);
  };

  /* Open edit dialog (fields are populated here, not in an effect) */
  const openEditDialog = () => {
    setEditName(user?.name || '');
    setEditPhone(user?.phone || '');
    setEditCity(user?.city || '');
    setEditOccupation(user?.occupation || '');
    setEditDialogOpen(true);
  };

  /* ── Save profile (real) ── */
  const handleSaveProfile = async () => {
    setEditSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}`,
        },
        body: JSON.stringify({
          name: editName.trim(),
          phone: editPhone.trim() || undefined,
          city: editCity.trim(),
          occupation: editOccupation.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const raw = data.user;
        const updated = {
          ...user,
          name: raw.name,
          phone: raw.phone || '',
          city: raw.city || '',
          occupation: raw.occupation || '',
        };
        useAppStore.setState({ currentUser: updated });
        toast.success('Profile updated successfully!');
        setEditDialogOpen(false);
      } else {
        toast.error(data.error || 'Could not update profile');
      }
    } catch {
      toast.error('Network error — please try again');
    }
    setEditSaving(false);
  };

  /* ── Phone verification ── */
  const openPhoneDialog = () => {
    setPhoneInput(user?.phone ? user.phone.replace(/\D/g, '').slice(-10) : '');
    setPhoneOtp('');
    setPhoneStage('input');
    setPhoneInstantCode('');
    setPhoneError('');
    setPhoneDialogOpen(true);
  };

  const handleSendPhoneOTP = async () => {
    const digits = phoneInput.replace(/\D/g, '');
    if (digits.length !== 10) {
      setPhoneError('Enter a valid 10-digit mobile number');
      return;
    }
    setPhoneBusy(true);
    setPhoneError('');
    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', phone: digits }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPhoneStage('otp');
        const instant = data.data?.verificationCode;
        setPhoneInstantCode(instant || '');
        if (instant) {
          toast.success('Your verification code: ' + instant);
        } else {
          toast.success('OTP sent to your mobile number');
        }
      } else {
        setPhoneError(data.error || 'Could not send OTP');
      }
    } catch {
      setPhoneError('Network error — please try again');
    }
    setPhoneBusy(false);
  };

  const handleVerifyPhoneOTP = async () => {
    if (phoneOtp.length !== 6) {
      setPhoneError('Enter the 6-digit code');
      return;
    }
    setPhoneBusy(true);
    setPhoneError('');
    try {
      const res = await fetch('/api/auth/phone-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}`,
        },
        body: JSON.stringify({
          action: 'verify',
          phone: phoneInput.replace(/\D/g, ''),
          otp: phoneOtp,
          attachToSession: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.data?.user) {
          useAppStore.setState({ currentUser: { ...user, ...data.data.user } });
        } else {
          useAppStore.setState({ currentUser: { ...user, phone: `+91${phoneInput.replace(/\D/g, '')}` } });
        }
        toast.success('Phone number verified successfully!');
        setPhoneDialogOpen(false);
        refreshKycInfo();
      } else {
        setPhoneError(data.error || 'Verification failed');
      }
    } catch {
      setPhoneError('Network error — please try again');
    }
    setPhoneBusy(false);
  };

  /* ── KYC document upload ── */
  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  // AI auto-read: extracting details from the uploaded document photo
  const [ocrReading, setOcrReading] = useState<'AADHAAR' | 'PAN' | null>(null);

  const autoReadDoc = async (dataUrl: string, docType: 'AADHAAR' | 'PAN') => {
    setOcrReading(docType);
    try {
      const res = await fetch('/api/kyc/ocr', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}`,
        },
        body: JSON.stringify({ imageDataUrl: dataUrl, docType }),
      });
      const data = await res.json();
      if (res.ok && data?.success && data.fields) {
        const f = data.fields;
        setKycForm((prev) => ({
          ...prev,
          fullName: prev.fullName || f.fullName || prev.fullName,
          dateOfBirth: prev.dateOfBirth || f.dateOfBirth || prev.dateOfBirth,
          address: prev.address || f.address || prev.address,
          aadhaarNumber: docType === 'AADHAAR' && f.idNumber ? String(f.idNumber).replace(/\D/g, '').slice(0, 12) || prev.aadhaarNumber : prev.aadhaarNumber,
          panNumber: docType === 'PAN' && f.panNumber ? String(f.panNumber).toUpperCase().slice(0, 10) || prev.panNumber : prev.panNumber,
        }));
        toast.success('Details auto-filled from your document — please review and correct if needed');
      }
      // Failures are silent — manual entry still works
    } catch { /* non-fatal */ }
    setOcrReading(null);
  };

  const handleDocSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    key: 'aadhaarFront' | 'aadhaarBack' | 'panFront'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be under 2MB');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setKycDocs((prev) => ({ ...prev, [key]: dataUrl }));
      // AI auto-read the primary document faces
      if (key === 'aadhaarFront') await autoReadDoc(dataUrl, 'AADHAAR');
      else if (key === 'panFront') await autoReadDoc(dataUrl, 'PAN');
    } catch {
      toast.error('Could not read the image');
    }
  };

  const openKycDialog = () => {
    setKycForm({
      ...KYC_FORM_DEFAULT,
      fullName: kycInfo?.fullName || user?.name || '',
      city: user?.city || '',
      occupation: user?.occupation || '',
    });
    setKycDocs({ aadhaarFront: null, aadhaarBack: null, panFront: null });
    setKycError('');
    setKycDialogOpen(true);
  };

  const handleKycSubmit = async () => {
    setKycError('');
    const docs = [
      kycDocs.aadhaarFront && { type: 'aadhaar-front', data: kycDocs.aadhaarFront },
      kycDocs.aadhaarBack && { type: 'aadhaar-back', data: kycDocs.aadhaarBack },
      kycDocs.panFront && { type: 'pan-front', data: kycDocs.panFront },
    ].filter(Boolean) as Array<{ type: string; data: string }>;

    setKycSubmitting(true);
    try {
      const res = await fetch('/api/kyc', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}`,
        },
        body: JSON.stringify({
          fullName: kycForm.fullName,
          dateOfBirth: kycForm.dateOfBirth || undefined,
          address: kycForm.address,
          city: kycForm.city || undefined,
          occupation: kycForm.occupation || undefined,
          aadhaarNumber: kycForm.aadhaarNumber,
          panNumber: kycForm.panNumber,
          documents: docs,
          termsAccepted: kycForm.termsAccepted,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('KYC submitted — verification usually completes within 24-48 hours');
        setKycDialogOpen(false);
        setKycInfo((prev) => ({ ...(prev || ({} as KycInfo)), kycStatus: 'PENDING', submittedAt: data.submittedAt }));
        // Mirror into the structured KYC registry (user_kyc_verifications) —
        // fire-and-forget; the primary /api/kyc write above is the source of truth.
        try {
          fetch('/api/kyc/verification', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('stayeg-jwt-token') || ''}`,
            },
            body: JSON.stringify({
              fullName: kycForm.fullName,
              currentArea: kycForm.city || undefined,
              occupation: kycForm.occupation || undefined,
              permanentAddress: kycForm.address || undefined,
              documentType: 'Aadhaar Card',
              idNumber: kycForm.aadhaarNumber || undefined,
              panNumber: kycForm.panNumber || undefined,
            }),
          }).catch(() => {});
        } catch { /* non-fatal */ }
      } else {
        setKycError(data.error || 'Could not submit KYC');
      }
    } catch {
      setKycError('Network error — please try again');
    }
    setKycSubmitting(false);
  };

  const handleLogout = () => {
    logout();
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="max-w-6xl mx-auto px-4 md:px-6 pt-4 md:pt-6 pb-24 space-y-4">
      {/* ---- Profile Header ---- */}
      <motion.div
        variants={fadeIn}
        initial="hidden"
        animate="visible"
        className="flex flex-col items-center text-center py-2"
      >
        <div className="relative">
          <Avatar className="size-20 border-3 border-brand-teal/20 shadow-lg">
            <AvatarImage src={user?.avatar} alt={user?.name} />
            <AvatarFallback className="bg-gradient-to-br from-brand-teal to-brand-deep text-white text-2xl font-bold">
              {user?.name?.charAt(0).toUpperCase() || 'U'}
            </AvatarFallback>
          </Avatar>
          <button
            onClick={openEditDialog}
            className="absolute bottom-0 right-0 size-7 rounded-full bg-brand-teal text-white flex items-center justify-center shadow-md border-2 border-background"
            aria-label="Edit profile"
          >
            <Camera className="size-3" />
          </button>
        </div>
        <h2 className="mt-3 text-base font-bold text-foreground">{user?.name || 'Guest User'}</h2>
        <p className="text-xs text-muted-foreground">{user?.email || 'No email'}</p>
        <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
          <Badge className={`${kycStatus === 'VERIFIED' ? 'bg-green-100 text-green-700' : kycStatus === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700'} text-[10px] px-2 py-0.5 border-0 gap-1`}>
            {kycStatus === 'VERIFIED' ? <BadgeCheck className="size-3" /> : <Clock className="size-3" />}
            {kycStatus === 'VERIFIED' ? 'KYC Verified' : kycStatus === 'PENDING' ? 'KYC Under Review' : kycStatus === 'REJECTED' ? 'KYC Rejected' : 'KYC Not Started'}
          </Badge>
          {phoneVerified && (
            <Badge className="bg-green-100 text-green-700 text-[10px] px-2 py-0.5 border-0 gap-1">
              <BadgeVerified className="size-3" /> Phone Verified
            </Badge>
          )}
        </div>
      </motion.div>

      {/* ---- Personal Information ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Personal Info</h3>
              <button
                onClick={openEditDialog}
                className="text-[11px] text-brand-teal font-medium"
              >
                Edit
              </button>
            </div>
            <Separator className="mb-1" />
            <ProfileItem icon={UserIcon} label="Full Name" value={user?.name} />
            <ProfileItem
              icon={Mail}
              label="Email (verified at signup)"
              value={user?.email}
              trailing={(
                <Badge className="bg-green-100 text-green-700 text-[9px] px-1.5 py-0.5 border-0 shrink-0">
                  <ShieldCheck className="size-2.5" /> Verified
                </Badge>
              )}
            />
            <ProfileItem
              icon={Phone}
              label="Phone"
              value={user?.phone}
              trailing={phoneVerified ? (
                <Badge className="bg-green-100 text-green-700 text-[9px] px-1.5 py-0.5 border-0 shrink-0">
                  <ShieldCheck className="size-2.5" /> Verified
                </Badge>
              ) : undefined}
              action={openPhoneDialog}
            />
            {!phoneVerified && (
              <button
                onClick={openPhoneDialog}
                className="w-full mt-1 flex items-center justify-center gap-1.5 h-9 rounded-xl bg-brand-teal/10 text-brand-teal text-xs font-semibold hover:bg-brand-teal/15 transition-colors"
              >
                <ShieldCheck className="size-3.5" /> Verify your phone number
              </button>
            )}
            <ProfileItem icon={MapPin} label="City" value={user?.city || 'Bangalore'} />
            <ProfileItem icon={Briefcase} label="Occupation" value={user?.occupation || 'Working Professional'} />
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- KYC Section ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">KYC Verification</h3>
              {kycStatus !== 'VERIFIED' && (
                <button
                  onClick={openKycDialog}
                  className="text-[11px] text-brand-teal font-medium hover:text-brand-deep"
                >
                  {kycStatus === 'PENDING' ? 'View / Update' : 'Verify Now'}
                </button>
              )}
            </div>
            <Separator className="mb-1" />
            <ProfileItem
              icon={KeyRound}
              label="Aadhaar Number"
              value={kycInfo?.aadhaarNumber || 'Not submitted'}
              iconColor="text-amber-600"
            />
            <ProfileItem
              icon={FileText}
              label="PAN Number"
              value={kycInfo?.panNumber || 'Not submitted'}
              iconColor="text-amber-600"
            />
            {kycStatus === 'PENDING' && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200/50 flex items-start gap-2">
                <Clock className="size-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-amber-800 font-medium">KYC under review</p>
                  <p className="text-[10px] text-amber-700/80 mt-0.5">
                    The StayEg team verifies documents within 24–48 hours. You&apos;ll be notified once done.
                  </p>
                </div>
              </div>
            )}
            {kycStatus === 'VERIFIED' && (
              <div className="mt-2 p-2.5 rounded-xl bg-green-50 border border-green-200/30 flex items-center gap-2">
                <ShieldCheck className="size-4 text-green-600 shrink-0" />
                <span className="text-[11px] text-green-700 font-medium">All documents verified</span>
              </div>
            )}
            {kycStatus === 'REJECTED' && (
              <div className="mt-2 p-2.5 rounded-xl bg-red-50 border border-red-200/40 flex items-start gap-2">
                <ShieldX className="size-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-red-700 font-medium">KYC rejected</p>
                  {kycInfo?.rejectionReason && (
                    <p className="text-[10px] text-red-600/80 mt-0.5">{kycInfo.rejectionReason}</p>
                  )}
                  <button onClick={openKycDialog} className="text-[11px] font-semibold text-brand-teal mt-1">
                    Resubmit documents →
                  </button>
                </div>
              </div>
            )}
            {kycStatus === 'NOT_STARTED' && (
              <div className="mt-2 p-2.5 rounded-xl bg-muted/50 border border-border/50 flex items-start gap-2">
                <Info className="size-4 text-muted-foreground shrink-0 mt-0.5" />
                <div>
                  <p className="text-[11px] text-foreground font-medium">Complete your KYC</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Verified tenants get priority for booking beds in verified PGs.
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- My Interests (directory PGs) ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">My Interests</h3>
              <button onClick={() => setCurrentView('TENANT_EXPLORE')} className="text-[11px] font-medium text-brand-teal flex items-center gap-0.5">
                Find more <ChevronRight className="size-3" />
              </button>
            </div>
            <Separator className="mb-3" />
            {myInterests === null ? (
              <div className="flex items-center justify-center py-4"><Loader2 className="size-4 animate-spin text-muted-foreground" /></div>
            ) : myInterests.length === 0 ? (
              <div className="py-4 text-center">
                <Heart className="mx-auto size-6 text-muted-foreground/50 mb-1.5" />
                <p className="text-xs text-muted-foreground">No interests yet. Tap the heart on any PG in Explore to save it here.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {myInterests.slice(0, 6).map((i) => (
                  <li key={i.id}>
                    <button
                      onClick={() => i.listing && openInterestListing(i.listing.id)}
                      className="w-full flex items-center gap-3 rounded-xl border border-border/50 p-3 text-left hover:border-brand-teal/50 transition-colors"
                    >
                      <div className="size-9 rounded-lg bg-brand-teal/10 flex items-center justify-center shrink-0">
                        <Building2 className="size-4 text-brand-teal" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">{i.listing?.pg_name || 'PG listing'}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{i.listing?.area || ''} · {i.type === 'BOOKING' ? 'Booking request' : i.type === 'VISIT' ? 'Visit requested' : 'Interested'}{i.moveInDate ? ` · Move-in ${new Date(i.moveInDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : ''}</p>
                      </div>
                      <span className="shrink-0 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[9px] font-semibold text-amber-700">
                        {i.listing?.directory_status === 'VERIFY_REQUESTED' ? 'Verify pending' : i.listing?.directory_status === 'CLAIMED' || i.listing?.directory_status === 'VERIFIED' ? 'Verified' : 'Awaiting owner'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- App Settings ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-bold text-foreground mb-1">Settings</h3>
            <Separator className="mb-1" />
            <div className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-muted/60 flex items-center justify-center">
                  <Bell className="size-4 text-brand-teal" />
                </div>
                <div>
                  <p className="text-xs font-medium text-foreground">Push Notifications</p>
                  <p className="text-[10px] text-muted-foreground">Rent reminders & updates</p>
                </div>
              </div>
              <Switch checked={notifications} onCheckedChange={setNotifications} />
            </div>
            <div className="flex items-center justify-between py-3">
              <div className="flex items-center gap-3">
                <div className="size-8 rounded-lg bg-muted/60 flex items-center justify-center">
                  <Mail className="size-4 text-brand-teal" />
                </div>
                <div>
                  <p className="text-xs font-medium text-foreground">Email Updates</p>
                  <p className="text-[10px] text-muted-foreground">Payment receipts & offers</p>
                </div>
              </div>
              <Switch checked={emailUpdates} onCheckedChange={setEmailUpdates} />
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Security (password) ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Security</h3>
              {hasPassword === false && (
                <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-300 border-0 text-[10px]">
                  OTP account — set a password
                </Badge>
              )}
            </div>
            <Separator className="mb-3" />
            {pwOpen ? (
              <div className="space-y-2.5">
                {hasPassword !== false && (
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Current password</Label>
                    <Input type="password" value={pwCurrent} onChange={(e) => setPwCurrent(e.target.value)} className="h-9 text-sm rounded-lg" autoComplete="current-password" />
                  </div>
                )}
                <div className="space-y-1">
                  <Label className="text-xs font-medium">{hasPassword === false ? 'New password (min 8 chars)' : 'New password'}</Label>
                  <Input type="password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} className="h-9 text-sm rounded-lg" autoComplete="new-password" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Confirm password</Label>
                  <Input type="password" value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} className="h-9 text-sm rounded-lg" autoComplete="new-password" />
                </div>
                <div className="flex gap-2 pt-1">
                  <Button variant="outline" onClick={() => { setPwOpen(false); setPwNew(''); setPwCurrent(''); setPwConfirm(''); }} className="flex-1 h-9 text-xs rounded-lg">Cancel</Button>
                  <Button onClick={handleSavePassword} disabled={pwSaving} className="flex-1 h-9 text-xs bg-brand-teal hover:bg-brand-deep text-white rounded-lg">
                    {pwSaving ? <Loader2 className="size-3.5 animate-spin" /> : (hasPassword === false ? 'Create Password' : 'Update Password')}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setPwOpen(true)}
                className="w-full flex items-center gap-3 py-1"
                aria-label={hasPassword === false ? 'Create password' : 'Change password'}
              >
                <div className="size-8 rounded-lg bg-muted/60 flex items-center justify-center shrink-0">
                  <KeyRound className="size-4 text-muted-foreground" />
                </div>
                <div className="flex-1 text-left">
                  <p className="text-xs font-medium text-foreground">{hasPassword === false ? 'Create password' : 'Change password'}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {hasPassword === false ? 'Sign in faster with a password instead of OTP' : 'Update your sign-in password'}
                  </p>
                </div>
                <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
              </button>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Quick Links ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-bold text-foreground mb-1">More</h3>
            <Separator className="mb-1" />
            {[
              { icon: PlayCircle, label: 'Animated User Guide', view: 'TENANT_GUIDE' as AppView, onClick: undefined },
              { icon: MessageSquareHeart, label: 'Feedback & Suggestions', view: 'FEEDBACK' as AppView, onClick: undefined },
              { icon: BarChart3, label: "What's Next — Feature Polls", view: 'POLLS' as AppView, onClick: undefined },
              { icon: HelpCircle, label: 'Help & FAQ', view: 'TENANT_SUPPORT' as AppView, onClick: undefined },
              { icon: Star, label: 'Rate the App', view: null, onClick: () => setRateOpen(true) },
              { icon: Share2, label: 'Share with Friends', view: null, onClick: () => void shareApp() },
              { icon: FileText, label: 'Terms of Service', view: 'TERMS' as AppView, onClick: undefined },
              { icon: Lock, label: 'Privacy Policy', view: 'PRIVACY' as AppView, onClick: undefined },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => { if (item.onClick) item.onClick(); else if (item.view) setCurrentView(item.view); }}
                className="w-full flex items-center gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="size-8 rounded-lg bg-muted/60 flex items-center justify-center shrink-0">
                  <item.icon className="size-4 text-muted-foreground" />
                </div>
                <span className="flex-1 text-xs font-medium text-foreground text-left">{item.label}</span>
                <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />
              </button>
            ))}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- Logout ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        <Button
          variant="outline"
          className="w-full h-11 rounded-xl text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 text-sm font-medium"
          onClick={() => setLogoutDialogOpen(true)}
        >
          <LogOut className="size-4 mr-2" /> Logout
        </Button>
      </motion.div>

      {/* ---- Roadmap (locked features) ---- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }}>
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-sm font-bold text-foreground">On the way</h3>
              <Sparkles className="size-3.5 text-brand-teal" />
            </div>
            <p className="text-[10px] text-muted-foreground mb-3">Features we have built and are polishing before they unlock for everyone. Tap one to see the status.</p>
            <div className="space-y-2">
              {locksForSurface('tenant').map((f) => (
                <LockedFeatureCard key={f.key} feature={f} compact />
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- App Version ---- */}
      <p className="text-center text-[10px] text-muted-foreground/60 pb-2">
        StayEg v1.2.0 · Made with ❤️ in India
      </p>

      {/* ---- Edit Profile Dialog ---- */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-[90vw] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Edit Profile</DialogTitle>
            <DialogDescription className="text-xs">Update your personal information</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label className="text-xs font-medium mb-1.5 block">Name</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-9 text-sm rounded-lg" />
            </div>
            <div>
              <Label className="text-xs font-medium mb-1.5 block">Phone</Label>
              <Input
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 13))}
                placeholder="+91 98765 43210"
                className="h-9 text-sm rounded-lg"
              />
              {phoneVerified && (
                <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                  <ShieldCheck className="size-3 text-green-600" /> This number is verified. Changing it will require re-verification.
                </p>
              )}
            </div>
            <div>
              <Label className="text-xs font-medium mb-1.5 block">City</Label>
              <Input value={editCity} onChange={(e) => setEditCity(e.target.value)} className="h-9 text-sm rounded-lg" />
            </div>
            <div>
              <Label className="text-xs font-medium mb-1.5 block">Occupation</Label>
              <Input value={editOccupation} onChange={(e) => setEditOccupation(e.target.value)} className="h-9 text-sm rounded-lg" />
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} className="h-9 text-xs rounded-lg">Cancel</Button>
            <Button onClick={handleSaveProfile} disabled={editSaving} className="h-9 text-xs bg-brand-teal hover:bg-brand-deep text-white rounded-lg">
              {editSaving ? <Loader2 className="size-3.5 animate-spin" /> : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Phone Verification Dialog ---- */}
      <Dialog open={phoneDialogOpen} onOpenChange={(v) => { if (!phoneBusy) setPhoneDialogOpen(v); }}>
        <DialogContent className="max-w-[90vw] sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <Phone className="size-4 text-brand-teal" /> Verify your phone
            </DialogTitle>
            <DialogDescription className="text-xs">
              {phoneStage === 'input'
                ? 'We use your number only for stay-related updates and owner contact.'
                : `Enter the 6-digit code sent to +91 ${phoneInput}.`}
            </DialogDescription>
          </DialogHeader>

          {phoneStage === 'input' ? (
            <div className="space-y-3.5 mt-1">
              <div className="flex items-center gap-0 rounded-xl border border-border overflow-hidden h-11">
                <div className="flex items-center justify-center px-3 h-full bg-muted/60 border-r border-border">
                  <span className="text-sm font-semibold text-muted-foreground">+91</span>
                </div>
                <Input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="98765 43210"
                  className="border-0 focus:ring-0 h-full rounded-none px-3"
                />
              </div>
              {phoneError && (
                <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                  <AlertCircle className="size-3.5 shrink-0" /> {phoneError}
                </p>
              )}
              <Button
                onClick={handleSendPhoneOTP}
                disabled={phoneBusy || phoneInput.length !== 10}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold"
              >
                {phoneBusy ? <Loader2 className="size-4 animate-spin" /> : 'Send OTP'}
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5 mt-1">
              {phoneInstantCode && (
                <div className="p-3 bg-gradient-to-br from-brand-teal/15 to-brand-deep/10 border-2 border-brand-teal/30 rounded-2xl text-center">
                  <p className="text-[10px] font-semibold text-brand-teal uppercase tracking-wider mb-1">Your verification code</p>
                  <p className="text-3xl font-bold text-brand-teal tracking-[0.35em] font-mono">{phoneInstantCode}</p>
                </div>
              )}
              <div className="flex justify-center">
                <InputOTP maxLength={6} value={phoneOtp} onChange={setPhoneOtp}>
                  <InputOTPGroup>
                    <InputOTPSlot index={0} className="rounded-lg" />
                    <InputOTPSlot index={1} className="rounded-lg" />
                    <InputOTPSlot index={2} className="rounded-lg" />
                    <InputOTPSlot index={3} className="rounded-lg" />
                    <InputOTPSlot index={4} className="rounded-lg" />
                    <InputOTPSlot index={5} className="rounded-lg" />
                  </InputOTPGroup>
                </InputOTP>
              </div>
              {phoneError && (
                <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                  <AlertCircle className="size-3.5 shrink-0" /> {phoneError}
                </p>
              )}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setPhoneStage('input'); setPhoneOtp(''); setPhoneError(''); }} disabled={phoneBusy} className="flex-1 h-11 rounded-xl text-xs">
                  Change number
                </Button>
                <Button
                  onClick={handleVerifyPhoneOTP}
                  disabled={phoneBusy || phoneOtp.length !== 6}
                  className="flex-1 h-11 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal text-white font-semibold"
                >
                  {phoneBusy ? <Loader2 className="size-4 animate-spin" /> : 'Verify'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ---- KYC Dialog ---- */}
      <Dialog open={kycDialogOpen} onOpenChange={(v) => { if (!kycSubmitting) setKycDialogOpen(v); }}>
        <DialogContent className="max-w-[92vw] sm:max-w-md max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <CreditCard className="size-4 text-brand-teal" /> KYC verification
            </DialogTitle>
            <DialogDescription className="text-xs">
              Your details are stored securely in Supabase and used only for identity verification.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3.5 mt-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Full name (as per Aadhaar) *</Label>
              <Input value={kycForm.fullName} onChange={(e) => setKycForm((f) => ({ ...f, fullName: e.target.value }))} className="h-10 rounded-xl" placeholder="Your full legal name" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Date of birth *</Label>
                <Input type="date" value={kycForm.dateOfBirth} onChange={(e) => setKycForm((f) => ({ ...f, dateOfBirth: e.target.value }))} className="h-10 rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">City</Label>
                <Input value={kycForm.city} onChange={(e) => setKycForm((f) => ({ ...f, city: e.target.value }))} className="h-10 rounded-xl" placeholder="Bangalore" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Current address *</Label>
              <Textarea value={kycForm.address} onChange={(e) => setKycForm((f) => ({ ...f, address: e.target.value }))} className="min-h-[64px] rounded-xl resize-none" placeholder="House / street / area / pincode" rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Occupation</Label>
              <Input value={kycForm.occupation} onChange={(e) => setKycForm((f) => ({ ...f, occupation: e.target.value }))} className="h-10 rounded-xl" placeholder="Student / Software Engineer..." />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Aadhaar number *</Label>
                <Input
                  value={kycForm.aadhaarNumber}
                  onChange={(e) => setKycForm((f) => ({ ...f, aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                  className="h-10 rounded-xl tracking-wider"
                  placeholder="12 digits"
                  inputMode="numeric"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">PAN number *</Label>
                <Input
                  value={kycForm.panNumber}
                  onChange={(e) => setKycForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase().slice(0, 10) }))}
                  className="h-10 rounded-xl tracking-wider"
                  placeholder="ABCDE1234F"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium">Documents (at least one required)</Label>
              <DocUploadButton label="Aadhaar front" value={kycDocs.aadhaarFront} onClick={() => aadhaarFrontRef.current?.click()} onClear={() => setKycDocs((d) => ({ ...d, aadhaarFront: null }))} />
              <DocUploadButton label="Aadhaar back" value={kycDocs.aadhaarBack} onClick={() => aadhaarBackRef.current?.click()} onClear={() => setKycDocs((d) => ({ ...d, aadhaarBack: null }))} />
              <DocUploadButton label="PAN card" value={kycDocs.panFront} onClick={() => panFrontRef.current?.click()} onClear={() => setKycDocs((d) => ({ ...d, panFront: null }))} />
              <input ref={aadhaarFrontRef} type="file" accept="image/*" hidden onChange={(e) => handleDocSelect(e, 'aadhaarFront')} />
              <input ref={aadhaarBackRef} type="file" accept="image/*" hidden onChange={(e) => handleDocSelect(e, 'aadhaarBack')} />
              <input ref={panFrontRef} type="file" accept="image/*" hidden onChange={(e) => handleDocSelect(e, 'panFront')} />
              {ocrReading && (
                <p className="text-[11px] font-medium text-brand-teal bg-brand-teal/5 border border-brand-teal/20 rounded-lg px-3 py-2 flex items-center gap-2">
                  <Loader2 className="size-3.5 animate-spin" />
                  AI is reading your {ocrReading === 'AADHAAR' ? 'Aadhaar' : 'PAN'} photo and filling the details...
                </p>
              )}
              <p className="text-[10px] text-muted-foreground">JPG/PNG up to 2MB each. Upload the Aadhaar front or PAN photo and StayEg AI auto-fills name, ID numbers and address. Documents are reviewed by the StayEg team, never shared with PG owners.</p>
            </div>

            <div className="flex items-start gap-2.5 bg-muted/50 rounded-xl p-3">
              <Checkbox
                id="kyc-terms"
                checked={kycForm.termsAccepted}
                onCheckedChange={(checked) => setKycForm((f) => ({ ...f, termsAccepted: !!checked }))}
                className="mt-0.5"
              />
              <label htmlFor="kyc-terms" className="text-[11px] text-muted-foreground leading-relaxed cursor-pointer">
                I confirm the information provided is accurate and consent to StayEg verifying it for PG booking purposes.
              </label>
            </div>

            {kycError && (
              <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                <AlertCircle className="size-3.5 shrink-0" /> {kycError}
              </p>
            )}

            <Button
              onClick={handleKycSubmit}
              disabled={kycSubmitting}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white font-semibold"
            >
              {kycSubmitting ? (
                <><Loader2 className="size-4 animate-spin mr-1.5" /> Submitting...</>
              ) : (
                <><CheckCircle2 className="size-4 mr-1.5" /> Submit KYC</>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---- Logout Confirmation ---- */}
      <AlertDialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">Logout?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              You&apos;ll be signed out of your account. Your saved listings will be cleared.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-9 text-xs rounded-lg">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleLogout} className="h-9 text-xs bg-red-600 hover:bg-red-700 text-white rounded-lg">
              Logout
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ---- Rate the App dialog (submits to /api/app-feedback) ---- */}
      <Dialog open={rateOpen} onOpenChange={setRateOpen}>
        <DialogContent className="max-w-[90vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base flex items-center gap-2">
              <Star className="size-4 text-amber-500 fill-amber-500" /> Rate StayEg
            </DialogTitle>
            <DialogDescription className="text-xs">
              Your rating goes straight to the product team — it decides what we build next.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-1">
            <div className="flex items-center justify-center gap-2" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  role="radio"
                  aria-checked={rateStars === n}
                  aria-label={`${n} star${n === 1 ? '' : 's'}`}
                  onClick={() => setRateStars(n)}
                  className="p-1 transition-transform hover:scale-110 active:scale-95"
                >
                  <Star
                    className={`size-8 ${n <= rateStars ? 'text-amber-500 fill-amber-500' : 'text-muted-foreground/40'}`}
                  />
                </button>
              ))}
            </div>
            <p className="text-center text-xs font-medium text-muted-foreground">
              {rateStars === 5 ? 'Love it! Tell us what works best' : rateStars >= 3 ? 'Good — what can we improve?' : 'Sorry! Tell us what went wrong'}
            </p>
            <Textarea
              value={rateText}
              onChange={(e) => setRateText(e.target.value.slice(0, 500))}
              placeholder="Optional — share details about your experience"
              className="min-h-[72px] text-sm rounded-xl"
              aria-label="Your feedback"
            />
            <Button
              className="w-full h-10 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal text-white text-sm font-medium"
              onClick={submitRating}
              disabled={rateSubmitting}
            >
              {rateSubmitting ? <Loader2 className="size-4 animate-spin" /> : `Submit ${rateStars}-star rating`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
