'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  User as UserIcon, Mail, Phone, MapPin, Briefcase, ShieldCheck,
  ShieldX, Clock, Camera, ChevronRight, LogOut, Bell, CreditCard,
  Building2, Star, FileText, Info, KeyRound, Lock, Eye, EyeOff,
  Wallet, Calendar, Home, HelpCircle, Share2, Heart, BadgeCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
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
import { useAppStore } from '@/store/use-app-store';
import { isDemoMode } from '@/lib/api-client';
import { toast } from '@/lib/toast';
import { staggerContainer, staggerItem, fadeIn, slideUp } from '@/lib/animations';
import type { AppView } from '@/lib/types';

// ---------------------------------------------------------------------------
// Profile Section Item
// ---------------------------------------------------------------------------
function ProfileItem({
  icon: Icon, label, value, action, iconColor = 'text-brand-teal',
}: {
  icon: typeof UserIcon;
  label: string;
  value?: string;
  action?: () => void;
  iconColor?: string;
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
      {action && <ChevronRight className="size-3.5 text-muted-foreground shrink-0" />}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function TenantProfile() {
  const { currentUser, logout, setCurrentView } = useAppStore();
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [notifications, setNotifications] = useState(true);
  const [emailUpdates, setEmailUpdates] = useState(true);
  const demo = isDemoMode();

  const user = currentUser;
  const kycStatus = (user as any)?.kycStatus || (user as any)?.kyc_status || 'NOT_STARTED';

  // Edit form state
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');
  const [editCity, setEditCity] = useState(user?.city || '');
  const [editOccupation, setEditOccupation] = useState((user as any)?.occupation || '');

  const handleSaveProfile = () => {
    toast.success('Profile updated successfully!');
    setEditDialogOpen(false);
  };

  const handleLogout = () => {
    logout();
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="px-4 pt-4 pb-24 space-y-4">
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
            onClick={() => setEditDialogOpen(true)}
            className="absolute bottom-0 right-0 size-7 rounded-full bg-brand-teal text-white flex items-center justify-center shadow-md border-2 border-background"
          >
            <Camera className="size-3" />
          </button>
        </div>
        <h2 className="mt-3 text-base font-bold text-foreground">{user?.name || 'Guest User'}</h2>
        <p className="text-xs text-muted-foreground">{user?.email || 'No email'}</p>
        <div className="flex items-center gap-2 mt-2">
          <Badge className={`${kycStatus === 'VERIFIED' ? 'bg-green-100 text-green-700' : kycStatus === 'PENDING' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-700'} text-[10px] px-2 py-0.5 border-0 gap-1`}>
            {kycStatus === 'VERIFIED' ? <BadgeCheck className="size-3" /> : <Clock className="size-3" />}
            {kycStatus === 'VERIFIED' ? 'KYC Verified' : kycStatus === 'PENDING' ? 'KYC Pending' : 'KYC Not Started'}
          </Badge>
          {demo && (
            <Badge className="bg-brand-teal/10 text-brand-teal text-[10px] px-2 py-0.5 border-0">
              Demo Mode
            </Badge>
          )}
        </div>
      </motion.div>

      {/* ---- Personal Information ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">Personal Info</h3>
              <button
                onClick={() => setEditDialogOpen(true)}
                className="text-[11px] text-brand-teal font-medium"
              >
                Edit
              </button>
            </div>
            <Separator className="mb-1" />
            <ProfileItem icon={UserIcon} label="Full Name" value={user?.name} />
            <ProfileItem icon={Mail} label="Email" value={user?.email} />
            <ProfileItem icon={Phone} label="Phone" value={user?.phone} />
            <ProfileItem icon={MapPin} label="City" value={user?.city || 'Bangalore'} />
            <ProfileItem icon={Briefcase} label="Occupation" value={(user as any)?.occupation || 'Working Professional'} />
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- KYC Section ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-foreground">KYC Documents</h3>
              {kycStatus !== 'VERIFIED' && (
                <button className="text-[11px] text-brand-teal font-medium">
                  Verify Now
                </button>
              )}
            </div>
            <Separator className="mb-1" />
            <ProfileItem
              icon={KeyRound}
              label="Aadhaar Number"
              value={(user as any)?.aadhaarNumber ? `****-****-${(user as any).aadhaarNumber.slice(-4)}` : 'Not submitted'}
              iconColor="text-amber-600"
            />
            <ProfileItem
              icon={FileText}
              label="PAN Number"
              value={(user as any)?.panNumber || 'Not submitted'}
              iconColor="text-amber-600"
            />
            {kycStatus === 'VERIFIED' && (
              <div className="mt-2 p-2.5 rounded-xl bg-green-50 border border-green-200/30 flex items-center gap-2">
                <ShieldCheck className="size-4 text-green-600 shrink-0" />
                <span className="text-[11px] text-green-700 font-medium">All documents verified</span>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* ---- App Settings ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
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

      {/* ---- Quick Links ---- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
      >
        <Card className="border-border/50 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-bold text-foreground mb-1">More</h3>
            <Separator className="mb-1" />
            {[
              { icon: HelpCircle, label: 'Help & FAQ', view: 'TENANT_SUPPORT' as AppView },
              { icon: Star, label: 'Rate the App', view: null },
              { icon: Share2, label: 'Share with Friends', view: null },
              { icon: FileText, label: 'Terms of Service', view: 'TERMS' as AppView },
              { icon: Lock, label: 'Privacy Policy', view: 'PRIVACY' as AppView },
            ].map((item) => (
              <button
                key={item.label}
                onClick={() => item.view && setCurrentView(item.view)}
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
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Button
          variant="outline"
          className="w-full h-11 rounded-xl text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 text-sm font-medium"
          onClick={() => setLogoutDialogOpen(true)}
        >
          <LogOut className="size-4 mr-2" /> Logout
        </Button>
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
              <Input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="h-9 text-sm rounded-lg" />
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
            <Button onClick={handleSaveProfile} className="h-9 text-xs bg-brand-teal hover:bg-brand-deep text-white rounded-lg">Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Logout Confirmation ---- */}
      <AlertDialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base">Logout?</AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              You&apos;ll be signed out of your account. Demo data will be cleared.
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
    </div>
  );
}
