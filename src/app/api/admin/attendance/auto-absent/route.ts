import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";

const bodySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  branchId: z.string().optional(),
});

export async function POST(request: Request) {
  const cronSecret = request.headers.get("x-cron-secret");
  const authHeader = request.headers.get("authorization");
  const envSecret = process.env.CRON_SECRET;
  const isCron = Boolean(
    envSecret &&
      (cronSecret === envSecret || authHeader === `Bearer ${envSecret}`)
  );

  let actorId: string | null = null;
  let allowedBranchId: string | null = null;

  if (!isCron) {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(user.role, "attendance:manual_override")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    actorId = user.id;
    if (!canAccessAllBranches(user.role)) {
      allowedBranchId = user.branchId ?? "__none__";
    }
  }

  try {
    const raw = await request.json().catch(() => ({}));
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid" }, { status: 400 });
    }

    const targetDateStr =
      parsed.data.date ??
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());

    const targetDate = new Date(`${targetDateStr}T00:00:00.000Z`);
    const branchFilter = allowedBranchId ?? parsed.data.branchId;

    const schedules = await prisma.employeeSchedule.findMany({
      where: {
        date: targetDate,
        ...(branchFilter ? { shift: { branchId: branchFilter } } : {}),
      },
      include: {
        shift: { select: { id: true, branchId: true, endTime: true, isOvernight: true } },
        user: { select: { id: true, isActive: true } },
      },
    });

    if (schedules.length === 0) {
      return NextResponse.json({ createdCount: 0, date: targetDateStr });
    }

    const userIds = schedules.map((s) => s.userId);
    const [existingAttendances, approvedLeaves] = await Promise.all([
      prisma.attendance.findMany({
        where: { date: targetDate, userId: { in: userIds } },
        select: { userId: true },
      }),
      prisma.leaveRequest.findMany({
        where: {
          userId: { in: userIds },
          status: "APPROVED",
          startDate: { lte: targetDate },
          endDate: { gte: targetDate },
        },
        select: { userId: true },
      }),
    ]);

    const attendedSet = new Set(existingAttendances.map((a) => a.userId));
    const leaveSet = new Set(approvedLeaves.map((l) => l.userId));

    const toCreate = schedules.filter(
      (s) => s.user.isActive && !attendedSet.has(s.userId) && !leaveSet.has(s.userId),
    );

    if (toCreate.length > 0) {
      await prisma.attendance.createMany({
        data: toCreate.map((s) => ({
          userId: s.userId,
          branchId: s.shift.branchId,
          shiftId: s.shiftId,
          date: targetDate,
          status: "ABSENT",
          verificationMethod: "MANUAL_OVERRIDE",
          overriddenById: actorId,
          notes: "Auto-marked ABSENT (tidak absen sesuai jadwal)",
        })),
        skipDuplicates: true,
      });

      await prisma.auditLog.create({
        data: {
          userId: actorId,
          action: "AUTO_MARK_ABSENT",
          entityType: "Attendance",
          entityId: targetDateStr,
          newValues: { date: targetDateStr, createdCount: toCreate.length },
        },
      });
    }

    return NextResponse.json({ createdCount: toCreate.length, date: targetDateStr });
  } catch (err) {
    console.error("[POST /api/admin/attendance/auto-absent]", err);
    return NextResponse.json({ error: "Gagal memproses auto-alfa" }, { status: 500 });
  }
}
