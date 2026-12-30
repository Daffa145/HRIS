import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  canAccessAllBranches,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { countInclusiveDays, getAnnualLeaveSummary } from "@/lib/leave-balance";

const createLeaveSchema = z.object({
  kind: z.literal("LEAVE"),
  userId: z.string().cuid(),
  branchId: z.string().cuid(),
  type: z.enum(["ANNUAL", "SICK", "PERMIT", "UNPAID"]),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().trim().min(3, "Alasan minimal 3 karakter.").max(500),
});

const createOvertimeSchema = z.object({
  kind: z.literal("OVERTIME"),
  userId: z.string().cuid(),
  branchId: z.string().cuid(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  durationMinutes: z.number().int().min(15).max(720),
  reason: z.string().trim().min(3, "Alasan minimal 3 karakter.").max(500),
});

const createRequestSchema = z.discriminatedUnion("kind", [
  createLeaveSchema,
  createOvertimeSchema,
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const allBranches = canAccessAllBranches(user.role);
  const where =
    user.role === "EMPLOYEE"
      ? { userId: user.id }
      : allBranches
      ? {}
      : { branchId: user.branchId ?? "__none__" };

  const [leaves, overtimes] = await Promise.all([
    prisma.leaveRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        user: { select: { name: true, employeeCode: true } },
        branch: { select: { code: true, name: true } },
      },
    }),
    prisma.overtimeRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      include: {
        user: { select: { name: true, employeeCode: true } },
        branch: { select: { code: true, name: true } },
      },
    }),
  ]);

  return NextResponse.json({ leaves, overtimes });
}

export async function POST(request: NextRequest) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = createRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data pengajuan tidak valid." },
      { status: 400 }
    );
  }

  try {
    if (actor.role === "EMPLOYEE" && parsed.data.userId !== actor.id) {
      return NextResponse.json(
        { error: "Karyawan hanya dapat membuat pengajuan untuk diri sendiri." },
        { status: 403 }
      );
    }

    assertBranchAccess(actor, parsed.data.branchId);

    if (parsed.data.kind === "LEAVE") {
      const startDate = new Date(`${parsed.data.startDate}T00:00:00.000Z`);
      const endDate = new Date(`${parsed.data.endDate}T00:00:00.000Z`);
      if (endDate < startDate) {
        return NextResponse.json(
          { error: "Tanggal selesai cuti harus >= tanggal mulai." },
          { status: 400 }
        );
      }

      if (parsed.data.type === "ANNUAL") {
        const requestedDays = countInclusiveDays(startDate, endDate);
        const balance = await getAnnualLeaveSummary(
          parsed.data.userId,
          startDate.getUTCFullYear()
        );
        if (requestedDays > balance.remainingDays) {
          return NextResponse.json(
            {
              error: `Sisa kuota cuti tahunan tidak mencukupi (tersisa ${balance.remainingDays} hari dari ${balance.quota} hari, diajukan ${requestedDays} hari).`,
            },
            { status: 400 }
          );
        }
      }

      const created = await prisma.leaveRequest.create({
        data: {
          userId: parsed.data.userId,
          branchId: parsed.data.branchId,
          type: parsed.data.type,
          startDate,
          endDate,
          reason: parsed.data.reason,
        },
        include: {
          user: { select: { name: true, employeeCode: true } },
          branch: { select: { code: true, name: true } },
        },
      });

      await recordAuditLog({
        userId: actor.id,
        action: "CREATE_LEAVE_REQUEST",
        entityType: "LeaveRequest",
        entityId: created.id,
        newValues: { type: created.type, reason: created.reason },
      });

      return NextResponse.json({ leave: created }, { status: 201 });
    }

    const created = await prisma.overtimeRequest.create({
      data: {
        userId: parsed.data.userId,
        branchId: parsed.data.branchId,
        date: new Date(`${parsed.data.date}T00:00:00.000Z`),
        startTime: parsed.data.startTime,
        endTime: parsed.data.endTime,
        durationMinutes: parsed.data.durationMinutes,
        reason: parsed.data.reason,
      },
      include: {
        user: { select: { name: true, employeeCode: true } },
        branch: { select: { code: true, name: true } },
      },
    });

    await recordAuditLog({
      userId: actor.id,
      action: "CREATE_OVERTIME_REQUEST",
      entityType: "OvertimeRequest",
      entityId: created.id,
      newValues: {
        durationMinutes: created.durationMinutes,
        reason: created.reason,
      },
    });

    return NextResponse.json({ overtime: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[POST /api/admin/requests] Error:", err);
    return NextResponse.json(
      { error: "Gagal membuat pengajuan." },
      { status: 500 }
    );
  }
}
