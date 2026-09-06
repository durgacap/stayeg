'use client';

import { useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2 } from 'lucide-react';

interface SplashScreenProps {
  onComplete: () => void;
}

export default function SplashScreen({ onComplete }: SplashScreenProps) {
  const handleComplete = useCallback(() => onComplete(), [onComplete]);

  useEffect(() => {
    const timer = setTimeout(handleComplete, 2500);
    return () => clearTimeout(timer);
  }, [handleComplete]);

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #1E40AF 0%, #1D4ED8 50%, #0E7490 100%)',
        }}
        initial={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4, ease: 'easeInOut' }}
      >
        {/* Subtle radial glow behind logo */}
        <motion.div
          className="absolute inset-0 opacity-30"
          style={{
            background: 'radial-gradient(circle at 50% 40%, rgba(255,255,255,0.15) 0%, transparent 60%)',
          }}
          animate={{
            opacity: [0.2, 0.35, 0.2],
            scale: [1, 1.05, 1],
          }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        />

        {/* Animated Logo Container */}
        <motion.div
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{
            type: 'spring',
            stiffness: 200,
            damping: 15,
            duration: 0.9,
          }}
          className="relative"
        >
          {/* Expanding ring 1 */}
          <motion.div
            animate={{
              scale: [1, 1.4, 1],
              opacity: [0.25, 0, 0.25],
            }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute -inset-4 rounded-[2rem] bg-white/10"
          />

          {/* Expanding ring 2 */}
          <motion.div
            animate={{
              scale: [1, 1.25, 1],
              opacity: [0.15, 0, 0.15],
            }}
            transition={{
              duration: 2.2,
              repeat: Infinity,
              delay: 0.3,
              ease: 'easeInOut',
            }}
            className="absolute -inset-2 rounded-[1.75rem] bg-white/10"
          />

          {/* Main logo box */}
          <motion.div
            initial={{ rotateY: -90 }}
            animate={{ rotateY: 0 }}
            transition={{
              type: 'spring',
              stiffness: 100,
              damping: 12,
              delay: 0.15,
            }}
            className="relative size-28 rounded-[1.5rem] bg-white/15 backdrop-blur-md flex items-center justify-center shadow-2xl border border-white/20"
          >
            {/* Inner gradient circle */}
            <div className="absolute inset-2 rounded-[1rem] bg-gradient-to-br from-white/25 to-white/5" />

            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                type: 'spring',
                stiffness: 150,
                damping: 12,
                delay: 0.4,
              }}
            >
              <Building2 className="size-14 text-white" strokeWidth={1.5} />
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Brand Name */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="mt-10 text-center"
        >
          <h1 className="text-4xl font-bold text-white tracking-tight">
            Stay
            <span className="font-extrabold bg-gradient-to-r from-teal-200 to-cyan-200 bg-clip-text text-transparent">
              Eg
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.7 }}
            transition={{ delay: 0.9, duration: 0.5 }}
            className="text-sm text-white/70 mt-2 font-medium tracking-wide"
          >
            Smart PG Living
          </motion.p>
        </motion.div>

        {/* Loading Dots */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2, duration: 0.4 }}
          className="flex gap-2 mt-14"
        >
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              animate={{
                y: [0, -10, 0],
                opacity: [0.4, 1, 0.4],
              }}
              transition={{
                duration: 0.9,
                repeat: Infinity,
                delay: i * 0.18,
                ease: 'easeInOut',
              }}
              className="size-2.5 rounded-full bg-white/80"
            />
          ))}
        </motion.div>

        {/* Version Text */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.4 }}
          transition={{ delay: 1.5, duration: 0.5 }}
          className="absolute bottom-8 text-xs text-white/40 font-medium tracking-wider"
        >
          v1.2
        </motion.p>
      </motion.div>
    </AnimatePresence>
  );
}
