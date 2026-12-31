import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { getAnnualLeaveSummary } from "@/lib/leave-balance";
import { getUserBankInfo } from "@/lib/user-bank";
import { EmployeePortalClient } from "@/components/employee/EmployeePortalClient";

async function EmployeeHistoryContent() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    redirect("/login?next=/employee");
  }

  const [profile, bankInfo, attendances, leaves, overtimes, schedules, corrections, payslips, settings, leaveBalance] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: sessionUser.id },
        select: { phone: true, position: true },
      }),
      getUserBankInfo(sessionUser.id),
      prisma.attendance.findMany({
        where: { userId: sessionUser.id },
        orderBy: { date: "desc" },
        take: 14,
        include: {
          branch: { select: { name: true, code: true } },
        },
      }),
      prisma.leaveRequest.findMany({
        where: { userId: sessionUser.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.overtimeRequest.findMany({
        where: { userId: sessionUser.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.employeeSchedule.findMany({
        where: { userId: sessionUser.id },
        orderBy: { date: "desc" },
        take: 30,
        include: {
          shift: {
            select: {
              name: true,
              startTime: true,
              endTime: true,
              branch: { select: { code: true } },
            },
          },
        },
      }),
      prisma.attendanceCorrection.findMany({
        where: { userId: sessionUser.id },
        orderBy: { createdAt: "desc" },
        take: 20,
      }),
      prisma.payroll.findMany({
        where: {
          userId: sessionUser.id,
          status: { in: ["FINALIZED", "PAID"] },
        },
        orderBy: { periodStart: "desc" },
        take: 12,
        include: { branch: { select: { name: true } } },
      }),
      getSystemSettings(),
      getAnnualLeaveSummary(sessionUser.id),
    ]);

  return (
    <EmployeePortalClient
      user={{
        id: sessionUser.id,
        name: sessionUser.name,
        email: sessionUser.email,
        role: sessionUser.role,
        branchId: sessionUser.branchId,
        phone: profile?.phone ?? null,
        position: profile?.position ?? null,
        bankName: bankInfo?.bankName ?? null,
        bankAccountNumber: bankInfo?.bankAccountNumber ?? null,
      }}
      systemName={settings.systemName}
      leaveBalance={leaveBalance}
      attendances={attendances.map((a) => ({
        id: a.id,
        date: a.date.toISOString(),
        branchName: a.branch.name,
        branchCode: a.branch.code,
        clockInAt: a.clockInAt?.toISOString() ?? null,
        clockOutAt: a.clockOutAt?.toISOString() ?? null,
        status: a.status,
        lateMinutes: a.lateMinutes,
      }))}
      leaves={leaves.map((l) => ({
        id: l.id,
        type: l.type,
        startDate: l.startDate.toISOString().slice(0, 10),
        endDate: l.endDate.toISOString().slice(0, 10),
        reason: l.reason,
        status: l.status,
      }))}
      overtimes={overtimes.map((o) => ({
        id: o.id,
        date: o.date.toISOString().slice(0, 10),
        startTime: o.startTime,
        endTime: o.endTime,
        durationMinutes: o.durationMinutes,
        reason: o.reason,
        status: o.status,
      }))}
      schedules={schedules.map((sc) => ({
        id: sc.id,
        date: sc.date.toISOString().slice(0, 10),
        shiftName: sc.shift.name,
        startTime: sc.shift.startTime,
        endTime: sc.shift.endTime,
        branchCode: sc.shift.branch.code,
      }))}
      corrections={corrections.map((c) => ({
        id: c.id,
        date: c.date.toISOString().slice(0, 10),
        requestedClockIn: c.requestedClockIn,
        requestedClockOut: c.requestedClockOut,
        reason: c.reason,
        status: c.status,
      }))}
      payslips={payslips.map((p) => ({
        id: p.id,
        periodStart: p.periodStart.toISOString().slice(0, 10),
        periodEnd: p.periodEnd.toISOString().slice(0, 10),
        branchName: p.branch.name,
        payType: p.payType,
        presentDays: p.presentDays,
        lateMinutesTotal: p.lateMinutesTotal,
        overtimeMinutesTotal: p.overtimeMinutesTotal,
        grossPay: p.grossPay,
        allowances: p.allowances,
        overtimePay: p.overtimePay,
        deductions: p.deductions,
        bpjsDeduction: p.bpjsDeduction,
        taxDeduction: p.taxDeduction,
        loanDeduction: p.loanDeduction,
        netPay: p.netPay,
        status: p.status,
      }))}
    />
  );
}

export default function EmployeePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <EmployeeHistoryContent />
    </Suspense>
  );
}
