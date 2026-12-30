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
import { notifyUser } from "@/lib/notifications";

const patchPayrollSchema = z.object({
  status: z.enum(["DRAFT", "FINALIZED", "PAID"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = patchPayrollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Status tidak valid." }, { status: 400 });
  }

  try {
    const existing = await prisma.payroll.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Data payroll tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, existing.branchId);

    const updated = await prisma.payroll.update({
      where: { id },
      data: { status: parsed.data.status },
    });

    if (
      parsed.data.status === "PAID" &&
      existing.status !== "PAID" &&
      existing.loanDeduction > 0
    ) {
      const loans = await prisma.employeeLoan.findMany({
        where: { userId: existing.userId, isActive: true, remainingAmount: { gt: 0 } },
        orderBy: { createdAt: "asc" },
      });
      for (const loan of loans) {
        const pay = Math.min(loan.monthlyInstallment, loan.remainingAmount);
        const remaining = loan.remainingAmount - pay;
        await prisma.employeeLoan.update({
          where: { id: loan.id },
          data: { remainingAmount: remaining, isActive: remaining > 0 },
        });
      }
    }

    if (parsed.data.status === "FINALIZED" || parsed.data.status === "PAID") {
      await notifyUser({
        userId: existing.userId,
        title: `Slip Gaji ${parsed.data.status === "PAID" ? "Sudah Dibayar" : "Terbit"}`,
        message: `Slip gaji periode ${existing.periodStart.toISOString().slice(0, 10)} s/d ${existing.periodEnd.toISOString().slice(0, 10)} telah ${
          parsed.data.status === "PAID" ? "dibayarkan" : "difinalisasi"
        }.`,
        link: "/employee",
      });
    }

    await recordAuditLog({
      userId: actor.id,
      action: "UPDATE_PAYROLL_STATUS",
      entityType: "Payroll",
      entityId: id,
      oldValues: { status: existing.status },
      newValues: { status: updated.status },
    });

    return NextResponse.json({ payroll: updated });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal memperbarui status payroll." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:manage");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  try {
    const existing = await prisma.payroll.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Data payroll tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, existing.branchId);
    await prisma.payroll.delete({ where: { id } });

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_PAYROLL",
      entityType: "Payroll",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menghapus payroll." },
      { status: 500 }
    );
  }
}
