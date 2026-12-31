import { prisma } from "@/lib/prisma";

function getDbSchema(): string {
  const url = process.env.DATABASE_URL ?? "";
  const match = /[?&]schema=([A-Za-z0-9_]+)/.exec(url);
  return match?.[1] ?? "public";
}

export async function getUsersBankMap(): Promise<
  Map<string, { bankName: string | null; bankAccountNumber: string | null }>
> {
  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{ id: string; bankName: string | null; bankAccountNumber: string | null }>
  >(`SELECT "id", "bankName", "bankAccountNumber" FROM "${schema}"."User"`);

  const map = new Map<
    string,
    { bankName: string | null; bankAccountNumber: string | null }
  >();
  for (const r of rows) {
    map.set(r.id, {
      bankName: r.bankName,
      bankAccountNumber: r.bankAccountNumber,
    });
  }
  return map;
}

export async function getUserBankInfo(userId: string): Promise<{
  bankName: string | null;
  bankAccountNumber: string | null;
}> {
  const schema = getDbSchema();
  const rows = await prisma.$queryRawUnsafe<
    Array<{ bankName: string | null; bankAccountNumber: string | null }>
  >(
    `SELECT "bankName", "bankAccountNumber" FROM "${schema}"."User" WHERE "id" = $1 LIMIT 1`,
    userId
  );
  return {
    bankName: rows[0]?.bankName ?? null,
    bankAccountNumber: rows[0]?.bankAccountNumber ?? null,
  };
}

export async function updateUserBankInfo(
  userId: string,
  bankName: string | null | undefined,
  bankAccountNumber: string | null | undefined
): Promise<void> {
  if (bankName === undefined && bankAccountNumber === undefined) return;
  const schema = getDbSchema();

  if (bankName !== undefined && bankAccountNumber !== undefined) {
    await prisma.$executeRawUnsafe(
      `UPDATE "${schema}"."User" SET "bankName" = $2, "bankAccountNumber" = $3 WHERE "id" = $1`,
      userId,
      bankName || null,
      bankAccountNumber || null
    );
    return;
  }

  if (bankName !== undefined) {
    await prisma.$executeRawUnsafe(
      `UPDATE "${schema}"."User" SET "bankName" = $2 WHERE "id" = $1`,
      userId,
      bankName || null
    );
  }
  if (bankAccountNumber !== undefined) {
    await prisma.$executeRawUnsafe(
      `UPDATE "${schema}"."User" SET "bankAccountNumber" = $2 WHERE "id" = $1`,
      userId,
      bankAccountNumber || null
    );
  }
}
