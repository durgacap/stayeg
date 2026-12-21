'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, MapPin, Star, Users, BedDouble, Wifi, CheckCircle2,
  Loader2, Home, User, Phone, Mail, Briefcase, Shield, AlertCircle,
  ChevronRight, IndianRupee, QrCode,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/use-app-store';

interface PGDetails {
  id: string;
  name: string;
  description?: string;
  address: string;
  city: string;
  gender: string;
  price: number;
  securityDeposit: number;
  amenities: string;
  images: string;
  rating: number;
  totalReviews: number;
  status: string;
  isVerified: boolean;
  rooms?: { beds?: { status: string }[] }[];
  totalBeds?: number;
  availableBeds?: number;
  amenitiesList?: string[];
  imagesList?: string[];
}

const AMENITY_ICONS: Record<string, string> = {
  wifi: '📶', ac: '❄️', food: '🍽️', laundry: '👕', parking: '🅿️',
  cctv: '📹', power_backup: '⚡', water_heater: '🔥', study_table: '📚',
  housekeeping: '🧹', gym: '🏋️', common_room: '🛋️', tv: '📺',
  refrigerator: '🧊', wardrobe: '🗄️',
};

export default function QRJoinPage() {
  const searchParams = useSearchParams();
  const { selectedPG, setCurrentView, showToast } = useAppStore();
  const [pgId, setPgId] = useState<string>('');
  const [pg, setPg] = useState<PGDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    gender: '',
    age: '',
    occupation: '',
    emergencyContact: '',
    emergencyPhone: '',
    address: '',
  });

  // Resolve pgId on mount
  useEffect(() => {
    const queryPgId = searchParams.get('pgId');
    const storePgId = selectedPG?.id;
    const resolvedPgId = queryPgId || storePgId || '';
    setPgId(resolvedPgId);
  }, [searchParams, selectedPG]);

  // Fetch PG details
  const fetchPG = useCallback(async (id: string) => {
    if (!id) {
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/api/qr/${id}`);
      const json = await res.json();
      if (json.success && json.data) {
        setPg(json.data);
      } else {
        setError(json.error || 'PG not found');
      }
    } catch {
      setError('Failed to load PG details');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (pgId) fetchPG(pgId);
  }, [pgId, fetchPG]);

  const handleChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pgId) return;
    setError('');

    if (!formData.name.trim() || !formData.phone.trim()) {
      setError('Name and phone are required');
      return;
    }

    setSubmitting(true);
    try {
      // Use the existing /api/tenants endpoint with ownerId from PG data
      const ownerId = (pg as unknown as Record<string, unknown>).ownerId as string;
      if (!ownerId) {
        setError('PG owner information not found');
        setSubmitting(false);
        return;
      }

      const res = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          pgId,
          name: formData.name.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim() || undefined,
          gender: formData.gender || undefined,
          age: formData.age ? Number(formData.age) : undefined,
          occupation: formData.occupation.trim() || undefined,
          emergencyContact: formData.emergencyContact.trim() || undefined,
          emergencyPhone: formData.emergencyPhone.trim() || undefined,
          address: formData.address.trim() || undefined,
          status: 'ACTIVE',
          checkInDate: new Date().toISOString(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSubmitted(true);
        showToast('Registration successful!');
      } else {
        setError(json.error || 'Registration failed');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = () => setCurrentView('LANDING');

  // Parse amenities for display
  const amenitiesList: string[] = pg?.amenitiesList || (typeof pg?.amenities === 'string' ? pg.amenities.split(',').filter(Boolean) : []);
  const imagesList: string[] = pg?.imagesList || (typeof pg?.images === 'string' ? pg.images.split(',').filter(Boolean) : []);

  // Loading state
  if (loading) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <div className="max-w-lg w-full space-y-4">
          <Skeleton className="h-8 w-64 mx-auto" />
          <Skeleton className="h-[200px] w-full rounded-xl" />
          <div className="space-y-3">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        </div>
      </div>
    );
  }

  // Error: PG not found
  if (error && !pg) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center max-w-md w-full"
        >
          <div className="size-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="size-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-foreground mb-2">PG Not Found</h2>
          <p className="text-muted-foreground mb-6">{error}</p>
          <Button
            onClick={handleBack}
            className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
          >
            <Home className="size-4 mr-2" />
            Back to Home
          </Button>
        </motion.div>
      </div>
    );
  }

  // Success state
  if (submitted && pg) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md w-full"
        >
          <div className="size-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="size-10 text-green-500" />
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">Welcome Aboard!</h2>
          <p className="text-muted-foreground mb-1">
            Your registration at <span className="font-semibold text-foreground">{pg.name}</span> is confirmed.
          </p>
          <p className="text-muted-foreground mb-6 text-sm">
            The PG owner has been notified. You will be contacted shortly for room assignment.
          </p>
          <Badge className="bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 mb-6 px-4 py-1.5">
            <CheckCircle2 className="size-3.5 mr-1.5" />
            Registration Successful
          </Badge>
          <div className="mt-6">
            <Button
              onClick={handleBack}
              className="bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white"
            >
              <Home className="size-4 mr-2" />
              Back to Home
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] p-4 md:p-6 max-w-2xl mx-auto">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between mb-6"
      >
        <div className="flex items-center gap-3">
          <div className="size-10 bg-gradient-to-br from-brand-deep to-brand-teal rounded-xl flex items-center justify-center shadow-sm">
            <QrCode className="size-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-foreground">Join PG</h1>
            <p className="text-sm text-muted-foreground">Scan QR &amp; register instantly</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleBack} className="text-muted-foreground hover:text-foreground">
          <Home className="size-4 mr-1.5" />
          <span className="hidden sm:inline">Home</span>
        </Button>
      </motion.div>

      {pg && (
        <AnimatePresence mode="wait">
          <motion.div
            key="join-form"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="space-y-5"
          >
            {/* PG Info Card */}
            <Card className="overflow-hidden rounded-xl border-0 shadow-sm">
              {imagesList.length > 0 && (
                <div className="relative h-40 md:h-48 bg-muted">
                  <img
                    src={imagesList[0]}
                    alt={pg.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4">
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg md:text-xl font-bold text-white">{pg.name}</h2>
                      {pg.isVerified && (
                        <Badge className="bg-brand-teal text-white border-0 text-[10px] px-1.5 py-0">
                          Verified
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              )}
              <CardContent className="p-4 space-y-3">
                {!imagesList.length && (
                  <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-foreground">{pg.name}</h2>
                    {pg.isVerified && (
                      <Badge className="bg-brand-teal text-white border-0 text-[10px] px-1.5 py-0">Verified</Badge>
                    )}
                  </div>
                )}
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" />
                  <span className="text-sm truncate">{pg.address}, {pg.city}</span>
                </div>

                {/* Quick stats */}
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div className="text-center p-2.5 rounded-xl bg-muted/50 border border-border">
                    <Star className="size-4 text-amber-500 mx-auto" />
                    <p className="text-sm font-bold text-foreground mt-1">{pg.rating}</p>
                    <p className="text-[10px] text-muted-foreground">{pg.totalReviews} reviews</p>
                  </div>
                  <div className="text-center p-2.5 rounded-xl bg-muted/50 border border-border">
                    <BedDouble className="size-4 text-brand-teal mx-auto" />
                    <p className="text-sm font-bold text-foreground mt-1">{pg.availableBeds ?? '—'}</p>
                    <p className="text-[10px] text-muted-foreground">Available</p>
                  </div>
                  <div className="text-center p-2.5 rounded-xl bg-muted/50 border border-border">
                    <IndianRupee className="size-4 text-brand-deep mx-auto" />
                    <p className="text-sm font-bold text-foreground mt-1">{pg.price.toLocaleString()}</p>
                    <p className="text-[10px] text-muted-foreground">/month</p>
                  </div>
                </div>

                {/* Gender & Description */}
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline" className="text-xs">
                    <Users className="size-3 mr-1" />
                    {pg.gender}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    <Shield className="size-3 mr-1" />
                    Security: ₹{pg.securityDeposit.toLocaleString()}
                  </Badge>
                </div>

                {pg.description && (
                  <p className="text-sm text-muted-foreground mt-2 line-clamp-2">{pg.description}</p>
                )}

                {/* Amenities */}
                {amenitiesList.length > 0 && (
                  <div className="mt-3">
                    <h4 className="text-xs font-semibold text-foreground mb-2 uppercase tracking-wide">Amenities</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {amenitiesList.slice(0, 8).map((amenity) => (
                        <span
                          key={amenity}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-muted text-xs text-muted-foreground"
                        >
                          <span className="text-sm">{AMENITY_ICONS[amenity] || '✨'}</span>
                          {amenity.replace(/_/g, ' ')}
                        </span>
                      ))}
                      {amenitiesList.length > 8 && (
                        <span className="inline-flex items-center px-2 py-1 rounded-lg bg-muted text-xs text-muted-foreground">
                          +{amenitiesList.length - 8} more
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Registration Form */}
            <Card className="rounded-xl border-0 shadow-sm">
              <CardHeader className="pb-3 px-4 pt-4">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <User className="size-4 text-brand-teal" />
                  Register as Tenant
                </CardTitle>
                <p className="text-xs text-muted-foreground">Fill in your details to join this PG</p>
              </CardHeader>
              <CardContent className="px-4 pb-4">
                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="flex items-center gap-2 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 text-sm"
                    >
                      <AlertCircle className="size-4 shrink-0" />
                      {error}
                    </motion.div>
                  )}

                  {/* Name */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-name" className="text-sm font-medium">
                      Full Name <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="qr-name"
                        placeholder="Enter your full name"
                        value={formData.name}
                        onChange={(e) => handleChange('name', e.target.value)}
                        className="pl-9 h-11 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-phone" className="text-sm font-medium">
                      Phone Number <span className="text-red-500">*</span>
                    </Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="qr-phone"
                        type="tel"
                        placeholder="+91 XXXXX XXXXX"
                        value={formData.phone}
                        onChange={(e) => handleChange('phone', e.target.value)}
                        className="pl-9 h-11 rounded-lg"
                        required
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-email" className="text-sm font-medium">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="qr-email"
                        type="email"
                        placeholder="your@email.com"
                        value={formData.email}
                        onChange={(e) => handleChange('email', e.target.value)}
                        className="pl-9 h-11 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Gender & Age Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-sm font-medium">Gender</Label>
                      <Select value={formData.gender} onValueChange={(v) => handleChange('gender', v)}>
                        <SelectTrigger className="h-11 rounded-lg">
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MALE">Male</SelectItem>
                          <SelectItem value="FEMALE">Female</SelectItem>
                          <SelectItem value="OTHER">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="qr-age" className="text-sm font-medium">Age</Label>
                      <Input
                        id="qr-age"
                        type="number"
                        placeholder="Age"
                        min="16"
                        max="80"
                        value={formData.age}
                        onChange={(e) => handleChange('age', e.target.value)}
                        className="h-11 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Occupation */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-occupation" className="text-sm font-medium">Occupation</Label>
                    <div className="relative">
                      <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input
                        id="qr-occupation"
                        placeholder="e.g., Software Engineer, Student"
                        value={formData.occupation}
                        onChange={(e) => handleChange('occupation', e.target.value)}
                        className="pl-9 h-11 rounded-lg"
                      />
                    </div>
                  </div>

                  <Separator />

                  {/* Emergency Contact */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                      <Shield className="size-3.5" />
                      Emergency Contact Details
                    </Label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="qr-ec-name" className="text-sm font-medium">Contact Name</Label>
                      <Input
                        id="qr-ec-name"
                        placeholder="Guardian name"
                        value={formData.emergencyContact}
                        onChange={(e) => handleChange('emergencyContact', e.target.value)}
                        className="h-11 rounded-lg"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="qr-ec-phone" className="text-sm font-medium">Contact Phone</Label>
                      <Input
                        id="qr-ec-phone"
                        type="tel"
                        placeholder="+91 XXXXX XXXXX"
                        value={formData.emergencyPhone}
                        onChange={(e) => handleChange('emergencyPhone', e.target.value)}
                        className="h-11 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Address */}
                  <div className="space-y-1.5">
                    <Label htmlFor="qr-address" className="text-sm font-medium">Current Address</Label>
                    <Input
                      id="qr-address"
                      placeholder="Your current address"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                      className="h-11 rounded-lg"
                    />
                  </div>

                  {/* Submit */}
                  <Button
                    type="submit"
                    disabled={submitting || !formData.name.trim() || !formData.phone.trim()}
                    className="w-full h-12 rounded-xl bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white text-sm font-semibold shadow-sm transition-all"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 mr-2 animate-spin" />
                        Registering...
                      </>
                    ) : (
                      <>
                        Register &amp; Join PG
                        <ChevronRight className="size-4 ml-1" />
                      </>
                    )}
                  </Button>

                  <p className="text-[11px] text-muted-foreground text-center">
                    By registering, you agree to the PG&apos;s terms and conditions.
                    Your information will be shared with the PG owner.
                  </p>
                </form>
              </CardContent>
            </Card>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
