import type { Role } from "@prisma/client";

export type Permission =
  | "branch:view_all"
  | "branch:manage"
  | "employee:view_all"
  | "employee:view_branch"
  | "employee:manage"
  | "employee:view_sensitive"
  | "shift:view"
  | "shift:manage"
  | "attendance:view_all"
  | "attendance:view_branch"
  | "attendance:view_own"
  | "attendance:scan"
  | "attendance:manual_override"
  | "attendance:import"
  | "leave:request"
  | "leave:approve_branch"
  | "leave:approve_final"
  | "overtime:request"
  | "overtime:approve_branch"
  | "overtime:approve_final"
  | "audit:view"
  | "kiosk:display";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  branchId: string | null;
}

export class AuthorizationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: [
    "branch:view_all",
    "branch:manage",
    "employee:view_all",
    "employee:view_branch",
    "employee:manage",
    "employee:view_sensitive",
    "shift:view",
    "shift:manage",
    "attendance:view_all",
    "attendance:view_branch",
    "attendance:view_own",
    "attendance:scan",
    "attendance:manual_override",
    "attendance:import",
    "leave:request",
    "leave:approve_branch",
    "leave:approve_final",
    "overtime:request",
    "overtime:approve_branch",
    "overtime:approve_final",
    "audit:view",
    "kiosk:display",
  ],
  HR_ADMIN: [
    "branch:view_all",
    "branch:manage",
    "employee:view_all",
    "employee:view_branch",
    "employee:manage",
    "employee:view_sensitive",
    "shift:view",
    "shift:manage",
    "attendance:view_all",
    "attendance:view_branch",
    "attendance:view_own",
    "attendance:scan",
    "attendance:manual_override",
    "attendance:import",
    "leave:request",
    "leave:approve_branch",
    "leave:approve_final",
    "overtime:request",
    "overtime:approve_branch",
    "overtime:approve_final",
    "kiosk:display",
  ],
  BRANCH_MANAGER: [
    "employee:view_branch",
    "shift:view",
    "shift:manage",
    "attendance:view_branch",
    "attendance:view_own",
    "attendance:scan",
    "leave:request",
    "leave:approve_branch",
    "overtime:request",
    "overtime:approve_branch",
    "kiosk:display",
  ],
  EMPLOYEE: [
    "shift:view",
    "attendance:view_own",
    "attendance:scan",
    "leave:request",
    "overtime:request",
  ],
};

export const ALL_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "HR_ADMIN",
  "BRANCH_MANAGER",
  "EMPLOYEE",
];

export const PERMISSION_CATALOG: ReadonlyArray<{
  key: Permission;
  label: string;
  group: string;
}> = [
  { key: "branch:view_all", label: "Lihat semua cabang", group: "Cabang" },
  { key: "branch:manage", label: "Kelola cabang & pengaturan sistem", group: "Cabang" },
  { key: "employee:view_all", label: "Lihat semua karyawan", group: "Karyawan & Akun" },
  { key: "employee:view_branch", label: "Lihat karyawan cabang sendiri", group: "Karyawan & Akun" },
  { key: "employee:manage", label: "CRUD akun, karyawan & gaji", group: "Karyawan & Akun" },
  { key: "employee:view_sensitive", label: "Lihat data sensitif & gaji", group: "Karyawan & Akun" },
  { key: "shift:view", label: "Lihat jadwal shift", group: "Shift" },
  { key: "shift:manage", label: "Kelola jadwal shift", group: "Shift" },
  { key: "attendance:view_all", label: "Lihat absensi semua cabang", group: "Absensi" },
  { key: "attendance:view_branch", label: "Lihat absensi cabang sendiri", group: "Absensi" },
  { key: "attendance:view_own", label: "Lihat absensi pribadi", group: "Absensi" },
  { key: "attendance:scan", label: "Scan QR absensi mobile", group: "Absensi" },
  { key: "attendance:manual_override", label: "Input & override absensi", group: "Absensi" },
  { key: "attendance:import", label: "Import absensi CSV", group: "Absensi" },
  { key: "leave:request", label: "Ajukan cuti/izin", group: "Cuti & Lembur" },
  { key: "leave:approve_branch", label: "Approval cuti tahap SPV", group: "Cuti & Lembur" },
  { key: "leave:approve_final", label: "Approval final cuti (HR)", group: "Cuti & Lembur" },
  { key: "overtime:request", label: "Ajukan lembur", group: "Cuti & Lembur" },
  { key: "overtime:approve_branch", label: "Approval lembur tahap SPV", group: "Cuti & Lembur" },
  { key: "overtime:approve_final", label: "Approval final lembur (HR)", group: "Cuti & Lembur" },
  { key: "audit:view", label: "Lihat Audit Log keamanan", group: "Keamanan" },
  { key: "kiosk:display", label: "Akses layar Kiosk QR", group: "Kiosk" },
];

let liveRolePermissions: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: [...DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN],
  HR_ADMIN: [...DEFAULT_ROLE_PERMISSIONS.HR_ADMIN],
  BRANCH_MANAGER: [...DEFAULT_ROLE_PERMISSIONS.BRANCH_MANAGER],
  EMPLOYEE: [...DEFAULT_ROLE_PERMISSIONS.EMPLOYEE],
};

export function setLiveRolePermissions(
  matrix: Partial<Record<Role, readonly Permission[]>>,
): void {
  liveRolePermissions = {
    SUPER_ADMIN: matrix.SUPER_ADMIN
      ? [...matrix.SUPER_ADMIN]
      : [...DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN],
    HR_ADMIN: matrix.HR_ADMIN
      ? [...matrix.HR_ADMIN]
      : [...DEFAULT_ROLE_PERMISSIONS.HR_ADMIN],
    BRANCH_MANAGER: matrix.BRANCH_MANAGER
      ? [...matrix.BRANCH_MANAGER]
      : [...DEFAULT_ROLE_PERMISSIONS.BRANCH_MANAGER],
    EMPLOYEE: matrix.EMPLOYEE
      ? [...matrix.EMPLOYEE]
      : [...DEFAULT_ROLE_PERMISSIONS.EMPLOYEE],
  };
}

export function getLiveRolePermissionsMap(): Record<Role, Permission[]> {
  return {
    SUPER_ADMIN: [...liveRolePermissions.SUPER_ADMIN],
    HR_ADMIN: [...liveRolePermissions.HR_ADMIN],
    BRANCH_MANAGER: [...liveRolePermissions.BRANCH_MANAGER],
    EMPLOYEE: [...liveRolePermissions.EMPLOYEE],
  };
}

export function getPermissionsForRole(role: Role): readonly Permission[] {
  return liveRolePermissions[role] ?? DEFAULT_ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return getPermissionsForRole(role).includes(permission);
}

export function hasAnyPermission(
  role: Role,
  permissions: readonly Permission[]
): boolean {
  const granted = getPermissionsForRole(role);
  return permissions.some((permission) => granted.includes(permission));
}

export function canAccessAllBranches(role: Role): boolean {
  return role === "SUPER_ADMIN" || role === "HR_ADMIN";
}

export function canAccessBranch(
  user: Pick<SessionUser, "role" | "branchId">,
  targetBranchId: string
): boolean {
  if (canAccessAllBranches(user.role)) {
    return true;
  }
  return Boolean(user.branchId && user.branchId === targetBranchId);
}

export function assertAuthenticated(
  user: SessionUser | null | undefined
): asserts user is SessionUser {
  if (!user) {
    throw new AuthorizationError(
      "Autentikasi diperlukan. Silakan login terlebih dahulu.",
      401
    );
  }
}

export function assertPermission(
  user: SessionUser | null | undefined,
  permission: Permission
): asserts user is SessionUser {
  assertAuthenticated(user);
  if (!hasPermission(user.role, permission)) {
    throw new AuthorizationError(
      `Akses ditolak: izin '${permission}' diperlukan.`,
      403
    );
  }
}

export function assertBranchAccess(
  user: SessionUser | null | undefined,
  targetBranchId: string
): asserts user is SessionUser {
  assertAuthenticated(user);
  if (!canAccessBranch(user, targetBranchId)) {
    throw new AuthorizationError(
      "Akses ditolak: Anda tidak memiliki izin untuk mengakses cabang ini.",
      403
    );
  }
}

export interface RoleMasterMeta {
  code: Role;
  label: string;
  description: string;
  badge: string;
}

export const ROLE_MASTER: Record<Role, RoleMasterMeta> = {
  SUPER_ADMIN: {
    code: "SUPER_ADMIN",
    label: "Pemilik",
    description:
      "Akses penuh ke semua cabang, pengaturan sistem, gaji, dan riwayat keamanan.",
    badge: "bg-slate-900 text-white",
  },
  HR_ADMIN: {
    code: "HR_ADMIN",
    label: "Admin HRD",
    description:
      "Mengelola data karyawan, absensi, cuti/lembur, dan perhitungan gaji semua cabang.",
    badge: "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20",
  },
  BRANCH_MANAGER: {
    code: "BRANCH_MANAGER",
    label: "Kepala Cabang",
    description:
      "Memantau absensi, mengatur shift, dan menyetujui pengajuan di cabangnya.",
    badge: "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20",
  },
  EMPLOYEE: {
    code: "EMPLOYEE",
    label: "Karyawan",
    description:
      "Absen lewat HP, mengajukan cuti/lembur/koreksi, dan melihat slip gaji pribadi.",
    badge: "bg-slate-100 text-slate-700",
  },
};

export function getRoleLabel(role: Role | string): string {
  return (ROLE_MASTER as Record<string, RoleMasterMeta>)[role]?.label ?? role;
}
