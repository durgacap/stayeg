/**
 * Shared Zod validation schemas for StayEg API routes.
 * Uses Zod v4 import path: `import { z } from 'zod/v4'`
 */

import { z } from 'zod/v4';

// ---------------------------------------------------------------------------
// Auth schemas
// ---------------------------------------------------------------------------

export const loginSchema = z
  .object({
    email: z.email({ message: 'Invalid email format' }).optional(),
    phone: z
      .string()
      .regex(/^\d{10,15}$/, { message: 'Phone must be 10-15 digits' })
      .optional(),
    password: z.string().min(8, { message: 'Password must be at least 8 characters' }),
  })
  .refine((data) => data.email || data.phone, {
    message: 'Email or phone is required',
  });

export const signupSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters' }).max(100, { message: 'Name must be at most 100 characters' }),
  email: z.email({ message: 'Invalid email format' }),
  phone: z.string().optional(),
  password: z.string().min(8, { message: 'Password must be at least 8 characters' }),
  role: z.enum(['TENANT', 'OWNER'], { message: 'Role must be TENANT or OWNER' }).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.email({ message: 'Invalid email format' }).optional(),
  phone: z.string().optional(),
}).refine((data) => data.email || data.phone, {
  message: 'Email or phone is required',
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, { message: 'Token is required' }),
  password: z.string().min(8, { message: 'Password must be at least 8 characters' }),
});

// ---------------------------------------------------------------------------
// PG schema
// ---------------------------------------------------------------------------

export const createPgSchema = z.object({
  name: z.string().min(2, { message: 'PG name must be at least 2 characters' }),
  ownerId: z.string().uuid({ message: 'Invalid ownerId format' }),
  description: z.string().optional(),
  address: z.string().min(5, { message: 'Address must be at least 5 characters' }),
  city: z.string().min(2, { message: 'City must be at least 2 characters' }).optional(),
  gender: z.enum(['MALE', 'FEMALE', 'UNISEX'], { message: 'Gender must be MALE, FEMALE, or UNISEX' }).optional(),
  price: z.number({ message: 'Price must be a number' }).gte(0, { message: 'Price must be 0 or greater' }).optional(),
  securityDeposit: z.number().gte(0).optional(),
  amenities: z.array(z.string()).optional(),
  images: z.array(z.string()).optional(),
});

// ---------------------------------------------------------------------------
// Booking schema
// ---------------------------------------------------------------------------

export const createBookingSchema = z.object({
  userId: z.string().min(1, { message: 'userId is required' }),
  pgId: z.string().uuid({ message: 'Invalid pgId format' }),
  bedId: z.string().uuid({ message: 'Invalid bedId format' }),
  checkInDate: z.string().min(1, { message: 'checkInDate is required' }),
  advancePaid: z.number().gte(0).optional(),
});

// ---------------------------------------------------------------------------
// Complaint schema
// ---------------------------------------------------------------------------

export const createComplaintSchema = z.object({
  userId: z.string().optional(),
  pgId: z.string().uuid({ message: 'Invalid pgId format' }),
  title: z.string().min(3, { message: 'Title must be at least 3 characters' }),
  description: z.string().min(1, { message: 'Description is required' }),
  category: z.enum(['MAINTENANCE', 'CLEANLINESS', 'SECURITY', 'NOISE', 'FOOD', 'GENERAL'], {
    message: 'Invalid category',
  }).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT'], {
    message: 'Invalid priority',
  }).optional(),
});

// ---------------------------------------------------------------------------
// Payment schema
// ---------------------------------------------------------------------------

export const createPaymentSchema = z.object({
  userId: z.string().optional(),
  pgId: z.string().uuid({ message: 'Invalid pgId format' }),
  bookingId: z.string().uuid({ message: 'Invalid bookingId format' }).optional(),
  amount: z.number({ message: 'Amount must be a number' }).gt(0, { message: 'Amount must be greater than 0' }),
  type: z.enum(['RENT', 'DEPOSIT', 'ADVANCE', 'MAINTENANCE', 'OTHER'], {
    message: 'Invalid payment type',
  }).optional(),
  method: z.enum(['UPI', 'CASH', 'BANK_TRANSFER', 'CARD', 'OTHER'], {
    message: 'Invalid payment method',
  }).optional(),
  status: z.enum(['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED']).optional(),
});

// ---------------------------------------------------------------------------
// Review schema
// ---------------------------------------------------------------------------

export const createReviewSchema = z.object({
  pgId: z.string().uuid({ message: 'Invalid pgId format' }),
  rating: z.number({ message: 'Rating must be a number' }).int().min(1, { message: 'Rating must be at least 1' }).max(5, { message: 'Rating must be at most 5' }),
  comment: z.string().min(10, { message: 'Comment must be at least 10 characters' }).max(2000, { message: 'Comment must be at most 2000 characters' }),
  cleanliness: z.number().int().min(0).max(5).optional(),
  safety: z.number().int().min(0).max(5).optional(),
  valueForMoney: z.number().int().min(0).max(5).optional(),
  amenities: z.number().int().min(0).max(5).optional(),
  management: z.number().int().min(0).max(5).optional(),
});

// ---------------------------------------------------------------------------
// Vendor schema
// ---------------------------------------------------------------------------

export const createVendorSchema = z.object({
  name: z.string().min(2, { message: 'Vendor name must be at least 2 characters' }),
  type: z.string().min(1, { message: 'Vendor type is required' }),
  phone: z.string().min(10, { message: 'Phone must be at least 10 characters' }),
  email: z.email({ message: 'Invalid email format' }).optional().or(z.literal('')),
  city: z.string().optional(),
  area: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Worker schema
// ---------------------------------------------------------------------------

export const createWorkerSchema = z.object({
  name: z.string().min(2, { message: 'Worker name must be at least 2 characters' }),
  role: z.string().min(1, { message: 'Worker role is required' }),
  phone: z.string().min(10, { message: 'Phone must be at least 10 characters' }),
  pgId: z.string().uuid({ message: 'Invalid pgId format' }),
  shift: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Contact schema
// ---------------------------------------------------------------------------

export const contactSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters' }),
  email: z.email({ message: 'Invalid email format' }),
  subject: z.string().min(3, { message: 'Subject must be at least 3 characters' }),
  message: z.string().min(10, { message: 'Message must be at least 10 characters' }),
});

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------

type Schema = z.ZodTypeAny;

type SuccessResult = { success: true; data: z.infer<Schema> };
type FailureResult = { success: false; error: string; status: 400 };

export function validateBody(body: unknown, schema: Schema): SuccessResult | FailureResult {
  const result = schema.safeParse(body);
  if (result.success) {
    return { success: true, data: result.data as z.infer<Schema> };
  }

  // Flatten Zod errors into a single readable message
  const firstError = result.error.issues?.[0];
  const message = firstError?.message || 'Invalid request body';
  return { success: false, error: message, status: 400 };
}
