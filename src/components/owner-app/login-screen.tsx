'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, ArrowRight, Building2, Users, Wrench, Zap, Shield, Check, ArrowLeft, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from '@/components/ui/input-otp';
import { useAppStore } from '@/store/use-app-store';
import type { User, UserRole } from '@/lib/types';

const ROLES = [
  {
    value: 'OWNER' as UserRole,
    label: 'PG Owner',
    description: 'Manage your PG properties',
    icon: Building2,
    gradient: 'from-brand-deep to-brand-teal',
    bgActive: 'bg-brand-teal/5 border-brand-teal',
    demoName: 'Rajesh Kumar',
    demoEmail: 'rajesh@stayeg.in',
    demoPhone: '+919876543210',
    demoAvatar: 'Rajesh',
  },
  {
    value: 'TENANT' as UserRole,
    label: 'Tenant',
    description: 'Find & manage your stay',
    icon: Users,
    gradient: 'from-amber-500 to-orange-500',
    bgActive: 'bg-amber-500/5 border-amber-500',
    demoName: 'Priya Sharma',
    demoEmail: 'priya@email.com',
    demoPhone: '+919876543211',
    demoAvatar: 'Priya',
  },
  {
    value: 'VENDOR' as UserRole,
    label: 'Vendor',
    description: 'Offer services to PGs',
    icon: Wrench,
    gradient: 'from-emerald-500 to-teal-500',
    bgActive: 'bg-emerald-500/5 border-emerald-500',
    demoName: 'Amit Patel',
    demoEmail: 'amit@services.in',
    demoPhone: '+919876543212',
    demoAvatar: 'Amit',
  },
];

export default function LoginScreen() {
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [demoOTPCode, setDemoOTPCode] = useState('');
  const [apiError, setApiError] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const { login, setCurrentView, goBack, selectedRole, setSelectedRole: setStoreRole, clearHistory, showToast } = useAppStore();

  const startCooldown = useCallback(() => {
    setOtpCooldown(30);
    const interval = setInterval(() => {
      setOtpCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const handleSendOTP = async () => {
    if (phone.length < 10) return;
    setSendingOtp(true);
    setApiError('');

    try {
      const fullPhone = `+91${phone}`;
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', phone: fullPhone, role: selectedRole }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `OTP request failed (${res.status})`);
      }

      const data = await res.json();

      // In demo mode, API returns the OTP code
      if (data.data?.demoOTP) {
        setDemoOTPCode(data.data.demoOTP);
      }

      setOtpSent(true);
      showToast('OTP sent to ' + fullPhone);
      startCooldown();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to send OTP';
      setApiError(message);
      showToast(message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (otp.length < 6) {
      showToast('Please enter the 6-digit OTP');
      return;
    }

    setLoading(true);
    setApiError('');

    try {
      const fullPhone = `+91${phone}`;
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', phone: fullPhone, otp, role: selectedRole }),
      });

      const result = await res.json().catch(() => ({}));

      if (!res.ok) {
        const message = result.error || `Verification failed (${res.status})`;
        setApiError(message);
        showToast(message);

        // Special handling for expired OTP — auto request new one
        if (res.status === 410) {
          showToast('OTP expired. Sending a new one...');
          setOtp('');
          setDemoOTPCode('');
          setTimeout(() => handleSendOTP(), 500);
        }
        setLoading(false);
        return;
      }

      const data = result.data || result;

      if (data.isNewUser) {
        // No account found — redirect to signup with prefilled data
        showToast('No account found. Please sign up!');
        if (data.verifyToken) {
          sessionStorage.setItem('stayeg_verify_token', data.verifyToken);
          sessionStorage.setItem('stayeg_verify_phone', data.phone);
          sessionStorage.setItem('stayeg_verify_role', data.role);
        }
        setCurrentView('SIGNUP');
        setLoading(false);
        return;
      }

      if (data.user) {
        const user: User = {
          id: data.user.id,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone,
          role: data.user.role,
          avatar: data.user.avatar,
          gender: data.user.gender,
          isVerified: data.user.isVerified,
          kycStatus: data.user.kycStatus,
          bio: data.user.bio,
          city: data.user.city,
          occupation: data.user.occupation,
          createdAt: data.user.createdAt,
        };
        login(user);
        showToast('Welcome back, ' + user.name + '!');
        // Clear sessionStorage from signup redirect
        sessionStorage.removeItem('stayeg_verify_token');
        sessionStorage.removeItem('stayeg_verify_phone');
        sessionStorage.removeItem('stayeg_verify_role');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Verification failed';
      setApiError(message);
      showToast(message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = (role: (typeof ROLES)[number]) => {
    setStoreRole(role.value as 'OWNER' | 'TENANT' | 'VENDOR');
    setApiError('');

    const demoUser: User = {
      id: `${role.value.toLowerCase()}-demo`,
      name: role.demoName,
      email: role.demoEmail,
      phone: role.demoPhone,
      role: role.value,
      isVerified: true,
      avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${role.demoAvatar}`,
      createdAt: new Date().toISOString(),
    };
    localStorage.setItem('stayeg-demo-mode', 'true');
    login(demoUser);
    showToast('Welcome, ' + role.demoName + '! (Demo Mode)');
  };

  const handleSelectRole = (role: UserRole) => {
    setStoreRole(role as 'OWNER' | 'TENANT' | 'VENDOR');
  };

  const handleResendOTP = async () => {
    await handleSendOTP();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Back button */}
      <div className="px-4 pt-4">
        <button
          onClick={() => goBack()}
          className="p-2.5 rounded-xl hover:bg-muted transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
        >
          <ArrowLeft className="size-5 text-foreground" />
        </button>
      </div>

      {/* Top section */}
      <div className="flex-1 flex flex-col justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="max-w-sm mx-auto w-full"
        >
          {/* Logo */}
          <div className="flex items-center gap-3 mb-2">
            <div className="size-12 bg-gradient-to-br from-brand-deep to-brand-teal rounded-2xl flex items-center justify-center shadow-lg">
              <Building2 className="size-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Stay<span className="text-brand-teal">Eg</span>
              </h1>
              <p className="text-xs text-muted-foreground">Smart PG Management</p>
            </div>
          </div>

          {/* Tagline */}
          <div className="flex items-center gap-1.5 mb-6 mt-4">
            <Shield className="size-3.5 text-emerald-500" />
            <p className="text-xs text-muted-foreground">Simple, Secure, Smart PG Management</p>
          </div>

          <h2 className="text-xl font-bold text-foreground mb-1">Welcome back!</h2>
          <p className="text-sm text-muted-foreground mb-5">Login to manage your account</p>

          {/* Error Banner */}
          <AnimatePresence>
            {apiError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="flex items-start gap-2 p-3 mb-4 rounded-xl bg-destructive/10 border border-destructive/20"
              >
                <AlertCircle className="size-4 text-destructive mt-0.5 shrink-0" />
                <p className="text-sm text-destructive font-medium">{apiError}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Role Selector */}
          {!otpSent && (
            <div className="mb-5">
              <p className="text-xs font-medium text-muted-foreground mb-2 ml-1">Continue as...</p>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map((role) => {
                  const isSelected = selectedRole === role.value;
                  return (
                    <motion.button
                      key={role.value}
                      type="button"
                      onClick={() => handleSelectRole(role.value)}
                      whileTap={{ scale: 0.97 }}
                      className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all duration-200 min-h-[80px] ${
                        isSelected
                          ? role.bgActive
                          : 'border-transparent bg-muted/50 hover:bg-muted'
                      }`}
                    >
                      {isSelected && (
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          className="absolute -top-1.5 -right-1.5 size-5 bg-brand-teal rounded-full flex items-center justify-center"
                        >
                          <Check className="size-3 text-white" strokeWidth={3} />
                        </motion.div>
                      )}
                      <div
                        className={`size-9 rounded-lg bg-gradient-to-br ${role.gradient} flex items-center justify-center shadow-sm`}
                      >
                        <role.icon className="size-4 text-white" />
                      </div>
                      <span
                        className={`text-xs font-semibold leading-tight text-center ${
                          isSelected ? 'text-foreground' : 'text-muted-foreground'
                        }`}
                      >
                        {role.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Phone Input */}
          <div className="space-y-4">
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="size-4" />
                <span>+91</span>
              </div>
              <Input
                type="tel"
                placeholder="Enter phone number"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="pl-20 h-12 text-base rounded-xl"
                disabled={otpSent}
                maxLength={10}
              />
            </div>

            {/* OTP Section */}
            {otpSent && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-3"
              >
                {/* Demo OTP display */}
                {demoOTPCode && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center justify-center gap-2 p-2.5 rounded-lg bg-brand-teal/10 border border-brand-teal/20"
                  >
                    <Shield className="size-3.5 text-brand-teal" />
                    <span className="text-xs text-brand-teal font-medium">
                      Demo OTP: <span className="font-bold text-sm tracking-wider">{demoOTPCode}</span>
                    </span>
                  </motion.div>
                )}

                <div className="flex justify-center">
                  <InputOTP
                    maxLength={6}
                    value={otp}
                    onChange={(value) => { setOtp(value); setApiError(''); }}
                    className="gap-2"
                  >
                    <InputOTPGroup>
                      <InputOTPSlot index={0} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                      <InputOTPSlot index={1} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                      <InputOTPSlot index={2} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                    </InputOTPGroup>
                    <InputOTPSeparator className="text-muted-foreground" />
                    <InputOTPGroup>
                      <InputOTPSlot index={3} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                      <InputOTPSlot index={4} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                      <InputOTPSlot index={5} className="h-14 w-14 text-xl rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                    </InputOTPGroup>
                  </InputOTP>
                </div>

                <p className="text-xs text-center text-muted-foreground">
                  Didn&apos;t receive code?{' '}
                  {otpCooldown > 0 ? (
                    <span className="text-muted-foreground font-medium">Resend in {otpCooldown}s</span>
                  ) : (
                    <button
                      className="text-brand-teal font-semibold hover:text-foreground"
                      onClick={handleResendOTP}
                      disabled={sendingOtp}
                    >
                      Resend OTP
                    </button>
                  )}
                </p>

                <Button
                  onClick={handleVerifyOTP}
                  disabled={otp.length < 6 || loading}
                  className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl font-semibold min-h-[48px]"
                >
                  {loading ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <>
                      Verify & Login <ArrowRight className="size-4 ml-2" />
                    </>
                  )}
                </Button>

                <Button
                  variant="ghost"
                  onClick={() => { setOtpSent(false); setOtp(''); setDemoOTPCode(''); setApiError(''); }}
                  className="w-full text-sm text-muted-foreground"
                >
                  <ArrowLeft className="size-4 mr-2" />
                  Change Number
                </Button>
              </motion.div>
            )}

            {!otpSent && (
              <Button
                onClick={handleSendOTP}
                disabled={phone.length < 10 || sendingOtp}
                className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl font-semibold min-h-[48px]"
              >
                {sendingOtp ? (
                  <Loader2 className="size-5 animate-spin" />
                ) : (
                  <>
                    Send OTP <ArrowRight className="size-4 ml-2" />
                  </>
                )}
              </Button>
            )}
          </div>

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">OR TRY DEMO</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {/* Demo Login Buttons */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground mb-1 ml-1">Quick demo access</p>
            {ROLES.map((role) => (
              <Button
                key={role.value}
                onClick={() => handleDemoLogin(role)}
                variant="outline"
                className={`w-full h-11 rounded-xl font-medium min-h-[44px] border-2 border-dashed justify-start gap-3 px-4 transition-all hover:shadow-sm ${
                  selectedRole === role.value
                    ? `${role.bgActive} border-solid`
                    : 'border-border/60 hover:border-muted-foreground/30'
                }`}
              >
                <div
                  className={`size-8 rounded-lg bg-gradient-to-br ${role.gradient} flex items-center justify-center flex-shrink-0`}
                >
                  <role.icon className="size-4 text-white" />
                </div>
                <div className="flex flex-col items-start">
                  <span className="text-xs font-semibold text-foreground leading-tight">
                    Try {role.label} Demo
                  </span>
                  <span className="text-[10px] text-muted-foreground leading-tight">
                    {role.description}
                  </span>
                </div>
                <Zap className="size-3.5 text-muted-foreground ml-auto flex-shrink-0" />
              </Button>
            ))}
          </div>

          {/* Trust badges */}
          <div className="flex items-center justify-center gap-4 mt-6">
            <div className="flex items-center gap-1">
              <div className="size-1.5 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-muted-foreground">No spam</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="size-1.5 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-muted-foreground">100% Free</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="size-1.5 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-muted-foreground">Secure</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom: Sign Up link */}
      <div className="px-6 pb-10 text-center">
        <p className="text-sm text-muted-foreground">
          Don&apos;t have an account?{' '}
          <button
            onClick={() => setCurrentView('SIGNUP')}
            className="text-brand-teal font-semibold hover:underline min-h-[44px] inline-flex items-center"
          >
            Sign Up Free
          </button>
        </p>
      </div>
    </div>
  );
}
