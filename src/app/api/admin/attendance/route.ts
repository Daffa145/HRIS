import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const createAttendanceSchema = z.object({
  userId: z.string().cuid("ID karyawan tidak valid."),
  branchId: z.string().cuid("ID cabang tidak valid."),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD."),
  clockInTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  clockOutTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  status: z.enum(["PRESENT", "LATE", "ABSENT", "LEAVE", "HALF_DAY"]),
  lateMinutes: z.number().int().min(0).max(1440).default(0),
  notes: z.string().trim().min(3, "Catatan minimal 3 karakter.").max(500),
});

export async function POST(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "attendance:manual_override");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = createAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data absensi tidak valid." },
      { status: 400 }
    );
  }

  try {
    assertBranchAccess(actor, parsed.data.branchId);

    const dateObj = new Date(`${parsed.data.date}T00:00:00.000Z`);
    const clockInAt = parsed.data.clockInTime
      ? new Date(`${parsed.data.date}T${parsed.data.clockInTime}:00+07:00`)
      : null;
    const clockOutAt = parsed.data.clockOutTime
      ? new Date(`${parsed.data.date}T${parsed.data.clockOutTime}:00+07:00`)
      : null;

    const existing = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: parsed.data.userId,
          date: dateObj,
        },
      },
    });

    if (existing) {
      return NextResponse.json(
        {
          error:
            "Absensi karyawan pada tanggal tersebut sudah ada. Gunakan Override untuk mengubahnya.",
        },
        { status: 409 }
      );
    }

    const created = await prisma.attendance.create({
      data: {
        userId: parsed.data.userId,
        branchId: parsed.data.branchId,
        date: dateObj,
        clockInAt,
        clockOutAt,
        status: parsed.data.status,
        lateMinutes: parsed.data.lateMinutes,
        notes: parsed.data.notes,
        verificationMethod: "MANUAL_OVERRIDE",
        overriddenById: actor.id,
      },
      include: {
        user: { select: { name: true, employeeCode: true } },
        branch: { select: { code: true, name: true } },
      },
    });

    await recordAuditLog({
      userId: actor.id,
      action: "CREATE_ATTENDANCE_MANUAL",
      entityType: "Attendance",
      entityId: created.id,
      newValues: {
        userId: created.userId,
        date: parsed.data.date,
        status: created.status,
        notes: created.notes,
      },
    });

    return NextResponse.json({ attendance: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[POST /api/admin/attendance] Error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan absensi manual." },
      { status: 500 }
    );
  }
}
