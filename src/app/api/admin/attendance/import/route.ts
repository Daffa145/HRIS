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

const importSchema = z.object({
  branchId: z.string().cuid("ID cabang tidak valid."),
  csvText: z.string().trim().min(5, "Isi CSV tidak boleh kosong.").max(200_000),
});

export async function POST(request: NextRequest) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "attendance:import");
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

  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data import tidak valid." },
      { status: 400 }
    );
  }

  try {
    assertBranchAccess(actor, parsed.data.branchId);

    const lines = parsed.data.csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return NextResponse.json({ error: "Tidak ada baris CSV." }, { status: 400 });
    }

    // Lewati header jika baris pertama mengandung "employeeCode" / "kode"
    const startIdx =
      lines[0].toLowerCase().includes("employeecode") ||
      lines[0].toLowerCase().includes("kode")
        ? 1
        : 0;

    let importedCount = 0;
    const errors: string[] = [];

    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      const [empCode, dateStr, clockInStr, clockOutStr, statusRaw] = cols;

      if (!empCode || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr || "")) {
        errors.push(`Baris ${i + 1}: format kode/tanggal tidak valid.`);
        continue;
      }

      const employee = await prisma.user.findUnique({
        where: { employeeCode: empCode },
        select: { id: true },
      });
      if (!employee) {
        errors.push(`Baris ${i + 1}: karyawan '${empCode}' tidak ditemukan.`);
        continue;
      }

      const validStatus = ["PRESENT", "LATE", "ABSENT", "LEAVE", "HALF_DAY"].includes(
        (statusRaw || "").toUpperCase()
      )
        ? ((statusRaw || "PRESENT").toUpperCase() as
            | "PRESENT"
            | "LATE"
            | "ABSENT"
            | "LEAVE"
            | "HALF_DAY")
        : "PRESENT";

      const dateObj = new Date(`${dateStr}T00:00:00.000Z`);
      const clockInAt =
        clockInStr && /^\d{2}:\d{2}$/.test(clockInStr)
          ? new Date(`${dateStr}T${clockInStr}:00+07:00`)
          : null;
      const clockOutAt =
        clockOutStr && /^\d{2}:\d{2}$/.test(clockOutStr)
          ? new Date(`${dateStr}T${clockOutStr}:00+07:00`)
          : null;

      await prisma.attendance.upsert({
        where: {
          userId_date: {
            userId: employee.id,
            date: dateObj,
          },
        },
        update: {
          branchId: parsed.data.branchId,
          clockInAt,
          clockOutAt,
          status: validStatus,
          verificationMethod: "FINGERPRINT_IMPORT",
          overriddenById: actor.id,
        },
        create: {
          userId: employee.id,
          branchId: parsed.data.branchId,
          date: dateObj,
          clockInAt,
          clockOutAt,
          status: validStatus,
          verificationMethod: "FINGERPRINT_IMPORT",
          overriddenById: actor.id,
        },
      });
      importedCount += 1;
    }

    await recordAuditLog({
      userId: actor.id,
      action: "IMPORT_ATTENDANCE_CSV",
      entityType: "Attendance",
      entityId: parsed.data.branchId,
      newValues: { importedCount, errorCount: errors.length },
    });

    return NextResponse.json({ importedCount, errors });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal memproses import CSV absensi." },
      { status: 500 }
    );
  }
}
