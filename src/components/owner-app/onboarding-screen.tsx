'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, MessageSquare, BarChart3, Sparkles, ChevronRight, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';

const PAGES = [
  {
    icon: Building2,
    title: 'Welcome to StayEg',
    subtitle: 'PG Owner App',
    description: 'Manage your PG easily from your phone. Track tenants, collect rent, and communicate — all in one simple app.',
    color: 'from-brand-deep to-brand-teal',
    illustration: (
      <div className="relative w-full max-w-[200px] aspect-square">
        <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-brand-teal/20 to-brand-deep/20 flex items-center justify-center">
          <div className="grid grid-cols-3 gap-2 p-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className={`w-10 h-10 rounded-lg ${i < 4 ? 'bg-brand-teal/30' : 'bg-muted'} flex items-center justify-center`}>
                <div className={`w-3 h-3 rounded-full ${i < 4 ? 'bg-brand-teal' : 'bg-muted-foreground/30'}`} />
              </div>
            ))}
          </div>
        </div>
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-2 -right-2 size-14 rounded-2xl bg-gradient-to-br from-brand-teal to-brand-deep shadow-lg flex items-center justify-center"
        >
          <Building2 className="size-7 text-white" />
        </motion.div>
      </div>
    ),
  },
  {
    icon: MessageSquare,
    title: 'WhatsApp & Messaging',
    subtitle: 'Stay Connected',
    description: 'Send rent reminders, maintenance updates, and announcements via WhatsApp directly. Message tenants in-app too!',
    color: 'from-emerald-500 to-teal-600',
    illustration: (
      <div className="relative w-full max-w-[200px] aspect-square">
        <div className="absolute inset-4 rounded-3xl bg-gradient-to-br from-green-500/20 to-emerald-500/20 flex items-center justify-center">
          <div className="space-y-2 p-3 w-full">
            <div className="bg-green-500/20 rounded-xl p-2.5 rounded-bl-sm ml-auto max-w-[75%]">
              <div className="h-2 w-16 bg-green-500/40 rounded" />
              <div className="h-2 w-24 bg-green-500/30 rounded mt-1.5" />
            </div>
            <div className="bg-muted rounded-xl p-2.5 rounded-br-sm max-w-[70%]">
              <div className="h-2 w-20 bg-muted-foreground/30 rounded" />
              <div className="h-2 w-14 bg-muted-foreground/20 rounded mt-1.5" />
            </div>
            <div className="bg-green-500/20 rounded-xl p-2.5 rounded-bl-sm ml-auto max-w-[60%]">
              <div className="h-2 w-12 bg-green-500/40 rounded" />
            </div>
          </div>
        </div>
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-2 -right-2 size-14 rounded-2xl bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg flex items-center justify-center"
        >
          <svg viewBox="0 0 24 24" className="size-7 text-white" fill="currentColor">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
        </motion.div>
      </div>
    ),
  },
  {
    icon: Sparkles,
    title: 'AI Assistant',
    subtitle: 'Smart Help',
    description: 'Get AI-powered help to draft messages, handle complaints, and manage your PG like a pro. Simple and smart!',
    color: 'from-violet-500 to-purple-600',
    illustration: (
      <div className="relative w-full max-w-[200px] aspect-square">
        <div className="absolute inset-4 rounded-3xl bg-gradient-to-br from-violet-500/20 to-purple-500/20 flex items-center justify-center">
          <div className="text-center space-y-3">
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="size-16 mx-auto rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center"
            >
              <Sparkles className="size-8 text-white" />
            </motion.div>
            <div className="space-y-1.5">
              <div className="h-2 w-24 bg-violet-500/30 rounded mx-auto" />
              <div className="h-2 w-32 bg-violet-500/20 rounded mx-auto" />
            </div>
            <div className="flex justify-center gap-2">
              <div className="px-3 py-1.5 bg-violet-500/10 rounded-lg text-[10px] text-violet-600 font-medium">Draft Message</div>
              <div className="px-3 py-1.5 bg-violet-500/10 rounded-lg text-[10px] text-violet-600 font-medium">Get Tips</div>
            </div>
          </div>
        </div>
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-2 -right-2 size-14 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-600 shadow-lg flex items-center justify-center"
        >
          <Sparkles className="size-7 text-white" />
        </motion.div>
      </div>
    ),
  },
  {
    icon: BarChart3,
    title: 'Track Everything',
    subtitle: 'Stay Organized',
    description: 'Keep an eye on rent, occupancy, complaints — with simple dashboards anyone can understand.',
    color: 'from-amber-500 to-orange-500',
    illustration: (
      <div className="relative w-full max-w-[200px] aspect-square">
        <div className="absolute inset-4 rounded-3xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
          <div className="space-y-3 w-full p-3">
            <div className="flex items-end gap-2 justify-center h-20">
              {[40, 65, 45, 80, 55, 70].map((h, i) => (
                <motion.div
                  key={i}
                  initial={{ height: 0 }}
                  animate={{ height: `${h}%` }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  className={`w-5 rounded-t-md ${i === 3 ? 'bg-amber-500' : 'bg-amber-500/30'}`}
                />
              ))}
            </div>
            <div className="flex justify-around px-2">
              <div className="text-center">
                <p className="text-lg font-bold text-amber-600">92%</p>
                <p className="text-[10px] text-muted-foreground">Occupancy</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold text-emerald-600">8</p>
                <p className="text-[10px] text-muted-foreground">Paid</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold text-red-500">2</p>
                <p className="text-[10px] text-muted-foreground">Pending</p>
              </div>
            </div>
          </div>
        </div>
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-2 -right-2 size-14 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 shadow-lg flex items-center justify-center"
        >
          <BarChart3 className="size-7 text-white" />
        </motion.div>
      </div>
    ),
  },
];

export default function OnboardingScreen() {
  const [page, setPage] = useState(0);
  const { setOnboardingDone, setCurrentView, clearHistory } = useAppStore();

  const handleNext = () => {
    if (page < PAGES.length - 1) {
      setPage(page + 1);
    } else {
      handleFinish();
    }
  };

  const handleFinish = () => {
    setOnboardingDone(true);
    clearHistory();
    setCurrentView('LOGIN', false);
  };

  const handleSkip = () => {
    handleFinish();
  };

  const current = PAGES[page];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Back button */}
      <div className="flex items-center justify-between p-4">
        <button
          onClick={() => setCurrentView('LOGIN', false)}
          className="text-sm text-muted-foreground hover:text-foreground px-3 py-2 min-h-[44px] flex items-center gap-1"
        >
          <ArrowLeft className="size-4" />
          Skip
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-8 pb-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={page}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col items-center text-center"
          >
            {/* Illustration */}
            <div className="mb-8">
              {current.illustration}
            </div>

            {/* Subtitle */}
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-teal mb-2">
              {current.subtitle}
            </p>

            {/* Title */}
            <h1 className="text-2xl font-bold text-foreground mb-3">
              {current.title}
            </h1>

            {/* Description */}
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
              {current.description}
            </p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom section */}
      <div className="px-6 pb-10 pt-4">
        {/* Dots */}
        <div className="flex justify-center gap-2 mb-6">
          {PAGES.map((_, i) => (
            <div
              key={i}
              className={`h-2 rounded-full transition-all duration-300 ${
                i === page ? 'w-6 bg-brand-teal' : 'w-2 bg-muted-foreground/30'
              }`}
            />
          ))}
        </div>

        {/* Button */}
        <Button
          onClick={handleNext}
          className="w-full h-12 bg-gradient-to-r from-brand-deep to-brand-teal hover:from-brand-deep/90 hover:to-brand-teal/90 text-white text-base font-semibold rounded-xl min-h-[48px]"
        >
          {page < PAGES.length - 1 ? (
            <span className="flex items-center gap-2">
              Next <ChevronRight className="size-4" />
            </span>
          ) : (
            'Get Started'
          )}
        </Button>

        {/* Page indicator */}
        <p className="text-center text-xs text-muted-foreground mt-3">
          {page + 1} of {PAGES.length}
        </p>
      </div>
    </div>
  );
}
