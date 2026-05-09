'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, Users, Wrench, Eye, EyeOff, ArrowRight, ArrowLeft, Check, AlertCircle, Loader2, Phone } from 'lucide-react';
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
  },
  {
    value: 'TENANT' as UserRole,
    label: 'Tenant',
    description: 'Find & manage your stay',
    icon: Users,
    gradient: 'from-amber-500 to-orange-500',
    bgActive: 'bg-amber-500/5 border-amber-500',
  },
  {
    value: 'VENDOR' as UserRole,
    label: 'Vendor',
    description: 'Offer services to PGs',
    icon: Wrench,
    gradient: 'from-emerald-500 to-teal-500',
    bgActive: 'bg-emerald-500/5 border-emerald-500',
  },
];

export default function SignupScreen() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState<UserRole>('OWNER');
  const { login, setCurrentView, goBack, setSelectedRole: setStoreRole, showToast } = useAppStore();

  // OTP verification state
  const [showOTPStep, setShowOTPStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [demoOTPCode, setDemoOTPCode] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [apiError, setApiError] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);

  // Check if user was already OTP-verified (from login redirect)
  useEffect(() => {
    const token = sessionStorage.getItem('stayeg_verify_token');
    if (token) setVerifyToken(token);
  }, []);

  const handleSelectRole = (role: UserRole) => {
    setSelectedRole(role);
    setStoreRole(role as 'OWNER' | 'TENANT' | 'VENDOR');
  };

  const handleSendOTP = async () => {
    if (phone.length < 10) {
      showToast('Please enter a valid 10-digit phone number');
      return;
    }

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
        throw new Error(errData.error || 'Failed to send OTP');
      }

      const data = await res.json();
      if (data.data?.demoOTP) {
        setDemoOTPCode(data.data.demoOTP);
      }

      setShowOTPStep(true);
      showToast('OTP sent to ' + fullPhone);

      // Start cooldown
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
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to send OTP';
      setApiError(message);
      showToast(message);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (otp.length !== 6) {
      showToast('Please enter the 6-digit OTP');
      return;
    }

    setVerifyingOtp(true);
    setApiError('');

    try {
      const fullPhone = `+91${phone}`;
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', phone: fullPhone, otp, role: selectedRole }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'OTP verification failed');
      }

      const result = await res.json();
      const data = result.data || result;

      if (data.isNewUser) {
        if (data.verifyToken) setVerifyToken(data.verifyToken);
        showToast('Phone verified!');
      } else if (data.user) {
        setApiError('An account with this phone already exists. Please sign in instead.');
        showToast('Account exists! Redirecting to login...');
        setTimeout(() => setCurrentView('LOGIN'), 2000);
        setVerifyingOtp(false);
        return;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Verification failed';
      setApiError(message);
      showToast(message);
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSignup = async () => {
    if (!name.trim() || phone.length < 10 || !email.includes('@')) {
      showToast('Please fill all fields correctly');
      return;
    }

    if (!verifyToken) {
      showToast('Please verify your phone number first');
      return;
    }

    setLoading(true);
    setApiError('');

    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: `+91${phone}`,
        role: selectedRole,
        verifyToken,
        ...(password ? { password } : {}),
      };

      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let errorMessage = 'Something went wrong. Please try again.';
        try {
          const errorBody = await res.json();
          if (res.status === 409) {
            errorMessage = 'An account already exists. Please sign in instead.';
          } else if (errorBody?.error) {
            errorMessage = errorBody.error;
          }
        } catch {
          // Response body wasn't JSON
        }
        setApiError(errorMessage);
        return;
      }

      const userData = await res.json();

      const newUser: User = {
        id: userData.data?.id || `user-${Date.now()}`,
        name: name.trim(),
        email: email.trim(),
        phone: `+91${phone}`,
        role: selectedRole,
        isVerified: true,
        avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(name.trim())}`,
        createdAt: new Date().toISOString(),
      };

      setStoreRole(selectedRole as 'OWNER' | 'TENANT' | 'VENDOR');
      login(newUser);
      showToast('Account created! Welcome, ' + name.trim() + '!');

      // Clear sessionStorage
      sessionStorage.removeItem('stayeg_verify_token');
      sessionStorage.removeItem('stayeg_verify_phone');
      sessionStorage.removeItem('stayeg_verify_role');
    } catch (error) {
      console.error('Signup error:', error);
      setApiError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateAccount = () => {
    // If already verified, go straight to signup
    if (verifyToken) {
      handleSignup();
      return;
    }
    // Otherwise, start OTP verification flow
    handleSendOTP();
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Back button */}
      <div className="px-4 pt-4">
        <button
          onClick={goBack}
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
              <p className="text-xs text-muted-foreground">Create Account</p>
            </div>
          </div>

          <h2 className="text-xl font-bold text-foreground mb-1 mt-4">Get Started Free</h2>
          <p className="text-sm text-muted-foreground mb-5">Choose your role and create your account</p>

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

          {/* OTP Verification Step */}
          {showOTPStep && !verifyToken && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 mb-4"
            >
              <div className="bg-brand-teal/5 rounded-xl p-4 border border-brand-teal/10">
                <div className="flex items-center gap-2 mb-2">
                  <Phone className="size-4 text-brand-teal" />
                  <p className="text-sm font-semibold text-foreground">Verify Your Phone</p>
                  {verifyToken && (
                    <Check className="size-4 text-emerald-500 ml-auto" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  We sent a 6-digit code to <span className="font-medium text-foreground">+91{phone}</span>
                </p>

                {/* Demo OTP display */}
                {demoOTPCode && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center justify-center gap-2 p-2.5 mb-3 rounded-lg bg-brand-teal/10 border border-brand-teal/20"
                  >
                    <span className="text-xs text-brand-teal font-medium">
                      Demo OTP: <span className="font-bold text-sm tracking-wider">{demoOTPCode}</span>
                    </span>
                  </motion.div>
                )}

                {!verifyToken && (
                  <>
                    <div className="flex justify-center mb-3">
                      <InputOTP
                        maxLength={6}
                        value={otp}
                        onChange={(value) => { setOtp(value); setApiError(''); }}
                        className="gap-2"
                      >
                        <InputOTPGroup>
                          <InputOTPSlot index={0} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                          <InputOTPSlot index={1} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                          <InputOTPSlot index={2} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                        </InputOTPGroup>
                        <InputOTPSeparator className="text-muted-foreground" />
                        <InputOTPGroup>
                          <InputOTPSlot index={3} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                          <InputOTPSlot index={4} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                          <InputOTPSlot index={5} className="h-12 w-12 text-lg rounded-xl border-border focus:border-brand-teal focus:ring-brand-teal/20" />
                        </InputOTPGroup>
                      </InputOTP>
                    </div>

                    <p className="text-xs text-center text-muted-foreground mb-3">
                      Didn&apos;t receive code?{' '}
                      {otpCooldown > 0 ? (
                        <span className="text-muted-foreground font-medium">Resend in {otpCooldown}s</span>
                      ) : (
                        <button
                          className="text-brand-teal font-semibold hover:text-foreground"
                          onClick={handleSendOTP}
                          disabled={sendingOtp}
                        >
                          Resend OTP
                        </button>
                      )}
                    </p>

                    <Button
                      onClick={handleVerifyOTP}
                      disabled={otp.length < 6 || verifyingOtp}
                      className="w-full h-11 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl font-semibold min-h-[44px]"
                    >
                      {verifyingOtp ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <>
                          Verify Phone <ArrowRight className="size-4 ml-2" />
                        </>
                      )}
                    </Button>
                  </>
                )}

                {verifyToken && (
                  <div className="flex items-center justify-center gap-2 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                    <Check className="size-4 text-emerald-600" />
                    <span className="text-sm font-medium text-emerald-600">Phone Verified</span>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {verifyToken && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2 p-3 mb-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20"
            >
              <Check className="size-4 text-emerald-600" />
              <span className="text-sm font-medium text-emerald-600">Phone verified — Complete your account below</span>
            </motion.div>
          )}

          <div className="space-y-3">
            {/* Name Input */}
            <Input
              type="text"
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-12 text-base rounded-xl"
            />

            {/* Role Selector */}
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2 ml-1">I am a...</p>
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

            {/* Phone Input (disabled if verified) */}
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">+91</span>
              <Input
                type="tel"
                placeholder="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="pl-14 h-12 text-base rounded-xl"
                maxLength={10}
                disabled={!!verifyToken}
              />
              {verifyToken && (
                <Check className="absolute right-3 top-1/2 -translate-y-1/2 size-4 text-emerald-500" />
              )}
            </div>

            {/* Email Input */}
            <Input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 text-base rounded-xl"
            />

            {/* Password Input */}
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="Create Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 text-base pr-12 rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground p-1"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>

            <Button
              onClick={handleCreateAccount}
              disabled={loading}
              className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal text-white rounded-xl font-semibold min-h-[48px] mt-2"
            >
              {loading ? (
                <Loader2 className="size-5 animate-spin" />
              ) : verifyToken ? (
                <>
                  Create Account <ArrowRight className="size-4 ml-2" />
                </>
              ) : (
                <>
                  Verify & Create Account <ArrowRight className="size-4 ml-2" />
                </>
              )}
            </Button>
          </div>

          {/* Trust info */}
          <p className="text-xs text-center text-muted-foreground mt-4">
            By signing up, you agree to our Terms of Service
          </p>
        </motion.div>
      </div>

      {/* Bottom: Login link */}
      <div className="px-6 pb-10 text-center">
        <p className="text-sm text-muted-foreground">
          Already have an account?{' '}
          <button
            onClick={() => setCurrentView('LOGIN')}
            className="text-brand-teal font-semibold hover:underline min-h-[44px] inline-flex items-center"
          >
            Login
          </button>
        </p>
      </div>
    </div>
  );
}
