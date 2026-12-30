import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";
import { notifyUser } from "@/lib/notifications";

const patchSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().max(300).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(user.role, "attendance:manual_override")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const existing = await prisma.attendanceCorrection.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Koreksi tidak ditemukan" }, { status: 404 });
  }
  if (!canAccessAllBranches(user.role) && existing.branchId !== user.branchId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid" }, { status: 400 });
    }

    const { status, rejectionReason } = parsed.data;
    const updated = await prisma.attendanceCorrection.update({
      where: { id },
      data: {
        status,
        reviewedById: user.id,
        reviewedAt: new Date(),
        rejectionReason: status === "REJECTED" ? rejectionReason ?? null : null,
      },
    });

    const dateStr = existing.date.toISOString().slice(0, 10);

    if (status === "APPROVED") {
      const clockInAt = existing.requestedClockIn
        ? new Date(`${dateStr}T${existing.requestedClockIn}:00+07:00`)
        : undefined;
      const clockOutAt = existing.requestedClockOut
        ? new Date(`${dateStr}T${existing.requestedClockOut}:00+07:00`)
        : undefined;

      await prisma.attendance.upsert({
        where: {
          userId_date: {
            userId: existing.userId,
            date: existing.date,
          },
        },
        update: {
          ...(clockInAt ? { clockInAt } : {}),
          ...(clockOutAt ? { clockOutAt } : {}),
          status: "PRESENT",
          verificationMethod: "MANUAL_OVERRIDE",
          overriddenById: user.id,
          notes: `Koreksi disetujui: ${existing.reason}`,
        },
        create: {
          userId: existing.userId,
          branchId: existing.branchId,
          date: existing.date,
          clockInAt: clockInAt ?? null,
          clockOutAt: clockOutAt ?? null,
          status: "PRESENT",
          verificationMethod: "MANUAL_OVERRIDE",
          overriddenById: user.id,
          notes: `Koreksi disetujui: ${existing.reason}`,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: user.id,
        action: `CORRECTION_${status}`,
        entityType: "AttendanceCorrection",
        entityId: id,
        newValues: { status, date: dateStr },
      },
    });

    await notifyUser({
      userId: existing.userId,
      title: `Koreksi Absen ${status === "APPROVED" ? "Disetujui" : "Ditolak"}`,
      message: `Pengajuan koreksi absen tanggal ${dateStr} telah ${
        status === "APPROVED" ? "disetujui" : "ditolak"
      }.`,
      link: "/employee",
    });

    return NextResponse.json({ correction: updated });
  } catch (err) {
    console.error("[PATCH /api/admin/corrections/[id]]", err);
    return NextResponse.json({ error: "Gagal memproses koreksi" }, { status: 500 });
  }
}
