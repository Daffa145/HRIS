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

const overrideSchema = z.object({
  attendanceId: z.string().cuid("ID absensi tidak valid."),
  status: z.enum(["PRESENT", "LATE", "ABSENT", "LEAVE", "HALF_DAY"]),
  lateMinutes: z.number().int().min(0).max(1440),
  notes: z.string().trim().min(3, "Alasan override minimal 3 karakter.").max(500),
});

export async function POST(request: NextRequest) {
  let user;
  try {
    user = await getSessionUser();
    assertPermission(user, "attendance:manual_override");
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
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = overrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.attendance.findUnique({
      where: { id: parsed.data.attendanceId },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Data absensi tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(user, existing.branchId);

    const updated = await prisma.attendance.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.status,
        lateMinutes: parsed.data.lateMinutes,
        notes: parsed.data.notes,
        verificationMethod: "MANUAL_OVERRIDE",
        overriddenById: user.id,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: "OVERRIDE_ATTENDANCE",
      entityType: "Attendance",
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        lateMinutes: existing.lateMinutes,
        notes: existing.notes,
        verificationMethod: existing.verificationMethod,
      },
      newValues: {
        status: updated.status,
        lateMinutes: updated.lateMinutes,
        notes: updated.notes,
        verificationMethod: updated.verificationMethod,
      },
    });

    return NextResponse.json({ attendance: updated });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[POST /api/admin/attendance/override] Error:", err);
    return NextResponse.json(
      { error: "Gagal melakukan override absensi." },
      { status: 500 }
    );
  }
}
