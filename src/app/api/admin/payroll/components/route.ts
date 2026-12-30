import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const updateSchema = z.object({
  userId: z.string().cuid(),
  mealAllowance: z.number().int().min(0),
  transportAllowance: z.number().int().min(0),
  nightShiftAllowance: z.number().int().min(0),
  bpjsHealthDeduction: z.number().int().min(0),
  bpjsLaborDeduction: z.number().int().min(0),
  pph21Deduction: z.number().int().min(0),
});

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user || !hasPermission(user.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input komponen gaji tidak valid" }, { status: 400 });
    }

    const { userId, ...data } = parsed.data;
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, branchId: true },
    });
    if (!target) {
      return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
    }
    if (!canAccessAllBranches(user.role) && target.branchId !== user.branchId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.user.update({
      where: { id: userId },
      data,
    });

    await recordAuditLog({
      userId: user.id,
      action: "UPDATE_PAYROLL_COMPONENTS",
      entityType: "User",
      entityId: userId,
      newValues: data,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[PATCH /api/admin/payroll/components]", err);
    return NextResponse.json({ error: "Gagal memperbarui komponen gaji" }, { status: 500 });
  }
}
