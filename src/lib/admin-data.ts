import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";
import { getSystemSettings } from "@/lib/settings";
import { getUserRoleMasterMap, hasRoleMasterDelegate } from "@/lib/role-master";
import { getUsersBankMap } from "@/lib/user-bank";
import { testStorageConnection } from "@/lib/storage";
import type {
  AttendanceRow,
  AuditRow,
  BranchRow,
  CorrectionRow,
  EmployeeLoanRow,
  EmployeeRow,
  LeaveRow,
  OvertimeRow,
  PayrollRow,
  ScheduleRow,
  ShiftRow,
} from "@/components/admin/types";

export async function requireAdminContext(nextPath = "/admin") {
  const user = await getSessionUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  if (user.role === "EMPLOYEE") {
    redirect("/employee/scan");
  }

  const allBranches = canAccessAllBranches(user.role);
  const branchWhere = allBranches ? {} : { id: user.branchId ?? "__none__" };
  const scopedWhere = allBranches
    ? {}
    : { branchId: user.branchId ?? "__none__" };

  return {
    user,
    allBranches,
    branchWhere,
    scopedWhere,
    permissions: {
      canOverrideAttendance: hasPermission(user.role, "attendance:manual_override"),
      canImportAttendance: hasPermission(user.role, "attendance:import"),
      canManageEmployees: hasPermission(user.role, "employee:manage"),
      canManageBranches: hasPermission(user.role, "branch:manage"),
      canManageShifts: hasPermission(user.role, "shift:manage"),
      canApproveFinal:
        hasPermission(user.role, "leave:approve_final") ||
        hasPermission(user.role, "overtime:approve_final"),
      canViewAuditLogs: hasPermission(user.role, "audit:view"),
      canManageSettings: hasPermission(user.role, "branch:manage"),
      canViewPayroll: hasPermission(user.role, "employee:view_sensitive"),
    },
  };
}

export async function getAdminShellData(
  userId: string,
  branchWhere: Record<string, unknown>,
) {
  const [actorRecord, branches, systemSettings] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { twoFactorEnabled: true },
    }),
    getBranchesData(branchWhere),
    getSystemSettings(),
  ]);

  return {
    twoFactorEnabled: Boolean(actorRecord?.twoFactorEnabled),
    branches,
    systemSettings,
  };
}

export async function getBranchesData(
  branchWhere: Record<string, unknown>,
): Promise<BranchRow[]> {
  return prisma.branch.findMany({
    where: branchWhere,
    select: {
      id: true,
      code: true,
      name: true,
      address: true,
      latitude: true,
      longitude: true,
      geofenceRadiusMeters: true,
      timezone: true,
      isActive: true,
    },
    orderBy: { code: "asc" },
  });
}

export async function getEmployeesData(
  scopedWhere: Record<string, unknown>,
): Promise<EmployeeRow[]> {
  const canSelectRoleMaster = hasRoleMasterDelegate();
  const [rows, roleMasterMap, bankMap] = await Promise.all([
    prisma.user.findMany({
      where: scopedWhere,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        employeeCode: true,
        phone: true,
        position: true,
        department: true,
        role: true,
        ...(canSelectRoleMaster
          ? {
              roleMasterId: true,
              roleMaster: { select: { name: true, badgeClass: true } },
            }
          : {}),
        branchId: true,
        payType: true,
        baseSalary: true,
        mealAllowance: true,
        transportAllowance: true,
        nightShiftAllowance: true,
        bpjsHealthDeduction: true,
        bpjsLaborDeduction: true,
        pph21Deduction: true,
        annualLeaveQuota: true,
        isActive: true,
        branch: { select: { name: true } },
      },
    }),
    canSelectRoleMaster ? Promise.resolve(null) : getUserRoleMasterMap(),
    getUsersBankMap(),
  ]);

  return rows.map((e) => {
    const fallbackRm = roleMasterMap?.get(e.id);
    const bankInfo = bankMap.get(e.id);
    const typedE = e as typeof e & {
      roleMasterId?: string | null;
      roleMaster?: { name: string; badgeClass: string } | null;
    };
    return {
      id: e.id,
      name: e.name,
      email: e.email,
      employeeCode: e.employeeCode,
      phone: e.phone,
      bankName: bankInfo?.bankName ?? null,
      bankAccountNumber: bankInfo?.bankAccountNumber ?? null,
      position: e.position,
      department: e.department,
      role: e.role,
      roleMasterId: typedE.roleMasterId ?? fallbackRm?.roleMasterId ?? null,
      roleMasterName: typedE.roleMaster?.name ?? fallbackRm?.roleMasterName ?? null,
      roleMasterBadge: typedE.roleMaster?.badgeClass ?? fallbackRm?.roleMasterBadge ?? null,
      branchId: e.branchId,
      payType: e.payType,
      baseSalary: e.baseSalary,
      mealAllowance: e.mealAllowance,
      transportAllowance: e.transportAllowance,
      nightShiftAllowance: e.nightShiftAllowance,
      bpjsHealthDeduction: e.bpjsHealthDeduction,
      bpjsLaborDeduction: e.bpjsLaborDeduction,
      pph21Deduction: e.pph21Deduction,
      annualLeaveQuota: e.annualLeaveQuota,
      branchName: e.branch?.name ?? null,
      isActive: e.isActive,
    };
  });
}

export async function getAttendancesData(
  scopedWhere: Record<string, unknown>,
  take = 60,
): Promise<AttendanceRow[]> {
  const rows = await prisma.attendance.findMany({
    where: scopedWhere,
    orderBy: [{ date: "desc" }, { clockInAt: "desc" }],
    take,
    include: {
      user: { select: { name: true, employeeCode: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  return rows.map((a) => ({
    id: a.id,
    userId: a.userId,
    date: a.date.toISOString(),
    userName: a.user.name,
    employeeCode: a.user.employeeCode,
    branchId: a.branchId,
    branchCode: a.branch.code,
    branchName: a.branch.name,
    clockInAt: a.clockInAt?.toISOString() ?? null,
    clockOutAt: a.clockOutAt?.toISOString() ?? null,
    hasClockInSelfie: Boolean(a.clockInSelfiePath),
    hasClockOutSelfie: Boolean(a.clockOutSelfiePath),
    status: a.status,
    lateMinutes: a.lateMinutes,
    verificationMethod: a.verificationMethod,
    notes: a.notes,
  }));
}

export async function getShiftsData(
  scopedWhere: Record<string, unknown>,
): Promise<ShiftRow[]> {
  const rows = await prisma.shift.findMany({
    where: scopedWhere,
    orderBy: [{ branchId: "asc" }, { startTime: "asc" }],
    include: { branch: { select: { code: true, name: true } } },
  });

  return rows.map((s) => ({
    id: s.id,
    branchId: s.branchId,
    branchCode: s.branch.code,
    branchName: s.branch.name,
    name: s.name,
    startTime: s.startTime,
    endTime: s.endTime,
    graceMinutes: s.graceMinutes,
    isOvernight: s.isOvernight,
    isActive: s.isActive,
  }));
}

export async function getSchedulesData(
  allBranches: boolean,
  branchId: string | null,
): Promise<ScheduleRow[]> {
  const rows = await prisma.employeeSchedule.findMany({
    where: allBranches ? {} : { shift: { branchId: branchId ?? "__none__" } },
    orderBy: { date: "desc" },
    take: 80,
    include: {
      user: { select: { id: true, name: true, employeeCode: true } },
      shift: {
        select: {
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          branch: { select: { code: true } },
        },
      },
    },
  });

  return rows.map((sc) => ({
    id: sc.id,
    date: sc.date.toISOString().slice(0, 10),
    userId: sc.user.id,
    userName: sc.user.name,
    shiftId: sc.shift.id,
    shiftName: sc.shift.name,
    startTime: sc.shift.startTime,
    endTime: sc.shift.endTime,
    branchCode: sc.shift.branch.code,
  }));
}

export async function getLeavesData(
  scopedWhere: Record<string, unknown>,
): Promise<LeaveRow[]> {
  const rows = await prisma.leaveRequest.findMany({
    where: scopedWhere,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      user: { select: { name: true, employeeCode: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  return rows.map((l) => ({
    id: l.id,
    userId: l.userId,
    userName: l.user.name,
    branchId: l.branchId,
    branchCode: l.branch.code,
    type: l.type,
    startDate: l.startDate.toISOString().slice(0, 10),
    endDate: l.endDate.toISOString().slice(0, 10),
    reason: l.reason,
    status: l.status,
  }));
}

export async function getOvertimesData(
  scopedWhere: Record<string, unknown>,
): Promise<OvertimeRow[]> {
  const rows = await prisma.overtimeRequest.findMany({
    where: scopedWhere,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      user: { select: { name: true, employeeCode: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  return rows.map((o) => ({
    id: o.id,
    userId: o.userId,
    userName: o.user.name,
    branchId: o.branchId,
    branchCode: o.branch.code,
    date: o.date.toISOString().slice(0, 10),
    startTime: o.startTime,
    endTime: o.endTime,
    durationMinutes: o.durationMinutes,
    reason: o.reason,
    status: o.status,
  }));
}

export async function getCorrectionsData(
  scopedWhere: Record<string, unknown>,
): Promise<CorrectionRow[]> {
  const rows = await prisma.attendanceCorrection.findMany({
    where: scopedWhere,
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      user: { select: { name: true } },
      branch: { select: { code: true } },
    },
  });

  return rows.map((c) => ({
    id: c.id,
    userId: c.userId,
    userName: c.user.name,
    branchId: c.branchId,
    branchCode: c.branch.code,
    date: c.date.toISOString().slice(0, 10),
    requestedClockIn: c.requestedClockIn,
    requestedClockOut: c.requestedClockOut,
    reason: c.reason,
    status: c.status,
  }));
}

export async function getPayrollsData(
  scopedWhere: Record<string, unknown>,
): Promise<PayrollRow[]> {
  if (!("payroll" in prisma)) return [];
  const rows = await prisma.payroll.findMany({
    where: scopedWhere,
    orderBy: [{ periodStart: "desc" }, { createdAt: "desc" }],
    take: 80,
    include: {
      user: { select: { name: true, employeeCode: true, position: true } },
      branch: { select: { code: true, name: true } },
    },
  });

  return rows.map((p) => ({
    id: p.id,
    userId: p.userId,
    userName: p.user.name,
    employeeCode: p.user.employeeCode,
    position: p.user.position,
    branchCode: p.branch.code,
    branchName: p.branch.name,
    periodStart: p.periodStart.toISOString().slice(0, 10),
    periodEnd: p.periodEnd.toISOString().slice(0, 10),
    payType: p.payType,
    baseSalary: p.baseSalary,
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
  }));
}

export async function getLoansData(
  scopedWhere: Record<string, unknown>,
): Promise<EmployeeLoanRow[]> {
  const rows = await prisma.employeeLoan.findMany({
    where: { user: scopedWhere },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });

  return rows.map((l) => ({
    id: l.id,
    userId: l.userId,
    userName: l.user.name,
    title: l.title,
    totalAmount: l.totalAmount,
    monthlyInstallment: l.monthlyInstallment,
    remainingAmount: l.remainingAmount,
    isActive: l.isActive,
  }));
}

export async function getAuditLogsData(): Promise<AuditRow[]> {
  const rows = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { user: { select: { name: true } } },
  });

  return rows.map((log) => ({
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    actorName: log.user?.name ?? "System",
    ipAddress: log.ipAddress,
    createdAt: log.createdAt.toISOString(),
  }));
}

export async function getSettingsPageData() {
  const [systemSettings, storageStatus] = await Promise.all([
    getSystemSettings(),
    testStorageConnection(),
  ]);
  return { systemSettings, storageStatus };
}
