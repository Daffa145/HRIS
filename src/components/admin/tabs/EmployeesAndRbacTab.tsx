"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Lock, Plus, Search, ShieldCheck, Trash2, Users, X } from "lucide-react";
import {
  ALL_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  ROLE_MASTER,
} from "@/lib/rbac";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import { useAppDialog } from "@/components/AppDialogProvider";
import {
  getInitials,
  type BranchRow,
  type CurrentAdminUser,
  type EmployeeRow,
  type RoleMasterRow,
} from "../types";

const BADGE_PRESETS = [
  { label: "Abu-abu", cls: "bg-slate-100 text-slate-700" },
  { label: "Biru", cls: "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20" },
  { label: "Kuning", cls: "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20" },
  { label: "Hijau", cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20" },
  { label: "Hitam", cls: "bg-slate-900 text-white" },
];

const ROLE_LABELS: Record<EmployeeRow["role"], { title: string; short: string; desc: string; badge: string }> = {
  SUPER_ADMIN: {
    title: ROLE_MASTER.SUPER_ADMIN.label,
    short: ROLE_MASTER.SUPER_ADMIN.label,
    desc: ROLE_MASTER.SUPER_ADMIN.description,
    badge: ROLE_MASTER.SUPER_ADMIN.badge,
  },
  HR_ADMIN: {
    title: ROLE_MASTER.HR_ADMIN.label,
    short: ROLE_MASTER.HR_ADMIN.label,
    desc: ROLE_MASTER.HR_ADMIN.description,
    badge: ROLE_MASTER.HR_ADMIN.badge,
  },
  BRANCH_MANAGER: {
    title: ROLE_MASTER.BRANCH_MANAGER.label,
    short: ROLE_MASTER.BRANCH_MANAGER.label,
    desc: ROLE_MASTER.BRANCH_MANAGER.description,
    badge: ROLE_MASTER.BRANCH_MANAGER.badge,
  },
  EMPLOYEE: {
    title: ROLE_MASTER.EMPLOYEE.label,
    short: ROLE_MASTER.EMPLOYEE.label,
    desc: ROLE_MASTER.EMPLOYEE.description,
    badge: ROLE_MASTER.EMPLOYEE.badge,
  },
};

const PERMISSION_LABEL_MAP = new Map(
  PERMISSION_CATALOG.map((p) => [p.key, p.label])
);

function inferBaseRoleFromPermissions(perms: string[]): EmployeeRow["role"] {
  if (
    perms.includes("branch:manage") ||
    perms.includes("audit:view") ||
    perms.includes("employee:manage") ||
    perms.includes("branch:view_all")
  ) {
    return "HR_ADMIN";
  }
  if (
    perms.includes("attendance:view_branch") ||
    perms.includes("employee:view_branch") ||
    perms.includes("leave:approve_branch") ||
    perms.includes("overtime:approve_branch") ||
    perms.includes("shift:manage")
  ) {
    return "BRANCH_MANAGER";
  }
  return "EMPLOYEE";
}

interface EmployeesAndRbacTabProps {
  mode: "employees" | "rbac";
  employees: EmployeeRow[];
  setEmployees: React.Dispatch<React.SetStateAction<EmployeeRow[]>>;
  branches: BranchRow[];
  currentUser: CurrentAdminUser;
  canManageEmployees: boolean;
  showCreateModal: boolean;
  setShowCreateModal: (v: boolean) => void;
  initialRolePermissions?: unknown;
  initialRoleMasters?: RoleMasterRow[];
}

export function EmployeesAndRbacTab({
  mode,
  employees,
  setEmployees,
  branches,
  currentUser,
  canManageEmployees,
  showCreateModal,
  setShowCreateModal,
  initialRoleMasters = [],
}: EmployeesAndRbacTabProps) {
  const router = useRouter();
  const { confirm, alert } = useAppDialog();
  const [rbacSubTab, setRbacSubTab] = useState<"accounts" | "roles">(
    "accounts"
  );
  const [roleMasters, setRoleMasters] = useState<RoleMasterRow[]>(initialRoleMasters);
  const [roleSearch, setRoleSearch] = useState("");
  const [togglingRoleId, setTogglingRoleId] = useState<string | null>(null);
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editRoleTarget, setEditRoleTarget] = useState<RoleMasterRow | null>(null);
  const [roleModalError, setRoleModalError] = useState<string | null>(null);
  const [roleSaving, setRoleSaving] = useState(false);
  const [roleForm, setRoleForm] = useState({
    code: "",
    name: "",
    description: "",
    badgeClass: BADGE_PRESETS[0].cls,
    permissions: [...DEFAULT_ROLE_PERMISSIONS.EMPLOYEE] as string[],
    isActive: true,
  });
  const [rbacRoleFilter, setRbacRoleFilter] = useState<string>("ALL");
  const [rbacSearch, setRbacSearch] = useState<string>("");
  const [empSearch, setEmpSearch] = useState<string>("");
  const [empPage, setEmpPage] = useState(1);
  const [empPageSize, setEmpPageSize] = useState<PageSizeOption>(10);
  const [accPage, setAccPage] = useState(1);
  const [accPageSize, setAccPageSize] = useState<PageSizeOption>(10);

  const canEditRbac = currentUser.role === "SUPER_ADMIN";

  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [newEmpForm, setNewEmpForm] = useState({
    name: "",
    email: "",
    password: "",
    employeeCode: "",
    phone: "",
    bankName: "",
    bankAccountNumber: "",
    position: "",
    department: "",
    role: "EMPLOYEE" as EmployeeRow["role"],
    roleMasterId:
      initialRoleMasters.find((rm) => rm.code === "EMPLOYEE")?.id ??
      initialRoleMasters[0]?.id ??
      "",
    branchId: branches[0]?.id ?? "",
    payType: "MONTHLY" as EmployeeRow["payType"],
    baseSalary: 5000000,
  });

  const [editUserTarget, setEditUserTarget] = useState<EmployeeRow | null>(
    null
  );
  const [editUserForm, setEditUserForm] = useState({
    name: "",
    employeeCode: "",
    phone: "",
    bankName: "",
    bankAccountNumber: "",
    position: "",
    department: "",
    branchId: "",
    role: "EMPLOYEE" as EmployeeRow["role"],
    roleMasterId: "",
    payType: "MONTHLY" as EmployeeRow["payType"],
    baseSalary: 0,
    annualLeaveQuota: 12,
    isActive: true,
    newPassword: "",
  });

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (emp) =>
        emp.name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.employeeCode ?? "").toLowerCase().includes(q) ||
        (emp.position ?? "").toLowerCase().includes(q) ||
        (emp.branchName ?? "").toLowerCase().includes(q)
    );
  }, [employees, empSearch]);

  const filteredRbacAccounts = useMemo(() => {
    const q = rbacSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (rbacRoleFilter !== "ALL" && emp.role !== rbacRoleFilter) return false;
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        (emp.employeeCode ?? "").toLowerCase().includes(q) ||
        (emp.branchName ?? "").toLowerCase().includes(q) ||
        (emp.position ?? "").toLowerCase().includes(q)
      );
    });
  }, [employees, rbacRoleFilter, rbacSearch]);

  function openEditModal(emp: EmployeeRow) {
    const matchedRm =
      roleMasters.find((rm) => rm.id === emp.roleMasterId) ??
      roleMasters.find((rm) => rm.code === emp.role);
    setEditUserTarget(emp);
    setEditUserForm({
      name: emp.name,
      employeeCode: emp.employeeCode ?? "",
      phone: emp.phone ?? "",
      bankName: emp.bankName ?? "",
      bankAccountNumber: emp.bankAccountNumber ?? "",
      position: emp.position ?? "",
      department: emp.department ?? "",
      branchId: emp.branchId ?? "",
      role: emp.role,
      roleMasterId: matchedRm?.id ?? "",
      payType: emp.payType,
      baseSalary: emp.baseSalary,
      annualLeaveQuota: emp.annualLeaveQuota ?? 12,
      isActive: emp.isActive,
      newPassword: "",
    });
    setModalError(null);
  }

  function openCreateRoleModal() {
    setEditRoleTarget(null);
    setRoleForm({
      code: "",
      name: "",
      description: "",
      badgeClass: BADGE_PRESETS[0].cls,
      permissions: [...DEFAULT_ROLE_PERMISSIONS.EMPLOYEE],
      isActive: true,
    });
    setRoleModalError(null);
    setRoleModalOpen(true);
  }

  function openEditRoleModal(rm: RoleMasterRow) {
    setEditRoleTarget(rm);
    setRoleForm({
      code: rm.code,
      name: rm.name,
      description: rm.description ?? "",
      badgeClass: rm.badgeClass,
      permissions: [...rm.permissions],
      isActive: rm.isActive,
    });
    setRoleModalError(null);
    setRoleModalOpen(true);
  }

  async function handleSaveRoleMaster(e: React.FormEvent) {
    e.preventDefault();
    setRoleModalError(null);
    setRoleSaving(true);
    try {
      const url = editRoleTarget
        ? `/api/admin/roles/${editRoleTarget.id}`
        : "/api/admin/roles";
      const method = editRoleTarget ? "PATCH" : "POST";
      const baseRole = editRoleTarget?.isSystem
        ? editRoleTarget.baseRole
        : inferBaseRoleFromPermissions(roleForm.permissions);

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...roleForm,
          baseRole,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setRoleModalError(json.error ?? "Gagal menyimpan Master Role.");
        return;
      }
      const saved: RoleMasterRow = json.role;
      setRoleMasters((prev) =>
        editRoleTarget
          ? prev.map((r) => (r.id === saved.id ? saved : r))
          : [...prev, saved]
      );
      setRoleModalOpen(false);
      router.refresh();
    } catch {
      setRoleModalError("Koneksi gagal.");
    } finally {
      setRoleSaving(false);
    }
  }

  async function handleToggleRoleActive(rm: RoleMasterRow) {
    if (!canEditRbac || (rm.isSystem && rm.baseRole === "SUPER_ADMIN")) return;
    setTogglingRoleId(rm.id);
    try {
      const res = await fetch(`/api/admin/roles/${rm.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rm.isActive }),
      });
      const json = await res.json();
      if (!res.ok) {
        await alert({
          title: "Gagal Mengubah Status Role",
          message: json.error ?? "Gagal mengubah status role.",
          tone: "error",
        });
        return;
      }
      const saved: RoleMasterRow = json.role;
      setRoleMasters((prev) => prev.map((r) => (r.id === saved.id ? saved : r)));
      router.refresh();
    } finally {
      setTogglingRoleId(null);
    }
  }

  async function handleDeleteRoleMaster(rm: RoleMasterRow) {
    const ok = await confirm({
      title: "Hapus Master Role",
      message: `Yakin ingin menghapus Master Role "${rm.name}" (${rm.code})?`,
      confirmLabel: "Ya, Hapus Role",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/roles/${rm.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      await alert({
        title: "Gagal Menghapus Role",
        message: json.error ?? "Gagal menghapus Master Role.",
        tone: "error",
      });
      return;
    }
    setRoleMasters((prev) => prev.filter((r) => r.id !== rm.id));
    router.refresh();
  }

  async function handleCreateEmployee(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newEmpForm,
          roleMasterId: newEmpForm.roleMasterId || null,
          branchId: newEmpForm.branchId || null,
          baseSalary: Number(newEmpForm.baseSalary),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menambah karyawan.");
        return;
      }
      const u = data.user;
      setEmployees((prev) => [
        ...prev,
        {
          id: u.id,
          name: u.name,
          email: u.email,
          employeeCode: u.employeeCode,
          phone: u.phone ?? (newEmpForm.phone || null),
          bankName: u.bankName ?? (newEmpForm.bankName || null),
          bankAccountNumber:
            u.bankAccountNumber ?? (newEmpForm.bankAccountNumber || null),
          position: newEmpForm.position || null,
          department: newEmpForm.department || null,
          role: u.role,
          roleMasterId: u.roleMasterId ?? null,
          roleMasterName: u.roleMaster?.name ?? null,
          roleMasterBadge: u.roleMaster?.badgeClass ?? null,
          branchId: u.branchId,
          payType: u.payType,
          baseSalary: u.baseSalary,
          branchName: u.branch?.name ?? null,
          isActive: u.isActive,
        },
      ]);
      setShowCreateModal(false);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!editUserTarget) return;
    setModalError(null);
    setIsSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: editUserForm.name,
        employeeCode: editUserForm.employeeCode || null,
        phone: editUserForm.phone || null,
        bankName: editUserForm.bankName || null,
        bankAccountNumber: editUserForm.bankAccountNumber || null,
        position: editUserForm.position || null,
        department: editUserForm.department || null,
        branchId: editUserForm.branchId || null,
        payType: editUserForm.payType,
        baseSalary: Number(editUserForm.baseSalary),
        annualLeaveQuota: Number(editUserForm.annualLeaveQuota),
        isActive: editUserForm.isActive,
      };
      if (currentUser.role === "SUPER_ADMIN") {
        payload.role = editUserForm.role;
        payload.roleMasterId = editUserForm.roleMasterId || null;
      }
      if (editUserForm.newPassword.trim().length > 0) {
        payload.password = editUserForm.newPassword.trim();
      }

      const res = await fetch(`/api/admin/users/${editUserTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal memperbarui karyawan.");
        return;
      }

      setEmployees((prev) =>
        prev.map((emp) =>
          emp.id === editUserTarget.id
            ? {
                ...emp,
                name: data.user.name,
                employeeCode: data.user.employeeCode,
                phone: data.user.phone ?? null,
                bankName: data.user.bankName ?? null,
                bankAccountNumber: data.user.bankAccountNumber ?? null,
                position: data.user.position ?? null,
                branchId: data.user.branchId,
                branchName: data.user.branch?.name ?? null,
                role: data.user.role,
                roleMasterId: data.user.roleMasterId ?? null,
                roleMasterName: data.user.roleMaster?.name ?? null,
                roleMasterBadge: data.user.roleMaster?.badgeClass ?? null,
                payType: data.user.payType,
                baseSalary: data.user.baseSalary,
                annualLeaveQuota: data.user.annualLeaveQuota,
                isActive: data.user.isActive,
              }
            : emp
        )
      );
      setEditUserTarget(null);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteEmployee(emp: EmployeeRow) {
    const ok = await confirm({
      title: "Hapus Akun Karyawan",
      message: `Yakin ingin menghapus akun "${emp.name}"? Data terkait tidak dapat dipulihkan.`,
      confirmLabel: "Ya, Hapus Akun",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/users/${emp.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      await alert({
        title: "Gagal Menghapus Akun",
        message: data.error ?? "Gagal menghapus karyawan.",
        tone: "error",
      });
      return;
    }
    setEmployees((prev) => prev.filter((e) => e.id !== emp.id));
    router.refresh();
  }

  const { pageItems: paginatedEmployees, safePage: safeEmpPage } = useMemo(
    () => paginateItems(filteredEmployees, empPage, empPageSize),
    [filteredEmployees, empPage, empPageSize],
  );

  const { pageItems: paginatedAccounts, safePage: safeAccPage } = useMemo(
    () => paginateItems(filteredRbacAccounts, accPage, accPageSize),
    [filteredRbacAccounts, accPage, accPageSize],
  );

  return (
    <>
      {mode === "employees" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
            <div className="inline-flex h-9 items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 text-xs text-slate-600 shadow-2xs">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              <span>
                Menampilkan{" "}
                <strong className="font-semibold text-slate-900">
                  {filteredEmployees.length}
                </strong>{" "}
                karyawan
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => {
                    setEmpSearch(e.target.value);
                    setEmpPage(1);
                  }}
                  placeholder="Cari nama, email, NIK, cabang..."
                  className="h-9 w-56 sm:w-64 rounded-xl border border-slate-200/90 bg-white pr-8 pl-8 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                />
                {empSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmpSearch("");
                      setEmpPage(1);
                    }}
                    aria-label="Hapus pencarian karyawan"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {canManageEmployees && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Karyawan
                </button>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-center text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-2.5">Karyawan</th>
                    <th className="px-5 py-2.5">Peran</th>
                    <th className="px-5 py-2.5">Cabang</th>
                    <th className="px-5 py-2.5">Skema &amp; Gaji Pokok</th>
                    {canManageEmployees && (
                      <th className="px-5 py-2.5">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEmployees.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageEmployees ? 5 : 4}
                        className="px-5 py-10 text-center text-slate-500"
                      >
                        Tidak ada karyawan yang cocok dengan pencarian.
                      </td>
                    </tr>
                  ) : (
                    paginatedEmployees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td className="px-5 py-2.5">
                      <div className="flex items-center gap-3 text-left">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-700">
                          {getInitials(emp.name)}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {emp.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-2.5">
                      <span
                        className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                          emp.roleMasterBadge ?? ROLE_LABELS[emp.role].badge
                        }`}
                      >
                        {emp.roleMasterName ?? ROLE_LABELS[emp.role].short}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-slate-700">
                      {emp.branchName ?? "Semua Cabang"}
                    </td>
                    <td className="px-5 py-2.5 font-mono tabular-nums text-slate-800">
                      {emp.payType} • Rp {emp.baseSalary.toLocaleString("id-ID")}
                    </td>
                    {canManageEmployees && (
                      <td className="px-5 py-2.5 space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteEmployee(emp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </td>
                    )}
                  </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={filteredEmployees.length}
              pageSize={empPageSize}
              currentPage={safeEmpPage}
              onPageChange={setEmpPage}
              onPageSizeChange={setEmpPageSize}
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Bar tunggal terpadu tanpa ruang kosong */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
              <button
                type="button"
                onClick={() => setRbacSubTab("accounts")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  rbacSubTab === "accounts"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Daftar Akun ({filteredRbacAccounts.length})
              </button>
              <button
                type="button"
                onClick={() => setRbacSubTab("roles")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  rbacSubTab === "roles"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Master Role ({roleMasters.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {rbacSubTab === "accounts" ? (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={rbacSearch}
                      onChange={(e) => {
                        setRbacSearch(e.target.value);
                        setAccPage(1);
                      }}
                      placeholder="Cari nama, email, cabang..."
                      className="h-9 w-52 sm:w-60 rounded-xl border border-slate-200/90 bg-white pr-8 pl-8 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                    />
                    {rbacSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setRbacSearch("");
                          setAccPage(1);
                        }}
                        aria-label="Hapus pencarian akun"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={rbacRoleFilter}
                    onChange={(e) => {
                      setRbacRoleFilter(e.target.value);
                      setAccPage(1);
                    }}
                    className="h-9 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-none"
                  >
                    <option value="ALL">Semua Jenis Akun</option>
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r].title}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={roleSearch}
                      onChange={(e) => setRoleSearch(e.target.value)}
                      placeholder="Cari nama atau kode role..."
                      className="h-9 w-52 sm:w-60 rounded-xl border border-slate-200/90 bg-white pr-8 pl-8 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                    />
                    {roleSearch && (
                      <button
                        type="button"
                        onClick={() => setRoleSearch("")}
                        aria-label="Hapus pencarian role"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {canEditRbac && (
                    <button
                      type="button"
                      onClick={openCreateRoleModal}
                      className="inline-flex h-9 items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Role
                    </button>
                  )}
                </>
              )}

              {canManageEmployees && rbacSubTab !== "roles" && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Akun
                </button>
              )}
            </div>
          </div>

          {rbacSubTab === "accounts" ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
              <div className="overflow-x-auto">
                <table className="w-full text-center text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50/90 text-center text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-2.5">Pengguna</th>
                      <th className="px-5 py-2.5">Peran Akun</th>
                      <th className="px-5 py-2.5">Cabang</th>
                      <th className="px-5 py-2.5">Status</th>
                      <th className="px-5 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedAccounts.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-5 py-8 text-center text-slate-500"
                        >
                          Tidak ada akun yang cocok dengan pencarian.
                        </td>
                      </tr>
                    ) : (
                      paginatedAccounts.map((emp) => (
                        <tr key={emp.id} className="hover:bg-slate-50/80">
                          <td className="px-5 py-2.5 text-left">
                            <div className="font-semibold text-slate-900">
                              {emp.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {emp.email}
                            </div>
                          </td>
                          <td className="px-5 py-2.5">
                            <span
                              className={`inline-flex rounded-lg px-2.5 py-0.5 text-[11px] font-semibold ${
                                emp.roleMasterBadge ?? ROLE_LABELS[emp.role].badge
                              }`}
                            >
                              {emp.roleMasterName ?? ROLE_LABELS[emp.role].title}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 text-slate-700">
                            {emp.branchName ?? "Semua Cabang"}
                          </td>
                          <td className="px-5 py-2.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                emp.isActive
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-rose-50 text-rose-700"
                              }`}
                            >
                              {emp.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                          </td>
                          <td className="px-5 py-2.5 space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Ubah / Reset Sandi
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteEmployee(emp)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={filteredRbacAccounts.length}
                pageSize={accPageSize}
                currentPage={safeAccPage}
                onPageChange={setAccPage}
                onPageSizeChange={setAccPageSize}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {roleMasters
                .filter((rm) => {
                  const q = roleSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    rm.name.toLowerCase().includes(q) ||
                    rm.code.toLowerCase().includes(q) ||
                    (rm.description ?? "").toLowerCase().includes(q)
                  );
                })
                .map((rm) => {
                  const isLockedOwner = rm.isSystem && rm.baseRole === "SUPER_ADMIN";
                  const isToggling = togglingRoleId === rm.id;
                  const previewPerms = rm.permissions.slice(0, 3);
                  const extraCount = Math.max(0, rm.permissions.length - 3);
                  return (
                    <div
                      key={rm.id}
                      className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)] transition ${
                        rm.isActive
                          ? "border-slate-200/80"
                          : "border-slate-200/60 bg-slate-50/70 opacity-80"
                      }`}
                    >
                      <div className="space-y-3.5">
                        {/* Header: Badge + On/Off Toggle */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-semibold ${rm.badgeClass}`}
                              >
                                {rm.name}
                              </span>
                              {rm.isSystem && (
                                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                  Standar
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[11px] font-medium text-slate-400">
                              {rm.code}
                            </div>
                          </div>

                          {/* On/Off Toggle Switch */}
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[11px] font-semibold ${
                                rm.isActive ? "text-emerald-700" : "text-slate-400"
                              }`}
                            >
                              {rm.isActive ? "Aktif" : "Nonaktif"}
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={rm.isActive}
                              aria-label={`Toggle status role ${rm.name}`}
                              disabled={!canEditRbac || isLockedOwner || isToggling}
                              title={
                                isLockedOwner
                                  ? "Role Pemilik selalu aktif"
                                  : rm.isActive
                                    ? "Klik untuk menonaktifkan role"
                                    : "Klik untuk mengaktifkan role"
                              }
                              onClick={() => void handleToggleRoleActive(rm)}
                              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                                rm.isActive ? "bg-emerald-500" : "bg-slate-300"
                              } ${
                                !canEditRbac || isLockedOwner
                                  ? "opacity-60 cursor-not-allowed"
                                  : "cursor-pointer"
                              }`}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                  rm.isActive ? "translate-x-4.5" : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        </div>

                        {/* Deskripsi */}
                        <p className="text-xs leading-relaxed text-slate-600 line-clamp-2 min-h-[2.25rem]">
                          {rm.description || "Role khusus dengan konfigurasi hak akses tersuai."}
                        </p>

                        {/* Ringkasan Statistik */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              Pengguna
                            </div>
                            <div className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                              {rm.userCount} akun
                            </div>
                          </div>
                          <div className="rounded-xl border border-slate-200/70 bg-slate-50/80 px-3 py-2">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                              Hak Akses
                            </div>
                            <div className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                              {rm.permissions.length} izin
                            </div>
                          </div>
                        </div>

                        {/* Preview Izin */}
                        {rm.permissions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {previewPerms.map((permKey) => (
                              <span
                                key={permKey}
                                className="inline-flex items-center rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                              >
                                {PERMISSION_LABEL_MAP.get(permKey as never) ?? permKey}
                              </span>
                            ))}
                            {extraCount > 0 && (
                              <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                +{extraCount} lainnya
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Footer Actions */}
                      {canEditRbac && (
                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                          <button
                            type="button"
                            onClick={() => openEditRoleModal(rm)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Edit Role
                          </button>
                          {rm.isSystem ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-200/70 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-400"
                              title="Role standar tidak dapat dihapus"
                            >
                              <Lock className="h-3 w-3" />
                              Sistem
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleDeleteRoleMaster(rm)}
                              title="Hapus role"
                              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: TAMBAH KARYAWAN / AKUN */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Tambah Akun / Karyawan Baru
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            <form onSubmit={handleCreateEmployee} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={newEmpForm.name}
                  onChange={(e) =>
                    setNewEmpForm({ ...newEmpForm, name: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newEmpForm.email}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, email: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password Awal
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newEmpForm.password}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, password: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Karyawan / NIK
                  </label>
                  <input
                    type="text"
                    value={newEmpForm.employeeCode}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        employeeCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="Contoh: EMP-0005"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jabatan
                  </label>
                  <input
                    type="text"
                    value={newEmpForm.position}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        position: e.target.value,
                      })
                    }
                    placeholder="Contoh: Staff Admin"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cabang
                  </label>
                  <select
                    value={newEmpForm.branchId}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, branchId: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Peran Akun
                  </label>
                  <select
                    value={newEmpForm.roleMasterId || newEmpForm.role}
                    onChange={(e) => {
                      const val = e.target.value;
                      const picked = roleMasters.find((rm) => rm.id === val);
                      if (picked) {
                        setNewEmpForm({
                          ...newEmpForm,
                          roleMasterId: picked.id,
                          role: picked.baseRole,
                        });
                      } else {
                        setNewEmpForm({
                          ...newEmpForm,
                          roleMasterId: "",
                          role: val as EmployeeRow["role"],
                        });
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {roleMasters.length > 0 ? (
                      roleMasters
                        .filter(
                          (rm) =>
                            rm.isActive &&
                            (currentUser.role === "SUPER_ADMIN" ||
                              (rm.baseRole !== "SUPER_ADMIN" &&
                                rm.baseRole !== "HR_ADMIN"))
                        )
                        .map((rm) => (
                          <option key={rm.id} value={rm.id}>
                            {rm.name}
                          </option>
                        ))
                    ) : (
                      <>
                        <option value="EMPLOYEE">{ROLE_MASTER.EMPLOYEE.label}</option>
                        <option value="BRANCH_MANAGER">{ROLE_MASTER.BRANCH_MANAGER.label}</option>
                        {currentUser.role === "SUPER_ADMIN" && (
                          <>
                            <option value="HR_ADMIN">{ROLE_MASTER.HR_ADMIN.label}</option>
                            <option value="SUPER_ADMIN">{ROLE_MASTER.SUPER_ADMIN.label}</option>
                          </>
                        )}
                      </>
                    )}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Skema Gaji
                  </label>
                  <select
                    value={newEmpForm.payType}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        payType: e.target.value as EmployeeRow["payType"],
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="DAILY">DAILY</option>
                    <option value="HOURLY">HOURLY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newEmpForm.baseSalary}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        baseSalary: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. WhatsApp
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={newEmpForm.phone}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        phone: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="0812..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Bank
                  </label>
                  <input
                    type="text"
                    value={newEmpForm.bankName}
                    onChange={(e) =>
                      setNewEmpForm({ ...newEmpForm, bankName: e.target.value })
                    }
                    placeholder="BCA / BRI"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Rekening
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={newEmpForm.bankAccountNumber}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        bankAccountNumber: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="1234567890"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Buat Akun"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT KARYAWAN / AKUN */}
      {editUserTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Edit Akun — {editUserTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditUserTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            <form onSubmit={handleSaveEmployee} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={editUserForm.name}
                    onChange={(e) =>
                      setEditUserForm({ ...editUserForm, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kode Karyawan / NIK
                  </label>
                  <input
                    type="text"
                    value={editUserForm.employeeCode}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        employeeCode: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="Contoh: EMP-0005"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cabang
                  </label>
                  <select
                    value={editUserForm.branchId}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        branchId: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Lintas Cabang</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                {currentUser.role === "SUPER_ADMIN" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Peran Akun
                    </label>
                    <select
                      value={editUserForm.roleMasterId || editUserForm.role}
                      onChange={(e) => {
                        const val = e.target.value;
                        const picked = roleMasters.find((rm) => rm.id === val);
                        if (picked) {
                          setEditUserForm({
                            ...editUserForm,
                            roleMasterId: picked.id,
                            role: picked.baseRole,
                          });
                        } else {
                          setEditUserForm({
                            ...editUserForm,
                            roleMasterId: "",
                            role: val as EmployeeRow["role"],
                          });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      {roleMasters.length > 0 ? (
                        roleMasters
                          .filter((rm) => rm.isActive || rm.id === editUserForm.roleMasterId)
                          .map((rm) => (
                            <option key={rm.id} value={rm.id}>
                              {rm.name}
                            </option>
                          ))
                      ) : (
                        <>
                          <option value="EMPLOYEE">{ROLE_MASTER.EMPLOYEE.label}</option>
                          <option value="BRANCH_MANAGER">{ROLE_MASTER.BRANCH_MANAGER.label}</option>
                          <option value="HR_ADMIN">{ROLE_MASTER.HR_ADMIN.label}</option>
                          <option value="SUPER_ADMIN">{ROLE_MASTER.SUPER_ADMIN.label}</option>
                        </>
                      )}
                    </select>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Skema Gaji
                  </label>
                  <select
                    value={editUserForm.payType}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        payType: e.target.value as EmployeeRow["payType"],
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="DAILY">DAILY</option>
                    <option value="HOURLY">HOURLY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gaji Pokok (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editUserForm.baseSalary}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        baseSalary: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kuota Cuti Tahunan (Hari / Tahun)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={editUserForm.annualLeaveQuota}
                  onChange={(e) =>
                    setEditUserForm({
                      ...editUserForm,
                      annualLeaveQuota: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. WhatsApp
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={editUserForm.phone}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        phone: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="0812..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Bank
                  </label>
                  <input
                    type="text"
                    value={editUserForm.bankName}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        bankName: e.target.value,
                      })
                    }
                    placeholder="BCA / BRI"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    No. Rekening
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={editUserForm.bankAccountNumber}
                    onChange={(e) =>
                      setEditUserForm({
                        ...editUserForm,
                        bankAccountNumber: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    placeholder="1234567890"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reset Password Baru (opsional)
                </label>
                <input
                  type="password"
                  minLength={6}
                  value={editUserForm.newPassword}
                  onChange={(e) =>
                    setEditUserForm({
                      ...editUserForm,
                      newPassword: e.target.value,
                    })
                  }
                  placeholder="Kosongkan jika tidak diubah"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={editUserForm.isActive}
                  onChange={(e) =>
                    setEditUserForm({
                      ...editUserForm,
                      isActive: e.target.checked,
                    })
                  }
                />
                Akun Aktif (diizinkan login)
              </label>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: TAMBAH / EDIT MASTER ROLE */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 bg-slate-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B1120] text-white shadow-xs">
                  <ShieldCheck className="h-4 w-4 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {editRoleTarget
                      ? `Edit Master Role — ${editRoleTarget.name}`
                      : "Tambah Master Role Baru"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Atur kode, nama tampilan, warna badge, dan daftar hak akses peran.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveRoleMaster}>
              <div className="max-h-[70vh] overflow-y-auto px-6 py-5 space-y-5">
                {roleModalError && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {roleModalError}
                  </p>
                )}

                {/* Identitas Role */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kode Role
                    </label>
                    <input
                      type="text"
                      required
                      value={roleForm.code}
                      onChange={(e) =>
                        setRoleForm({
                          ...roleForm,
                          code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""),
                        })
                      }
                      placeholder="Contoh: FINANCE"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs font-mono font-semibold text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nama Role
                    </label>
                    <input
                      type="text"
                      required
                      value={roleForm.name}
                      onChange={(e) =>
                        setRoleForm({ ...roleForm, name: e.target.value })
                      }
                      placeholder="Contoh: Staf Keuangan"
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Deskripsi
                  </label>
                  <input
                    type="text"
                    value={roleForm.description}
                    onChange={(e) =>
                      setRoleForm({ ...roleForm, description: e.target.value })
                    }
                    placeholder="Ringkasan tugas atau cakupan role"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-slate-400 focus:outline-none transition"
                  />
                </div>

                {/* Warna Badge Selector + Live Preview */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700">
                      Warna Badge
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BADGE_PRESETS.map((b) => {
                        const active = roleForm.badgeClass === b.cls;
                        return (
                          <button
                            key={b.label}
                            type="button"
                            onClick={() =>
                              setRoleForm({ ...roleForm, badgeClass: b.cls })
                            }
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${b.cls} ${
                              active
                                ? "ring-2 ring-slate-900 ring-offset-1"
                                : "opacity-75 hover:opacity-100"
                            }`}
                          >
                            {b.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2">
                    <span className="text-[11px] text-slate-400">Pratinjau</span>
                    <span
                      className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${roleForm.badgeClass}`}
                    >
                      {roleForm.name || "Nama Role"}
                    </span>
                  </div>
                </div>

                {/* Hak Akses Dikelompokkan */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700">
                      Hak Akses ({roleForm.permissions.length} dari {PERMISSION_CATALOG.length} dipilih)
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setRoleForm((prev) => ({
                            ...prev,
                            permissions: PERMISSION_CATALOG.map((p) => p.key),
                          }))
                        }
                        className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() =>
                          setRoleForm((prev) => ({ ...prev, permissions: [] }))
                        }
                        className="font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/40 p-3 space-y-3">
                    {Array.from(new Set(PERMISSION_CATALOG.map((p) => p.group))).map(
                      (groupName) => {
                        const groupPerms = PERMISSION_CATALOG.filter(
                          (p) => p.group === groupName
                        );
                        return (
                          <div key={groupName} className="space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                              {groupName}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {groupPerms.map((perm) => {
                                const checked = roleForm.permissions.includes(perm.key);
                                return (
                                  <label
                                    key={perm.key}
                                    className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition cursor-pointer ${
                                      checked
                                        ? "border-slate-300 bg-white text-slate-900 font-medium shadow-2xs"
                                        : "border-transparent bg-white/60 text-slate-600 hover:bg-white"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900 focus:ring-slate-500 cursor-pointer"
                                      onChange={() => {
                                        setRoleForm((prev) => ({
                                          ...prev,
                                          permissions: checked
                                            ? prev.permissions.filter((p) => p !== perm.key)
                                            : [...prev.permissions, perm.key],
                                        }));
                                      }}
                                    />
                                    <span className="leading-snug">{perm.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
                {!(editRoleTarget?.isSystem && editRoleTarget.baseRole === "SUPER_ADMIN") ? (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={roleForm.isActive}
                    onClick={() =>
                      setRoleForm((prev) => ({ ...prev, isActive: !prev.isActive }))
                    }
                    className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <span
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        roleForm.isActive ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          roleForm.isActive ? "translate-x-4.5" : "translate-x-1"
                        }`}
                      />
                    </span>
                    <span>
                      {roleForm.isActive ? "Role Aktif" : "Role Nonaktif"}
                    </span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Role Pemilik selalu aktif
                  </span>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setRoleModalOpen(false)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={roleSaving}
                    className="h-9 rounded-lg bg-[#0B1120] px-5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
                  >
                    {roleSaving
                      ? "Menyimpan..."
                      : editRoleTarget
                      ? "Simpan Perubahan"
                      : "Buat Master Role"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
