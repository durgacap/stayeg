'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Mail, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface ComingSoonProps {
  title: string;
  description: string;
  icon?: React.ElementType;
}

export default function ComingSoon({
  title,
  description,
  icon: Icon = Sparkles,
}: ComingSoonProps) {
  const [email, setEmail] = useState('');
  const [isSubscribed, setIsSubscribed] = useState(false);

  const handleNotify = () => {
    if (!email.trim() || !email.includes('@')) return;

    // Store in localStorage
    const stored = JSON.parse(localStorage.getItem('stayeg_notify_subs') || '[]');
    if (stored.includes(email)) {
      setIsSubscribed(true);
      return;
    }
    stored.push(email);
    localStorage.setItem('stayeg_notify_subs', JSON.stringify(stored));
    setIsSubscribed(true);
  };

  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-brand-deep/5 via-brand-teal/10 to-brand-sage/5 border border-dashed border-brand-teal/30 p-6">
      {/* Shimmer animation overlay */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          animate={{ x: ['-200%', '200%'] }}
          transition={{ duration: 3, repeat: Infinity, repeatDelay: 2, ease: 'linear' }}
          className="w-1/3 h-full bg-gradient-to-r from-transparent via-white/10 to-transparent -skew-x-12"
        />
      </div>

      <div className="relative flex items-start gap-4">
        {/* Icon */}
        <div className="size-12 bg-brand-teal/10 rounded-xl flex items-center justify-center shrink-0">
          <Icon className="size-6 text-brand-teal" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-brand-teal/10 text-brand-teal text-[10px] font-semibold rounded-full">
              <Clock className="size-2.5" />
              Coming Soon
            </span>
          </div>

          <p className="text-sm text-muted-foreground leading-relaxed mb-3">
            {description}
          </p>

          {/* Notify Me */}
          {isSubscribed ? (
            <div className="flex items-center gap-2 text-sm text-brand-teal">
              <Mail className="size-4" />
              <span className="font-medium">You&apos;re on the list!</span>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleNotify()}
                className="h-9 border-brand-teal/20 focus-visible:ring-brand-teal/30 rounded-lg text-sm bg-background/50"
              />
              <Button
                variant="outline"
                size="sm"
                onClick={handleNotify}
                className="h-9 border-brand-teal/30 text-brand-teal hover:bg-brand-teal/10 rounded-lg text-xs font-medium whitespace-nowrap gap-1.5"
              >
                <Mail className="size-3.5" />
                Notify Me
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
