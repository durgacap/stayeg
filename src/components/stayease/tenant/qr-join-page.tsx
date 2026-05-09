'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Building2, MapPin, Star, Users, CheckCircle2, Loader2, CalendarDays, User, Mail, Phone, ArrowLeft,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAppStore } from '@/store/use-app-store';

export default function QRJoinPage() {
  const { qrJoinPgId, showToast, setCurrentView, setQrJoinPgId } = useAppStore();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    checkInDate: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const { data: pg, isLoading } = useQuery({
    queryKey: ['qr-pg', qrJoinPgId],
    queryFn: async () => {
      if (!qrJoinPgId) return null;
      const res = await fetch(`/api/qr/${qrJoinPgId}`);
      if (!res.ok) throw new Error('PG not found');
      return res.json();
    },
    enabled: !!qrJoinPgId,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.email || !formData.phone || !formData.checkInDate) {
      showToast('Please fill all required fields');
      return;
    }

    setIsSubmitting(true);
    try {
      // Create user first
      const userRes = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          role: 'TENANT',
        }),
      });
      if (!userRes.ok) throw new Error('Failed to create user');
      const user = await userRes.json();

      // Find an available bed in the PG
      const pgRooms: any[] = (pg as any)?.rooms || [];
      if (pgRooms.length > 0) {
        let availableBed: any = null;
        for (const room of pgRooms) {
          const bed = (room.beds || []).find((b: any) => b.status === 'AVAILABLE');
          if (bed) {
            availableBed = bed;
            break;
          }
        }

        if (availableBed) {
          const bookingRes = await fetch('/api/bookings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: user.id,
              pgId: qrJoinPgId,
              bedId: availableBed.id,
              checkInDate: formData.checkInDate,
              advancePaid: (pg as any)?.price || 0,
            }),
          });
          if (!bookingRes.ok) throw new Error('Failed to create booking');
        }
      }

      setIsSuccess(true);
      showToast('Welcome! Your booking request has been submitted.');
    } catch (error) {
      showToast('Failed to submit. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!qrJoinPgId) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-8 text-center">
            <Building2 className="size-12 text-muted-foreground mx-auto mb-4" />
            <h2 className="text-lg font-semibold text-foreground">No PG Selected</h2>
            <p className="text-sm text-muted-foreground mt-1">Please scan a valid QR code to join a PG.</p>
            <Button
              className="mt-4 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
              onClick={() => setCurrentView('LANDING')}
            >
              Go to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <Card className="max-w-md w-full border-green-200 bg-green-50 dark:bg-green-900/10">
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="size-8 text-green-600" />
              </div>
              <h2 className="text-xl font-bold text-foreground">Welcome Aboard! 🎉</h2>
              <p className="text-muted-foreground mt-2">Your booking request at {pg?.name} has been submitted successfully.</p>
              <p className="text-sm text-muted-foreground mt-1">The PG owner will review and confirm your booking shortly.</p>
              <Button
                className="mt-6 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
                onClick={() => {
                  setQrJoinPgId(null);
                  setCurrentView('LANDING');
                }}
              >
                Explore More PGs
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-[60vh] p-4 md:p-6">
      <div className="max-w-lg mx-auto space-y-6">
        <button
          onClick={() => { setQrJoinPgId(null); setCurrentView('LANDING'); }}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-4" />
          Back to Home
        </button>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-8 animate-spin text-brand-teal" />
          </div>
        ) : pg ? (
          <>
            {/* PG Info Card */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="border-brand-teal/20 overflow-hidden">
                <div className="h-32 bg-gradient-to-r from-brand-deep to-brand-teal relative">
                  <div className="absolute inset-0 bg-black/20" />
                  <div className="absolute bottom-3 left-4 flex items-center gap-2">
                    <Badge className="bg-white text-brand-deep font-semibold">
                      <Building2 className="size-3 mr-1" />
                      StayeG PG
                    </Badge>
                  </div>
                </div>
                <CardContent className="p-4 -mt-4">
                  <div className="bg-card rounded-lg p-4 shadow-sm border">
                    <h2 className="text-xl font-bold text-foreground">{pg.name}</h2>
                    <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {pg.address}, {pg.city}
                    </div>
                    <div className="flex items-center gap-4 mt-3">
                      <div className="flex items-center gap-1">
                        <Star className="size-4 fill-brand-sage text-brand-sage" />
                        <span className="text-sm font-medium text-foreground">{pg.rating || 'New'}</span>
                      </div>
                      <div className="text-sm font-semibold text-brand-teal">₹{pg.price?.toLocaleString('en-IN')}/mo</div>
                      {pg.totalReviews > 0 && (
                        <span className="text-xs text-muted-foreground">({pg.totalReviews} reviews)</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {pg.amenities?.slice(0, 5).map((a: string, i: number) => (
                        <Badge key={i} variant="outline" className="text-xs bg-brand-teal/10 text-brand-teal border-brand-teal/20">
                          {a}
                        </Badge>
                      ))}
                      {pg.amenities?.length > 5 && (
                        <Badge variant="outline" className="text-xs">+{pg.amenities.length - 5} more</Badge>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {/* Join Form */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="size-4 text-brand-teal" />
                    Join This PG
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="join-name" className="flex items-center gap-1">
                        <User className="size-3.5" /> Full Name *
                      </Label>
                      <Input
                        id="join-name"
                        placeholder="Enter your full name"
                        value={formData.name}
                        onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="join-email" className="flex items-center gap-1">
                        <Mail className="size-3.5" /> Email *
                      </Label>
                      <Input
                        id="join-email"
                        type="email"
                        placeholder="your@email.com"
                        value={formData.email}
                        onChange={e => setFormData(p => ({ ...p, email: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="join-phone" className="flex items-center gap-1">
                        <Phone className="size-3.5" /> Phone Number *
                      </Label>
                      <Input
                        id="join-phone"
                        type="tel"
                        placeholder="+91 XXXXX XXXXX"
                        value={formData.phone}
                        onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="join-date" className="flex items-center gap-1">
                        <CalendarDays className="size-3.5" /> Move-in Date *
                      </Label>
                      <Input
                        id="join-date"
                        type="date"
                        value={formData.checkInDate}
                        onChange={e => setFormData(p => ({ ...p, checkInDate: e.target.value }))}
                        min={new Date().toISOString().split('T')[0]}
                        required
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep hover:to-brand-teal text-white"
                      disabled={isSubmitting || !formData.name || !formData.email || !formData.phone || !formData.checkInDate}
                    >
                      {isSubmitting ? <Loader2 className="size-4 mr-2 animate-spin" /> : <CheckCircle2 className="size-4 mr-2" />}
                      {isSubmitting ? 'Submitting...' : 'Submit Join Request'}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </motion.div>
          </>
        ) : (
          <Card>
            <CardContent className="p-8 text-center">
              <Building2 className="size-12 text-muted-foreground mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-foreground">PG Not Found</h2>
              <p className="text-sm text-muted-foreground mt-1">The PG you are looking for does not exist or has been removed.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
