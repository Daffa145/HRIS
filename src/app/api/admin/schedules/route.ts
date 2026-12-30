import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  assertPermission,
  canAccessAllBranches,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const assignScheduleSchema = z.object({
  userId: z.string().cuid("ID karyawan tidak valid."),
  shiftId: z.string().cuid("ID shift tidak valid."),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal YYYY-MM-DD."),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const allBranches = canAccessAllBranches(user.role);
  const schedules = await prisma.employeeSchedule.findMany({
    where: allBranches
      ? {}
      : { shift: { branchId: user.branchId ?? "__none__" } },
    orderBy: [{ date: "desc" }],
    take: 100,
    include: {
      user: { select: { id: true, name: true, employeeCode: true } },
      shift: {
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          branch: { select: { code: true, name: true } },
        },
      },
    },
  });

  return NextResponse.json({ schedules });
}

export async function POST(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "shift:manage");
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

  const parsed = assignScheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data jadwal tidak valid." },
      { status: 400 }
    );
  }

  try {
    const shift = await prisma.shift.findUnique({
      where: { id: parsed.data.shiftId },
    });
    if (!shift) {
      return NextResponse.json({ error: "Shift tidak ditemukan." }, { status: 404 });
    }

    assertBranchAccess(actor, shift.branchId);

    const start = new Date(`${parsed.data.startDate}T00:00:00.000Z`);
    const end = new Date(`${parsed.data.endDate}T00:00:00.000Z`);
    if (end < start) {
      return NextResponse.json(
        { error: "Tanggal selesai harus >= tanggal mulai." },
        { status: 400 }
      );
    }

    const dates: Date[] = [];
    const cursor = new Date(start);
    while (cursor <= end && dates.length < 31) {
      dates.push(new Date(cursor));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const createdItems = [];
    for (const d of dates) {
      const item = await prisma.employeeSchedule.upsert({
        where: {
          userId_date: {
            userId: parsed.data.userId,
            date: d,
          },
        },
        update: { shiftId: parsed.data.shiftId },
        create: {
          userId: parsed.data.userId,
          shiftId: parsed.data.shiftId,
          date: d,
        },
        include: {
          user: { select: { id: true, name: true, employeeCode: true } },
          shift: {
            select: {
              id: true,
              name: true,
              startTime: true,
              endTime: true,
              branch: { select: { code: true, name: true } },
            },
          },
        },
      });
      createdItems.push(item);
    }

    await recordAuditLog({
      userId: actor.id,
      action: "ASSIGN_SHIFT_SCHEDULE",
      entityType: "EmployeeSchedule",
      entityId: parsed.data.userId,
      newValues: {
        shiftId: parsed.data.shiftId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate,
        daysCount: createdItems.length,
      },
    });

    return NextResponse.json({ schedules: createdItems }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menyimpan jadwal shift karyawan." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "shift:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!id) {
    return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
  }

  try {
    const existing = await prisma.employeeSchedule.findUnique({
      where: { id },
      include: { shift: { select: { branchId: true } } },
    });
    if (!existing) {
      return NextResponse.json(
        { error: "Jadwal tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, existing.shift.branchId);
    await prisma.employeeSchedule.delete({ where: { id } });

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_SHIFT_SCHEDULE",
      entityType: "EmployeeSchedule",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menghapus jadwal shift." },
      { status: 500 }
    );
  }
}
