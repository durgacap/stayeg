'use client';

import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';
import { useAppStore } from '@/store/use-app-store';
import { getWhatsAppLink } from '@/lib/whatsapp';

interface WhatsAppButtonProps {
  /** Override phone number. Falls back to currentUser.phone if not provided. */
  phone?: string;
  /** Custom pre-filled message. Falls fall back to a default query message. */
  label?: string;
  /** Optional bottom offset to avoid overlapping other fixed elements. */
  bottomOffset?: string;
}

export default function WhatsAppButton({
  phone,
  label,
  bottomOffset = '7rem',
}: WhatsAppButtonProps) {
  const { isLoggedIn, currentUser } = useAppStore();

  const targetPhone = phone || (isLoggedIn ? currentUser?.phone : undefined);
  if (!targetPhone) return null;

  const message = label
    ? `Hi! ${label} - StayeG`
    : 'Hi! I have a query regarding my PG. - StayeG';

  const link = getWhatsAppLink(targetPhone, message);

  return (
    <motion.a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.6 }}
      className="fixed right-4 z-30 flex items-center justify-center size-14 rounded-full shadow-lg hover:shadow-xl transition-transform duration-200 hover:scale-110 active:scale-95 md:bottom-6"
      style={{ backgroundColor: '#25D366', bottom: bottomOffset }}
      aria-label="Chat on WhatsApp"
    >
      {/* Pulse ring */}
      <span
        className="absolute inset-0 rounded-full animate-pulse opacity-20"
        style={{ backgroundColor: '#25D366' }}
      />
      <MessageCircle className="size-7 text-white relative" />
    </motion.a>
  );
}
