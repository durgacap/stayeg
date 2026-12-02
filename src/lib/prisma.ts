import { PrismaClient } from '@prisma/client';

/**
 * Prisma (SQLite) client — durable local store for owner-onboarding records
 * (pg_setups / pg_owner_profiles) while the corresponding Supabase tables are
 * not yet provisioned. The rest of the platform keeps using Supabase.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
