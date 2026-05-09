'use client';

import { useState, useEffect, useRef } from 'react';
import {
  User, Phone, Mail, MapPin, Building2, CreditCard, Globe, Clock,
  ArrowLeft, Save, Loader2, Shield, FileText, Wallet, Banknote, RefreshCw,
  Camera, Check, X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAppStore } from '@/store/use-app-store';
import { authFetch } from '@/lib/api-client';
import { toast } from 'sonner';

interface ProfileSettings {
  businessName: string;
  businessPhone: string;
  businessEmail: string;
  businessAddress: string;
  gstNumber: string;
  panNumber: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  upiId: string;
  language: string;
  timezone: string;
}

const DEFAULT_PROFILE: ProfileSettings = {
  businessName: '',
  businessPhone: '',
  businessEmail: '',
  businessAddress: '',
  gstNumber: '',
  panNumber: '',
  bankName: '',
  bankAccount: '',
  bankIfsc: '',
  upiId: '',
  language: 'en',
  timezone: 'Asia/Kolkata',
};

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'kn', label: 'Kannada' },
  { value: 'te', label: 'Telugu' },
  { value: 'ta', label: 'Tamil' },
  { value: 'mr', label: 'Marathi' },
];

const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'India (IST) UTC+5:30' },
  { value: 'Asia/Dubai', label: 'Dubai (GST) UTC+4:00' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT) UTC+8:00' },
  { value: 'America/New_York', label: 'New York (EST) UTC-5:00' },
  { value: 'Europe/London', label: 'London (GMT) UTC+0:00' },
];

export default function OwnerProfileSettings() {
  const { setCurrentView, currentUser, setCurrentUser } = useAppStore();
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'business' | 'banking' | 'preferences'>('business');
  
  // Avatar upload state
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load saved settings
  useEffect(() => {
    // Set initial avatar from current user
    if (currentUser?.avatar) {
      setAvatarPreview(currentUser.avatar);
    }

    const saved = localStorage.getItem('stayeg_owner_profile');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setProfile({ ...DEFAULT_PROFILE, ...parsed });
      } catch { /* use defaults */ }
    }
    authFetch('/api/owner-settings?section=profile')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        // Read from both 'config' and 'settings' keys (API now returns both)
        const payload = data?.config || data?.settings;
        if (payload && typeof payload === 'object') {
          setProfile({ ...DEFAULT_PROFILE, ...payload });
        }
      })
      .catch(() => { /* use local */ })
      .finally(() => setLoading(false));
  }, [currentUser]);

  const saveSettings = async () => {
    setSaving(true);
    try {
      const res = await authFetch('/api/owner-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section: 'profile', config: profile, settings: profile }),
      });
      if (res.ok) {
        localStorage.setItem('stayeg_owner_profile', JSON.stringify(profile));
        toast.success('Profile settings saved successfully!');
      } else {
        const errData = await res.json().catch(() => ({}));
        toast.error(errData?.error || 'Failed to save settings. Please try again.');
      }
    } catch {
      toast.error('Failed to save settings. Check your connection.');
    } finally {
      setSaving(false);
    }
  };

  const updateField = (key: keyof ProfileSettings, value: string) => {
    const updated = { ...profile, [key]: value };
    setProfile(updated);
    localStorage.setItem('stayeg_owner_profile', JSON.stringify(updated));
  };

  // Avatar upload handler
  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (JPG, PNG, etc.)');
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be less than 5MB');
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      setAvatarPreview(dataUrl);
    };
    reader.readAsDataURL(file);

    // Upload to Supabase Storage via our upload API
    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('bucket', 'avatars');
      formData.append('path', `owners/${currentUser?.id || 'unknown'}`);

      const uploadRes = await authFetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (uploadRes.ok) {
        const uploadData = await uploadRes.json();
        const publicUrl = uploadData.url;

        // Now save the URL to user profile in database
        const res = await authFetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ avatar: publicUrl }),
        });

        if (res.ok) {
          const data = await res.json();
          if (currentUser) {
            const updatedAvatar = data?.user?.avatar || publicUrl;
            setCurrentUser({ ...currentUser, avatar: updatedAvatar });
            setAvatarPreview(updatedAvatar);
          }
          toast.success('Profile photo updated!');
        } else if (res.status === 401) {
          toast.error('Session expired! Please log out and log in again.');
          setTimeout(() => useAppStore.getState().logout(), 1500);
          setAvatarPreview(currentUser?.avatar || null);
        } else {
          toast.error('Photo uploaded but failed to save to profile. Try again.');
          setAvatarPreview(currentUser?.avatar || null);
        }
      } else if (uploadRes.status === 401) {
        toast.error('Session expired! Please log out and log in again.');
        setTimeout(() => useAppStore.getState().logout(), 1500);
        setAvatarPreview(currentUser?.avatar || null);
      } else {
        const errData = await uploadRes.json().catch(() => ({}));
        toast.error(errData?.error || 'Failed to upload photo. Check file size (max 5MB) and try again.');
        setAvatarPreview(currentUser?.avatar || null);
      }
    } catch {
      toast.error('Failed to upload photo. Check your connection.');
      setAvatarPreview(currentUser?.avatar || null);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const removeAvatar = async () => {
    setAvatarPreview(null);
    setUploadingAvatar(true);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar: '' }),
      });
      if (res.ok && currentUser) {
        setCurrentUser({ ...currentUser, avatar: '' });
        toast.success('Profile photo removed');
      }
    } catch {
      toast.error('Failed to remove photo');
    } finally {
      setUploadingAvatar(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <div className="h-8 w-64 rounded-lg animate-pulse bg-muted" />
        <div className="h-48 rounded-xl animate-pulse bg-muted" />
        <div className="h-64 rounded-xl animate-pulse bg-muted" />
      </div>
    );
  }

  const tabs = [
    { key: 'business' as const, label: 'Business Info', icon: Building2 },
    { key: 'banking' as const, label: 'Banking & UPI', icon: Wallet },
    { key: 'preferences' as const, label: 'Preferences', icon: Globe },
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Hidden file input for avatar upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleAvatarChange}
      />

      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setCurrentView('OWNER_DASHBOARD')}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-foreground">Profile Settings</h1>
          <p className="text-muted-foreground mt-0.5">Manage your business profile & preferences</p>
        </div>
      </div>

      {/* Account Info Card with Avatar Upload */}
      <Card className="border-brand-teal/20">
        <CardContent className="p-4">
          <div className="flex items-center gap-4">
            {/* Avatar with Upload */}
            <div className="relative group cursor-pointer" onClick={handleAvatarClick}>
              <div className="size-20 rounded-full overflow-hidden bg-gradient-to-br from-brand-deep to-brand-teal flex items-center justify-center ring-2 ring-brand-teal/20 ring-offset-2 ring-offset-background">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Profile" className="size-full object-cover" />
                ) : (
                  <User className="size-8 text-white" />
                )}
              </div>
              {/* Upload overlay */}
              <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                {uploadingAvatar ? (
                  <Loader2 className="size-5 text-white animate-spin" />
                ) : (
                  <Camera className="size-5 text-white" />
                )}
              </div>
              {/* Upload status indicator */}
              {uploadingAvatar && (
                <div className="absolute -bottom-1 -right-1 size-5 rounded-full bg-amber-500 flex items-center justify-center ring-2 ring-background">
                  <Loader2 className="size-3 text-white animate-spin" />
                </div>
              )}
              {!uploadingAvatar && avatarPreview && (
                <button
                  onClick={(e) => { e.stopPropagation(); removeAvatar(); }}
                  className="absolute -bottom-1 -right-1 size-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center ring-2 ring-background hover:bg-destructive/80 transition-colors"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-foreground text-lg">{currentUser?.name || 'Owner'}</h3>
              <p className="text-sm text-muted-foreground truncate">{currentUser?.email || ''}</p>
              <div className="flex items-center gap-2 mt-1.5">
                <Badge className="bg-brand-teal/10 text-brand-teal text-[10px] px-2 py-0">
                  {currentUser?.role || 'OWNER'}
                </Badge>
                {currentUser?.phone && (
                  <span className="text-xs text-muted-foreground">{currentUser.phone}</span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">
                Click on photo to upload or change your profile picture
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted/50 rounded-xl p-1">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === tab.key
                ? 'bg-background text-brand-teal shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <tab.icon className="size-4" />
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Business Info Tab */}
      {activeTab === 'business' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="size-4 text-brand-teal" />
              Business Information
            </CardTitle>
            <CardDescription>Details shown to tenants and on your PG listings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Business / PG Brand Name</Label>
              <Input
                placeholder="e.g. Green Valley Stays"
                value={profile.businessName}
                onChange={(e) => updateField('businessName', e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Phone className="size-3.5 text-muted-foreground" />
                  Business Phone
                </Label>
                <Input
                  placeholder="+91 98765 43210"
                  value={profile.businessPhone}
                  onChange={(e) => updateField('businessPhone', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Mail className="size-3.5 text-muted-foreground" />
                  Business Email
                </Label>
                <Input
                  type="email"
                  placeholder="owner@greenvalleypg.com"
                  value={profile.businessEmail}
                  onChange={(e) => updateField('businessEmail', e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <MapPin className="size-3.5 text-muted-foreground" />
                Business Address
              </Label>
              <Textarea
                placeholder="Full business address for invoices and listings"
                value={profile.businessAddress}
                onChange={(e) => updateField('businessAddress', e.target.value)}
                rows={2}
                className="resize-none"
              />
            </div>
            <Separator />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <FileText className="size-3.5 text-muted-foreground" />
                  GST Number (Optional)
                </Label>
                <Input
                  placeholder="22AAAAA0000A1Z5"
                  value={profile.gstNumber}
                  onChange={(e) => updateField('gstNumber', e.target.value.toUpperCase())}
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <CreditCard className="size-3.5 text-muted-foreground" />
                  PAN Number (Optional)
                </Label>
                <Input
                  placeholder="ABCDE1234F"
                  value={profile.panNumber}
                  onChange={(e) => updateField('panNumber', e.target.value.toUpperCase())}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Banking Tab */}
      {activeTab === 'banking' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Banknote className="size-4 text-brand-teal" />
              Banking & UPI Details
            </CardTitle>
            <CardDescription>Used for rent collection receipts and payment references</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Shield className="size-4 text-blue-600 shrink-0" />
              <p className="text-xs text-blue-700">
                Your banking details are stored securely and only used for generating payment receipts. 
                StayEg never stores or processes actual payments.
              </p>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Wallet className="size-3.5 text-muted-foreground" />
                UPI ID
              </Label>
              <Input
                placeholder="owner@upi"
                value={profile.upiId}
                onChange={(e) => updateField('upiId', e.target.value.toLowerCase())}
              />
              <p className="text-xs text-muted-foreground">Displayed on rent receipts so tenants can pay directly</p>
            </div>

            <Separator />
            <p className="text-sm font-medium text-foreground">Bank Account Details (for receipts)</p>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>Bank Name</Label>
                <Input
                  placeholder="e.g. State Bank of India"
                  value={profile.bankName}
                  onChange={(e) => updateField('bankName', e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Account Number</Label>
                  <Input
                    placeholder="12345678901234"
                    value={profile.bankAccount}
                    onChange={(e) => updateField('bankAccount', e.target.value.replace(/\D/g, '').slice(0, 18) )}
                  />
                </div>
                <div className="space-y-2">
                  <Label>IFSC Code</Label>
                  <Input
                    placeholder="SBIN0001234"
                    value={profile.bankIfsc}
                    onChange={(e) => updateField('bankIfsc', e.target.value.toUpperCase())}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Preferences Tab */}
      {activeTab === 'preferences' && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Globe className="size-4 text-brand-teal" />
              Preferences
            </CardTitle>
            <CardDescription>Language, timezone, and display settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Globe className="size-3.5 text-muted-foreground" />
                Language
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.value}
                    onClick={() => updateField('language', lang.value)}
                    className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-all border ${
                      profile.language === lang.value
                        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                        : 'border-border text-muted-foreground hover:border-brand-teal/50 hover:text-foreground'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Clock className="size-3.5 text-muted-foreground" />
                Timezone
              </Label>
              <div className="space-y-2">
                {TIMEZONES.map((tz) => (
                  <button
                    key={tz.value}
                    onClick={() => updateField('timezone', tz.value)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-lg text-sm transition-all border ${
                      profile.timezone === tz.value
                        ? 'border-brand-teal bg-brand-teal/10 text-brand-teal'
                        : 'border-border text-muted-foreground hover:border-brand-teal/50 hover:text-foreground'
                    }`}
                  >
                    <span>{tz.label}</span>
                    {profile.timezone === tz.value && (
                      <Badge className="bg-brand-teal text-white text-[10px] px-2 py-0">Active</Badge>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Save Button */}
      <div className="sticky bottom-20 md:bottom-0 bg-background/90 backdrop-blur-sm py-3 -mx-4 px-4 md:-mx-6 md:px-6 border-t border-border/50">
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              setProfile(DEFAULT_PROFILE);
              localStorage.setItem('stayeg_owner_profile', JSON.stringify(DEFAULT_PROFILE));
              toast.success('Settings reset to defaults');
            }}
          >
            <RefreshCw className="size-4 mr-2" />Reset
          </Button>
          <Button
            className="flex-[2] bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
            onClick={saveSettings}
            disabled={saving}
          >
            {saving ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Save className="size-4 mr-2" />}
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </div>
    </div>
  );
}
