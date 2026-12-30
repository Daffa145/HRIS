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

const generatePayrollSchema = z.object({
  branchId: z.string().cuid("ID cabang tidak valid."),
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET() {
  let actor;
  try {
    actor = await getSessionUser();
    assertPermission(actor, "employee:view_sensitive");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const allBranches = canAccessAllBranches(actor.role);
  const payrolls = await prisma.payroll.findMany({
    where: allBranches ? {} : { branchId: actor.branchId ?? "__none__" },
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      user: { select: { name: true, employeeCode: true, position: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  return NextResponse.json({ payrolls });
}

export async function POST(request: NextRequest) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = generatePayrollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data payroll tidak valid." },
      { status: 400 }
    );
  }

  try {
    assertBranchAccess(actor, parsed.data.branchId);

    const start = new Date(`${parsed.data.periodStart}T00:00:00.000Z`);
    const end = new Date(`${parsed.data.periodEnd}T00:00:00.000Z`);
    if (end < start) {
      return NextResponse.json(
        { error: "Tanggal akhir harus >= tanggal mulai." },
        { status: 400 }
      );
    }

    const employees = await prisma.user.findMany({
      where: { branchId: parsed.data.branchId, isActive: true },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        position: true,
        payType: true,
        baseSalary: true,
        mealAllowance: true,
        transportAllowance: true,
        nightShiftAllowance: true,
        bpjsHealthDeduction: true,
        bpjsLaborDeduction: true,
        pph21Deduction: true,
      },
    });

    const results = [];

    for (const emp of employees) {
      const [attendances, approvedOvertimes, activeLoans] = await Promise.all([
        prisma.attendance.findMany({
          where: {
            userId: emp.id,
            date: { gte: start, lte: end },
          },
          select: {
            status: true,
            lateMinutes: true,
            shift: { select: { isOvernight: true } },
          },
        }),
        prisma.overtimeRequest.findMany({
          where: {
            userId: emp.id,
            status: "APPROVED",
            date: { gte: start, lte: end },
          },
          select: { durationMinutes: true },
        }),
        prisma.employeeLoan.findMany({
          where: {
            userId: emp.id,
            isActive: true,
            remainingAmount: { gt: 0 },
          },
          select: { monthlyInstallment: true, remainingAmount: true },
        }),
      ]);

      const presentDays = attendances.filter(
        (a) => a.status === "PRESENT" || a.status === "LATE"
      ).length;
      const overnightDays = attendances.filter(
        (a) =>
          (a.status === "PRESENT" || a.status === "LATE") &&
          Boolean(a.shift?.isOvernight)
      ).length;
      const lateMinutesTotal = attendances.reduce(
        (sum, a) => sum + a.lateMinutes,
        0
      );
      const overtimeMinutesTotal = approvedOvertimes.reduce(
        (sum, o) => sum + o.durationMinutes,
        0
      );

      let grossPay = 0;
      let hourlyRate = 0;
      if (emp.payType === "MONTHLY") {
        grossPay = emp.baseSalary;
        hourlyRate = Math.round(emp.baseSalary / 173);
      } else if (emp.payType === "DAILY") {
        grossPay = emp.baseSalary * presentDays;
        hourlyRate = Math.round(emp.baseSalary / 8);
      } else {
        grossPay = emp.baseSalary * presentDays * 8;
        hourlyRate = emp.baseSalary;
      }

      const allowances =
        (emp.mealAllowance + emp.transportAllowance) * presentDays +
        emp.nightShiftAllowance * overnightDays;
      const overtimePay = Math.round(
        (hourlyRate * 1.5 * overtimeMinutesTotal) / 60
      );
      const deductions = Math.round((hourlyRate * lateMinutesTotal) / 60);
      const bpjsDeduction = emp.bpjsHealthDeduction + emp.bpjsLaborDeduction;
      const taxDeduction = emp.pph21Deduction;
      const loanDeduction = activeLoans.reduce(
        (sum, loan) => sum + Math.min(loan.monthlyInstallment, loan.remainingAmount),
        0
      );
      const netPay = Math.max(
        0,
        grossPay +
          allowances +
          overtimePay -
          deductions -
          bpjsDeduction -
          taxDeduction -
          loanDeduction
      );

      const saved = await prisma.payroll.upsert({
        where: {
          userId_periodStart_periodEnd: {
            userId: emp.id,
            periodStart: start,
            periodEnd: end,
          },
        },
        update: {
          branchId: parsed.data.branchId,
          payType: emp.payType,
          baseSalary: emp.baseSalary,
          presentDays,
          lateMinutesTotal,
          overtimeMinutesTotal,
          grossPay,
          allowances,
          overtimePay,
          deductions,
          bpjsDeduction,
          taxDeduction,
          loanDeduction,
          netPay,
        },
        create: {
          userId: emp.id,
          branchId: parsed.data.branchId,
          periodStart: start,
          periodEnd: end,
          payType: emp.payType,
          baseSalary: emp.baseSalary,
          presentDays,
          lateMinutesTotal,
          overtimeMinutesTotal,
          grossPay,
          allowances,
          overtimePay,
          deductions,
          bpjsDeduction,
          taxDeduction,
          loanDeduction,
          netPay,
        },
        include: {
          user: { select: { name: true, employeeCode: true, position: true } },
          branch: { select: { code: true, name: true } },
        },
      });
      results.push(saved);
    }

    await recordAuditLog({
      userId: actor.id,
      action: "GENERATE_PAYROLL",
      entityType: "Payroll",
      entityId: parsed.data.branchId,
      newValues: {
        periodStart: parsed.data.periodStart,
        periodEnd: parsed.data.periodEnd,
        count: results.length,
      },
    });

    return NextResponse.json({ payrolls: results }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    console.error("[POST /api/admin/payroll] Error:", err);
    return NextResponse.json(
      { error: "Gagal menghitung payroll." },
      { status: 500 }
    );
  }
}
