import { PrismaClient } from "@prisma/client";

const TRANSIENT_DB_ERRORS = [
  "57P01",
  "P1017",
  "P1001",
  "terminating connection due to administrator command",
  "Server has closed the connection",
  "Connection terminated unexpectedly",
];

function isTransientConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message ?? "";
  return TRANSIENT_DB_ERRORS.some((code) => msg.includes(code));
}

function createPrismaClient() {
  const base = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn"] : ["error"],
  });

  // Otomatis reconnect & retry saat serverless compute bangun dari mode idle (57P01)
  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          try {
            return await query(args);
          } catch (err) {
            if (isTransientConnectionError(err)) {
              await new Promise((resolve) => setTimeout(resolve, 300));
              return await query(args);
            }
            throw err;
          }
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as {
  prisma: ExtendedPrismaClient | undefined;
};

const cached = globalForPrisma.prisma;
const hasLatestModels = cached && "rolePermission" in cached && "payroll" in cached;
export const prisma = hasLatestModels ? cached : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
