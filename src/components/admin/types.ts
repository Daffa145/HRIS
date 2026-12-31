export interface BranchRow {
  id: string;
  code: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  timezone: string;
  isActive: boolean;
}

export interface ShiftRow {
  id: string;
  branchId: string;
  branchCode: string;
  branchName: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  isOvernight: boolean;
  isActive: boolean;
}

export interface ScheduleRow {
  id: string;
  date: string;
  userId: string;
  userName: string;
  shiftId: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  branchCode: string;
}

export interface AttendanceRow {
  id: string;
  userId: string;
  date: string;
  userName: string;
  employeeCode: string | null;
  branchId: string;
  branchCode: string;
  branchName: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  hasClockInSelfie?: boolean;
  hasClockOutSelfie?: boolean;
  status: "PRESENT" | "LATE" | "ABSENT" | "LEAVE" | "HALF_DAY";
  lateMinutes: number;
  verificationMethod: string;
  notes: string | null;
}

export interface EmployeeRow {
  id: string;
  name: string;
  email: string;
  employeeCode: string | null;
  phone: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  position: string | null;
  department: string | null;
  role: "SUPER_ADMIN" | "HR_ADMIN" | "BRANCH_MANAGER" | "EMPLOYEE";
  roleMasterId?: string | null;
  roleMasterName?: string | null;
  roleMasterBadge?: string | null;
  branchId: string | null;
  payType: "MONTHLY" | "DAILY" | "HOURLY";
  baseSalary: number;
  mealAllowance?: number;
  transportAllowance?: number;
  nightShiftAllowance?: number;
  bpjsHealthDeduction?: number;
  bpjsLaborDeduction?: number;
  pph21Deduction?: number;
  annualLeaveQuota?: number;
  branchName: string | null;
  isActive: boolean;
}

export interface RoleMasterRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  badgeClass: string;
  baseRole: "SUPER_ADMIN" | "HR_ADMIN" | "BRANCH_MANAGER" | "EMPLOYEE";
  permissions: string[];
  isSystem: boolean;
  isActive: boolean;
  userCount: number;
}

export interface LeaveRow {
  id: string;
  userId: string;
  userName: string;
  branchId: string;
  branchCode: string;
  type: "ANNUAL" | "SICK" | "PERMIT" | "UNPAID";
  startDate: string;
  endDate: string;
  reason: string;
  status: "PENDING" | "APPROVED_SPV" | "APPROVED" | "REJECTED";
}

export interface OvertimeRow {
  id: string;
  userId: string;
  userName: string;
  branchId: string;
  branchCode: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason: string;
  status: "PENDING" | "APPROVED_SPV" | "APPROVED" | "REJECTED";
}

export interface CorrectionRow {
  id: string;
  userId: string;
  userName: string;
  branchId: string;
  branchCode: string;
  date: string;
  requestedClockIn: string | null;
  requestedClockOut: string | null;
  reason: string;
  status: "PENDING" | "APPROVED_SPV" | "APPROVED" | "REJECTED";
}

export interface PayrollRow {
  id: string;
  userId: string;
  userName: string;
  employeeCode: string | null;
  position: string | null;
  branchCode: string;
  branchName: string;
  periodStart: string;
  periodEnd: string;
  payType: "MONTHLY" | "DAILY" | "HOURLY";
  baseSalary: number;
  presentDays: number;
  lateMinutesTotal: number;
  overtimeMinutesTotal: number;
  grossPay: number;
  allowances: number;
  overtimePay: number;
  deductions: number;
  bpjsDeduction: number;
  taxDeduction: number;
  loanDeduction: number;
  netPay: number;
  status: "DRAFT" | "FINALIZED" | "PAID";
}

export interface EmployeeLoanRow {
  id: string;
  userId: string;
  userName: string;
  title: string;
  totalAmount: number;
  monthlyInstallment: number;
  remainingAmount: number;
  isActive: boolean;
}

export interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string;
  ipAddress: string | null;
  createdAt: string;
}

export type ActiveTab =
  | "dashboard"
  | "attendance"
  | "employees"
  | "rbac"
  | "branches"
  | "shifts"
  | "requests"
  | "payroll"
  | "audit"
  | "settings";

export interface SystemSettingsState {
  systemName: string;
  appUrl: string;
  logoUrl: string | null;
}

export interface StorageStatus {
  configured: boolean;
  connected: boolean;
  bucket: string;
  endpoint: string;
  error?: string;
}

export interface CurrentAdminUser {
  id: string;
  name: string;
  role: "SUPER_ADMIN" | "HR_ADMIN" | "BRANCH_MANAGER" | "EMPLOYEE";
  twoFactorEnabled?: boolean;
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}
