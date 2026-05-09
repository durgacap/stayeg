export function getWhatsAppLink(phone: string, message: string): string {
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

export const WHATSAPP_TEMPLATES = {
  RENT_REMINDER: (name: string, amount: number, pgName: string) =>
    `Hi ${name}, this is a reminder that your rent of ₹${amount} for ${pgName} is due. Please pay at your earliest convenience. - StayEg`,
  BOOKING_CONFIRMED: (name: string, pgName: string, roomCode: string) =>
    `Hi ${name}, your booking at ${pgName} (${roomCode}) has been confirmed! Welcome aboard. - StayEg`,
  COMPLAINT_UPDATE: (name: string, title: string, status: string) =>
    `Hi ${name}, your complaint "${title}" has been updated to ${status}. Thank you for your patience. - StayEg`,
  WELCOME: (name: string) =>
    `Hi ${name}! Welcome to StayEg 🎉. Find your perfect PG home across 20+ Indian cities. Zero brokerage, instant booking! - StayEg`,
};
