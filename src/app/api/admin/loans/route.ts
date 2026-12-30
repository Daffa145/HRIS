import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";

const createLoanSchema = z.object({
  userId: z.string().cuid(),
  title: z.string().min(2).max(120),
  totalAmount: z.number().int().positive(),
  monthlyInstallment: z.number().int().positive(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !hasPermission(user.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createLoanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Data kasbon tidak valid" }, { status: 400 });
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { id: true, name: true, branchId: true },
    });
    if (!target) {
      return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
    }
    if (!canAccessAllBranches(user.role) && target.branchId !== user.branchId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const loan = await prisma.employeeLoan.create({
      data: {
        userId: parsed.data.userId,
        title: parsed.data.title,
        totalAmount: parsed.data.totalAmount,
        monthlyInstallment: parsed.data.monthlyInstallment,
        remainingAmount: parsed.data.totalAmount,
      },
    });

    return NextResponse.json({
      loan: {
        id: loan.id,
        userId: loan.userId,
        userName: target.name,
        title: loan.title,
        totalAmount: loan.totalAmount,
        monthlyInstallment: loan.monthlyInstallment,
        remainingAmount: loan.remainingAmount,
        isActive: loan.isActive,
      },
    });
  } catch (err) {
    console.error("[POST /api/admin/loans]", err);
    return NextResponse.json({ error: "Gagal menyimpan kasbon" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user || !hasPermission(user.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID wajib diisi" }, { status: 400 });
  }

  const existing = await prisma.employeeLoan.findUnique({
    where: { id },
    include: { user: { select: { branchId: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Kasbon tidak ditemukan" }, { status: 404 });
  }
  if (!canAccessAllBranches(user.role) && existing.user.branchId !== user.branchId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.employeeLoan.delete({ where: { id } });
  await recordAuditLog({
    userId: user.id,
    action: "DELETE_EMPLOYEE_LOAN",
    entityType: "EmployeeLoan",
    entityId: id,
  });
  return NextResponse.json({ ok: true });
}
