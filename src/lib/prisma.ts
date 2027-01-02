import { PrismaClient } from '@prisma/client';

/**
 * Prisma (SQLite) client — durable local store for owner-onboarding records
 * (pg_setups / pg_owner_profiles) while the corresponding Supabase tables are
 * not yet provisioned. The rest of the platform keeps using Supabase.
 * Falls back to an in-memory no-op mock when DATABASE_URL is not configured.
 */

function createMockPrisma(): PrismaClient {
  console.warn('[AI Studio] Database not connected — using mock Prisma client');
  const noOpModel = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (args?: { data?: Record<string, unknown> }) => ({
      id: `mock-${Date.now()}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...(args?.data ?? {}),
    }),
    createMany: async () => ({ count: 0 }),
    update: async (args?: { where?: Record<string, unknown>; data?: Record<string, unknown> }) => ({
      ...(args?.where ?? {}),
      ...(args?.data ?? {}),
      updatedAt: new Date(),
    }),
    updateMany: async () => ({ count: 0 }),
    upsert: async (args?: { create?: Record<string, unknown>; update?: Record<string, unknown> }) => ({
      id: `mock-${Date.now()}`,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...(args?.create ?? args?.update ?? {}),
    }),
    delete: async () => ({}),
    deleteMany: async () => ({ count: 0 }),
    count: async () => 0,
    groupBy: async () => [],
    aggregate: async () => ({}),
  };

  return new Proxy({} as PrismaClient, {
    get(_target, prop) {
      if (prop === '$connect' || prop === '$disconnect') return async () => {};
      if (prop === '$queryRaw' || prop === '$executeRaw') return async () => [];
      if (prop === '$transaction') {
        return async (arg: unknown) => {
          if (typeof arg === 'function') return arg(createMockPrisma());
          if (Array.isArray(arg)) return Promise.all(arg);
          return [];
        };
      }
      if (prop === 'then') return undefined;
      return noOpModel;
    },
  });
}

function initPrisma(): PrismaClient {
  if (!process.env.DATABASE_URL) {
    return createMockPrisma();
  }
  try {
    return new PrismaClient({
      log: ['error', 'warn'],
    });
  } catch {
    return createMockPrisma();
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? initPrisma();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
