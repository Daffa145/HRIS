import { prisma } from "@/lib/prisma";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function countInclusiveDays(startDate: Date, endDate: Date): number {
  const startUtc = Date.UTC(
    startDate.getUTCFullYear(),
    startDate.getUTCMonth(),
    startDate.getUTCDate()
  );
  const endUtc = Date.UTC(
    endDate.getUTCFullYear(),
    endDate.getUTCMonth(),
    endDate.getUTCDate()
  );
  if (endUtc < startUtc) return 0;
  return Math.floor((endUtc - startUtc) / MS_PER_DAY) + 1;
}

export async function getAnnualLeaveSummary(
  userId: string,
  year: number = new Date().getUTCFullYear()
): Promise<{
  quota: number;
  usedDays: number;
  remainingDays: number;
}> {
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));

  const [user, approvedLeaves] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { annualLeaveQuota: true },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        type: "ANNUAL",
        status: "APPROVED",
        startDate: { lte: yearEnd },
        endDate: { gte: yearStart },
      },
      select: { startDate: true, endDate: true },
    }),
  ]);

  const quota = user?.annualLeaveQuota ?? 12;
  let usedDays = 0;

  for (const lv of approvedLeaves) {
    const clampedStart = lv.startDate < yearStart ? yearStart : lv.startDate;
    const clampedEnd = lv.endDate > yearEnd ? yearEnd : lv.endDate;
    usedDays += countInclusiveDays(clampedStart, clampedEnd);
  }

  return {
    quota,
    usedDays,
    remainingDays: Math.max(0, quota - usedDays),
  };
}
