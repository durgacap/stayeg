'use client';

import { useState, useEffect, use } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2, MapPin, Star, BedDouble, Users, Wifi, Snowflake, UtensilsCrossed, Shirt, Car, Dumbbell, Camera, Zap, Thermometer, BookOpen, Archive, Sparkles, Tv, Refrigerator,
  Phone, Mail, User, CalendarDays, IndianRupee, Shield, Check, Loader2, AlertCircle, ChevronDown, Send,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';

interface RoomData { id: string; roomCode: string; roomType: string; floor: number; hasAC: boolean; hasAttachedBath: boolean; beds: BedData[]; }
interface BedData { id: string; bedNumber: number; status: string; price: number | null; }
interface PGData {
  id: string; ownerId: string; name: string; description: string | null; address: string; city: string;
  gender: string; price: number; securityDeposit: number; rating: number; totalReviews: number;
  totalBeds: number; availableBeds: number; amenitiesList: string[]; imagesList: string[];
  rooms: RoomData[];
}

const AMENITY_ICONS: Record<string, React.ElementType> = { wifi: Wifi, ac: Snowflake, food: UtensilsCrossed, laundry: Shirt, parking: Car, gym: Dumbbell, cctv: Camera, power_backup: Zap, water_heater: Thermometer, study_table: BookOpen, wardrobe: Archive, housekeeping: Sparkles, tv: Tv, refrigerator: Refrigerator };

export default function JoinPGPage({ params }: { params: Promise<{ pgId: string }> }) {
  const { pgId } = use(params);
  const [pg, setPg] = useState<PGData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [occupation, setOccupation] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [address, setAddress] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [selectedBedId, setSelectedBedId] = useState('');
  const [notes, setNotes] = useState('');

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

  const roomsWithBeds = (pg?.rooms || []).filter((r: RoomData) => r.beds?.some((b: BedData) => b.status === 'AVAILABLE'));
  const selectedRoom = roomsWithBeds.find((r: RoomData) => r.id === selectedRoomId);
  const availableBeds = selectedRoom?.beds?.filter((b: BedData) => b.status === 'AVAILABLE') || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim() || !phone.trim()) {
      setFormError('Name and phone number are required');
      return;
    }

    setSubmitting(true);
    try {
      if (!pg) {
        setFormError('PG details not loaded. Please try again.');
        return;
      }
      // Create tenant record linked to this PG's owner
      const tenantRes = await fetch('/api/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: pg.ownerId,
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          gender: gender || undefined,
          age: age ? Number(age) : undefined,
          occupation: occupation.trim() || undefined,
          emergencyContact: emergencyContact.trim() || undefined,
          emergencyPhone: emergencyPhone.trim() || undefined,
          address: address.trim() || undefined,
          rentAmount: availableBeds.find((b: BedData) => b.id === selectedBedId)?.price || pg.price || undefined,
          securityDeposit: pg.securityDeposit || undefined,
          checkInDate: new Date().toISOString(),
          pgId,
          roomId: selectedRoomId || undefined,
          bedId: selectedBedId || undefined,
          status: 'ACTIVE',
          notes: notes.trim() || undefined,
        }),
      });

      if (!tenantRes.ok) {
        const errData = await tenantRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to submit');
      }

      setSubmitted(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
        <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-[300px] rounded-2xl" />
          <Skeleton className="h-[200px] rounded-2xl" />
          <Skeleton className="h-[400px] rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !pg) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center px-4">
        <Card className="max-w-md w-full rounded-2xl border-destructive/20">
          <CardContent className="p-8 text-center">
            <div className="size-16 bg-red-50 dark:bg-red-900/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="size-8 text-red-500" />
            </div>
            <h2 className="text-xl font-bold text-foreground">PG Not Found</h2>
            <p className="text-muted-foreground mt-2">{error || 'This QR code is invalid or the PG has been removed.'}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 flex items-center justify-center px-4">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 15 }}>
          <Card className="max-w-md w-full rounded-2xl">
            <CardContent className="p-8 text-center">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2, type: 'spring' }} className="size-20 bg-green-50 dark:bg-green-900/20 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="size-10 text-green-500" />
              </motion.div>
              <h2 className="text-2xl font-bold text-foreground">Welcome to {pg.name}!</h2>
              <p className="text-muted-foreground mt-2">Your details have been submitted successfully. The PG owner will contact you shortly.</p>
              <p className="text-sm text-muted-foreground mt-4">Thank you for choosing StayEg</p>
              <div className="mt-6 p-3 bg-brand-teal/5 rounded-xl border border-brand-teal/10">
                <p className="text-xs text-brand-teal font-medium">StayEg — India&apos;s Smart PG Ecosystem</p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <div className="max-w-2xl mx-auto px-4 py-6 sm:py-8 space-y-6 pb-20">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 bg-brand-teal/10 text-brand-teal px-4 py-1.5 rounded-full text-xs font-medium">
            <Building2 className="size-3.5" />StayEg Smart Entry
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
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold text-foreground">{pg.name}</h2>
                {pg.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{pg.description}</p>}
              </div>
              <div className="flex items-center gap-1 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-full shrink-0">
                <Star className="size-3.5 text-amber-500 fill-amber-500" />
                <span className="text-sm font-semibold text-amber-700 dark:text-amber-400">{pg.rating}</span>
                <span className="text-xs text-muted-foreground">({pg.totalReviews})</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <IndianRupee className="size-4 text-brand-teal mx-auto" />
                <p className="text-lg font-bold text-foreground mt-1">₹{pg.price.toLocaleString('en-IN')}</p>
                <p className="text-[10px] text-muted-foreground">per month</p>
              </div>
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <BedDouble className="size-4 text-blue-500 mx-auto" />
                <p className="text-lg font-bold text-foreground mt-1">{pg.availableBeds}</p>
                <p className="text-[10px] text-muted-foreground">beds available</p>
              </div>
              <div className="bg-muted/50 rounded-xl p-3 text-center">
                <Shield className="size-4 text-green-500 mx-auto" />
                <p className="text-lg font-bold text-foreground mt-1">₹{pg.securityDeposit.toLocaleString('en-IN')}</p>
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
              <Badge variant="outline" className={`px-3 py-1 rounded-full text-xs ${pg.gender === 'MALE' ? 'border-blue-200 text-blue-600 bg-blue-50 dark:bg-blue-900/20' : pg.gender === 'FEMALE' ? 'border-pink-200 text-pink-600 bg-pink-50 dark:bg-pink-900/20' : 'border-purple-200 text-purple-600 bg-purple-50 dark:bg-purple-900/20'}`}>
                <Users className="size-3 mr-1" />{pg.gender}
              </Badge>
            )}
          </CardContent>
        </Card>

        {/* Tenant Registration Form */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="rounded-2xl">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <div className="size-8 bg-brand-teal/10 rounded-lg flex items-center justify-center">
                  <User className="size-4 text-brand-teal" />
                </div>
                Tenant Registration
              </CardTitle>
              <p className="text-sm text-muted-foreground -mt-1">Fill in your details to join this PG</p>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {formError && (
                  <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
                    <AlertCircle className="size-4 shrink-0" /><span>{formError}</span>
                  </div>
                )}

                {/* Personal Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="name">Full Name <span className="text-red-500">*</span></Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input id="name" placeholder="Enter your full name" value={name} onChange={e => setName(e.target.value)} className="pl-10" required />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Phone Number <span className="text-red-500">*</span></Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input id="phone" type="tel" placeholder="+91 98765 43210" value={phone} onChange={e => setPhone(e.target.value)} className="pl-10" required />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                      <Input id="email" type="email" placeholder="you@email.com" value={email} onChange={e => setEmail(e.target.value)} className="pl-10" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Gender</Label>
                    <Select value={gender} onValueChange={setGender}>
                      <SelectTrigger><SelectValue placeholder="Select gender" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MALE">Male</SelectItem>
                        <SelectItem value="FEMALE">Female</SelectItem>
                        <SelectItem value="OTHER">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="age">Age</Label>
                    <Input id="age" type="number" placeholder="25" value={age} onChange={e => setAge(e.target.value)} />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="occupation">Occupation</Label>
                    <Input id="occupation" placeholder="Software Engineer, Student, etc." value={occupation} onChange={e => setOccupation(e.target.value)} />
                  </div>
                </div>

                <Separator />

                {/* Room & Bed Selection */}
                {roomsWithBeds.length > 0 && (
                  <>
                    <div>
                      <p className="text-sm font-semibold text-foreground mb-2">Select Room & Bed</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <Label>Room</Label>
                          <Select value={selectedRoomId} onValueChange={v => { setSelectedRoomId(v); setSelectedBedId(''); }}>
                            <SelectTrigger><SelectValue placeholder="Choose a room" /></SelectTrigger>
                            <SelectContent>
                              {roomsWithBeds.map((room: RoomData) => (
                                <SelectItem key={room.id} value={room.id}>
                                  {room.roomCode} ({room.roomType}) — {room.beds.filter((b: BedData) => b.status === 'AVAILABLE').length} beds free
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {selectedRoomId && (
                          <div className="space-y-1.5">
                            <Label>Bed</Label>
                            <Select value={selectedBedId} onValueChange={setSelectedBedId}>
                              <SelectTrigger><SelectValue placeholder="Choose a bed" /></SelectTrigger>
                              <SelectContent>
                                {availableBeds.map((bed: BedData) => (
                                  <SelectItem key={bed.id} value={bed.id}>
                                    Bed #{bed.bedNumber} {bed.price ? `— ₹${bed.price.toLocaleString('en-IN')}/mo` : ''}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    </div>
                    <Separator />
                  </>
                )}

                {/* Emergency Contact */}
                <div>
                  <p className="text-sm font-semibold text-foreground mb-2">Emergency Contact</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="econtact">Contact Name</Label>
                      <Input id="econtact" placeholder="Parent / Guardian name" value={emergencyContact} onChange={e => setEmergencyContact(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="ephone">Contact Phone</Label>
                      <Input id="ephone" type="tel" placeholder="+91 98765 43210" value={emergencyPhone} onChange={e => setEmergencyPhone(e.target.value)} />
                    </div>
                  </div>
                </div>

                {/* Address */}
                <div className="space-y-1.5">
                  <Label htmlFor="address">Permanent Address</Label>
                  <Input id="address" placeholder="Your home address" value={address} onChange={e => setAddress(e.target.value)} />
                </div>

                {/* Notes */}
                <div className="space-y-1.5">
                  <Label htmlFor="notes">Additional Notes</Label>
                  <textarea id="notes" className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none" placeholder="Any special requirements or preferences..." value={notes} onChange={e => setNotes(e.target.value)} />
                </div>

                {/* Submit */}
                <Button type="submit" disabled={submitting || !name.trim() || !phone.trim()} className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white rounded-xl h-12 text-base font-semibold shadow-lg">
                  {submitting ? <Loader2 className="size-5 mr-2 animate-spin" /> : <Send className="size-5 mr-2" />}
                  {submitting ? 'Submitting...' : 'Submit & Join PG'}
                </Button>

                <p className="text-[10px] text-center text-muted-foreground">By submitting, you agree to the PG terms. The owner will review and confirm your stay.</p>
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
