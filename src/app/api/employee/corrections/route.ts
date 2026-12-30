import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { notifyBranchApprovers } from "@/lib/notifications";

const createCorrectionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD"),
  requestedClockIn: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .or(z.literal("")),
  requestedClockOut: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .or(z.literal("")),
  reason: z.string().min(5, "Alasan minimal 5 karakter").max(500),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!user.branchId) {
    return NextResponse.json(
      { error: "Akun belum terhubung ke cabang manapun." },
      { status: 400 },
    );
  }

  try {
    const body = await request.json();
    const parsed = createCorrectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid" },
        { status: 400 },
      );
    }

    const { date, requestedClockIn, requestedClockOut, reason } = parsed.data;
    if (!requestedClockIn && !requestedClockOut) {
      return NextResponse.json(
        { error: "Isi minimal jam masuk atau jam pulang yang dikoreksi." },
        { status: 400 },
      );
    }

    const correction = await prisma.attendanceCorrection.create({
      data: {
        userId: user.id,
        branchId: user.branchId,
        date: new Date(`${date}T00:00:00.000Z`),
        requestedClockIn: requestedClockIn || null,
        requestedClockOut: requestedClockOut || null,
        reason,
      },
    });

    await notifyBranchApprovers({
      branchId: user.branchId,
      excludeUserId: user.id,
      title: "Pengajuan Koreksi Absen",
      message: `${user.name} mengajukan koreksi absen tanggal ${date}.`,
      link: "/admin/requests",
    });

    return NextResponse.json({
      correction: {
        id: correction.id,
        date: correction.date.toISOString().slice(0, 10),
        requestedClockIn: correction.requestedClockIn,
        requestedClockOut: correction.requestedClockOut,
        reason: correction.reason,
        status: correction.status,
      },
    });
  } catch (err) {
    console.error("[POST /api/employee/corrections]", err);
    return NextResponse.json(
      { error: "Gagal membuat pengajuan koreksi absen" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID wajib diisi" }, { status: 400 });
  }

  const existing = await prisma.attendanceCorrection.findFirst({
    where: { id, userId: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Data tidak ditemukan" }, { status: 404 });
  }
  if (existing.status !== "PENDING") {
    return NextResponse.json(
      { error: "Hanya pengajuan PENDING yang bisa dibatalkan" },
      { status: 400 },
    );
  }

  await prisma.attendanceCorrection.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
