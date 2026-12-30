"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Edit3, Lock, Plus, RotateCcw, Save, Search, ShieldCheck, Trash2, Users, X } from "lucide-react";
import {
  ALL_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  PERMISSION_CATALOG,
  type Permission,
} from "@/lib/rbac";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import {
  getInitials,
  type BranchRow,
  type CurrentAdminUser,
  type EmployeeRow,
} from "../types";

const ROLE_LABELS: Record<EmployeeRow["role"], { title: string; short: string; desc: string; badge: string }> = {
  SUPER_ADMIN: {
    title: "Pemilik / Admin Utama",
    short: "Pemilik",
    desc: "Akses penuh ke semua cabang, pengaturan sistem, gaji, dan riwayat keamanan.",
    badge: "bg-slate-900 text-white",
  },
  HR_ADMIN: {
    title: "Admin HRD",
    short: "Admin HRD",
    desc: "Mengelola data karyawan, absensi, cuti/lembur, dan perhitungan gaji semua cabang.",
    badge: "bg-blue-50 text-blue-700 ring-1 ring-blue-600/20",
  },
  BRANCH_MANAGER: {
    title: "Kepala Cabang",
    short: "Kepala Cabang",
    desc: "Memantau absensi, mengatur shift, dan menyetujui pengajuan di cabangnya.",
    badge: "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20",
  },
  EMPLOYEE: {
    title: "Karyawan",
    short: "Karyawan",
    desc: "Absen lewat HP, mengajukan cuti/lembur/koreksi, dan melihat slip gaji pribadi.",
    badge: "bg-slate-100 text-slate-700",
  },
};

const SUPER_ADMIN_LOCKED = new Set<Permission>([
  "branch:view_all",
  "branch:manage",
  "employee:view_all",
  "employee:manage",
  "audit:view",
]);

function buildInitialMatrix(
  initial?: Record<EmployeeRow["role"], Permission[]>,
): Record<EmployeeRow["role"], Permission[]> {
  if (initial) {
    return {
      SUPER_ADMIN: [...initial.SUPER_ADMIN],
      HR_ADMIN: [...initial.HR_ADMIN],
      BRANCH_MANAGER: [...initial.BRANCH_MANAGER],
      EMPLOYEE: [...initial.EMPLOYEE],
    };
  }
  return {
    SUPER_ADMIN: [...DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN],
    HR_ADMIN: [...DEFAULT_ROLE_PERMISSIONS.HR_ADMIN],
    BRANCH_MANAGER: [...DEFAULT_ROLE_PERMISSIONS.BRANCH_MANAGER],
    EMPLOYEE: [...DEFAULT_ROLE_PERMISSIONS.EMPLOYEE],
  };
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
  initialRolePermissions?: Record<EmployeeRow["role"], Permission[]>;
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
  initialRolePermissions,
}: EmployeesAndRbacTabProps) {
  const router = useRouter();
  const [rbacSubTab, setRbacSubTab] = useState<"accounts" | "matrix">(
    "accounts"
  );
  const [rbacRoleFilter, setRbacRoleFilter] = useState<string>("ALL");
  const [rbacSearch, setRbacSearch] = useState<string>("");
  const [empSearch, setEmpSearch] = useState<string>("");
  const [matrixSearch, setMatrixSearch] = useState<string>("");
  const [matrixGroupFilter, setMatrixGroupFilter] = useState<string>("ALL");
  const [empPage, setEmpPage] = useState(1);
  const [empPageSize, setEmpPageSize] = useState<PageSizeOption>(10);
  const [accPage, setAccPage] = useState(1);
  const [accPageSize, setAccPageSize] = useState<PageSizeOption>(10);

  const [savedMatrix, setSavedMatrix] = useState<Record<EmployeeRow["role"], Permission[]>>(() =>
    buildInitialMatrix(initialRolePermissions),
  );
  const [draftMatrix, setDraftMatrix] = useState<Record<EmployeeRow["role"], Permission[]>>(() =>
    buildInitialMatrix(initialRolePermissions),
  );
  const [rbacSaving, setRbacSaving] = useState(false);
  const [rbacFeedback, setRbacFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  const canEditRbac = currentUser.role === "SUPER_ADMIN";
  const hasUnsavedRbac = useMemo(() => {
    return ALL_ROLES.some((role) => {
      const a = [...savedMatrix[role]].sort().join(",");
      const b = [...draftMatrix[role]].sort().join(",");
      return a !== b;
    });
  }, [savedMatrix, draftMatrix]);

  function toggleRolePermission(role: EmployeeRow["role"], perm: Permission) {
    if (!canEditRbac) return;
    if (role === "SUPER_ADMIN" && SUPER_ADMIN_LOCKED.has(perm)) return;

    setDraftMatrix((prev) => {
      const current = prev[role] ?? [];
      const exists = current.includes(perm);
      const next = exists ? current.filter((p) => p !== perm) : [...current, perm];
      return { ...prev, [role]: next };
    });
  }

  async function handleSaveRbac() {
    setRbacSaving(true);
    setRbacFeedback(null);
    try {
      const res = await fetch("/api/admin/rbac", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matrix: draftMatrix }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan hak akses.");
      const next = buildInitialMatrix(json.matrix);
      setSavedMatrix(next);
      setDraftMatrix(next);
      setRbacFeedback({ type: "success", text: "Perubahan hak akses berhasil disimpan & diterapkan." });
      router.refresh();
    } catch (err) {
      setRbacFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan hak akses.",
      });
    } finally {
      setRbacSaving(false);
    }
  }

  async function handleResetRbac() {
    if (!window.confirm("Kembalikan semua hak akses ke pengaturan awal sistem?")) return;
    setRbacSaving(true);
    setRbacFeedback(null);
    try {
      const res = await fetch("/api/admin/rbac", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESET" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal mereset hak akses.");
      const next = buildInitialMatrix(json.matrix);
      setSavedMatrix(next);
      setDraftMatrix(next);
      setRbacFeedback({ type: "success", text: "Hak akses dikembalikan ke standar awal." });
      router.refresh();
    } catch (err) {
      setRbacFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mereset hak akses.",
      });
    } finally {
      setRbacSaving(false);
    }
  }

  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [newEmpForm, setNewEmpForm] = useState({
    name: "",
    email: "",
    password: "",
    employeeCode: "",
    position: "",
    department: "",
    role: "EMPLOYEE" as EmployeeRow["role"],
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
    position: "",
    department: "",
    branchId: "",
    role: "EMPLOYEE" as EmployeeRow["role"],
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
    setEditUserTarget(emp);
    setEditUserForm({
      name: emp.name,
      employeeCode: emp.employeeCode ?? "",
      position: emp.position ?? "",
      department: emp.department ?? "",
      branchId: emp.branchId ?? "",
      role: emp.role,
      payType: emp.payType,
      baseSalary: emp.baseSalary,
      annualLeaveQuota: emp.annualLeaveQuota ?? 12,
      isActive: emp.isActive,
      newPassword: "",
    });
    setModalError(null);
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
          phone: null,
          position: newEmpForm.position || null,
          department: newEmpForm.department || null,
          role: u.role,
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
                branchId: data.user.branchId,
                branchName: data.user.branch?.name ?? null,
                role: data.user.role,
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
    if (!window.confirm(`Hapus akun karyawan "${emp.name}"?`)) return;
    const res = await fetch(`/api/admin/users/${emp.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error ?? "Gagal menghapus karyawan.");
      return;
    }
    setEmployees((prev) => prev.filter((e) => e.id !== emp.id));
    router.refresh();
  }

  const matrixGroups = useMemo(
    () => Array.from(new Set(PERMISSION_CATALOG.map((p) => p.group))),
    [],
  );

  const filteredPermissions = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    return PERMISSION_CATALOG.filter((p) => {
      if (matrixGroupFilter !== "ALL" && p.group !== matrixGroupFilter) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q)
      );
    });
  }, [matrixSearch, matrixGroupFilter]);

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
                        className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${ROLE_LABELS[emp.role].badge}`}
                      >
                        {ROLE_LABELS[emp.role].short}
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
                onClick={() => setRbacSubTab("matrix")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  rbacSubTab === "matrix"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Panduan Hak Akses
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
                      value={matrixSearch}
                      onChange={(e) => setMatrixSearch(e.target.value)}
                      placeholder="Cari fitur atau menu..."
                      className="h-9 w-48 sm:w-56 rounded-xl border border-slate-200/90 bg-white pr-8 pl-8 text-xs text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                    />
                    {matrixSearch && (
                      <button
                        type="button"
                        onClick={() => setMatrixSearch("")}
                        aria-label="Hapus pencarian fitur"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    value={matrixGroupFilter}
                    onChange={(e) => setMatrixGroupFilter(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-none"
                  >
                    <option value="ALL">Semua Menu</option>
                    {matrixGroups.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  {canEditRbac && (
                    <>
                      <button
                        type="button"
                        onClick={handleResetRbac}
                        disabled={rbacSaving}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset Standar
                      </button>
                      {hasUnsavedRbac && (
                        <>
                          <button
                            type="button"
                            onClick={() => setDraftMatrix(buildInitialMatrix(savedMatrix))}
                            disabled={rbacSaving}
                            className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-2xs hover:bg-slate-50 cursor-pointer"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveRbac}
                            disabled={rbacSaving}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs"
                          >
                            <Save className="h-3.5 w-3.5" />
                            {rbacSaving ? "Menyimpan..." : "Simpan Hak Akses"}
                          </button>
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              {canManageEmployees && (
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
                              className={`inline-flex rounded-lg px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_LABELS[emp.role].badge}`}
                            >
                              {ROLE_LABELS[emp.role].title}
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
            <div className="space-y-3">
              {rbacFeedback && (
                <div
                  className={`rounded-xl px-4 py-2 text-xs font-medium ${
                    rbacFeedback.type === "success"
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {rbacFeedback.text}
                </div>
              )}

              {/* 4 Kartu Ringkas Sejajar (Tanpa Ruang Kosong Berlebih) */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {ALL_ROLES.map((role) => {
                  const meta = ROLE_LABELS[role];
                  const allowedCount = draftMatrix[role]?.length ?? 0;
                  return (
                    <div
                      key={role}
                      className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${meta.badge}`}
                        >
                          {meta.short}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          {allowedCount} izin
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs font-bold text-slate-900 truncate">
                        {meta.title}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1" title={meta.desc}>
                        {meta.desc}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* 1 Tabel Terpadu — Scroll hanya di dalam tabel, tanpa scroll halaman */}
              <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
                <div className="overflow-x-auto max-h-[calc(100vh-295px)] overflow-y-auto">
                  <table className="w-full text-center text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 text-center backdrop-blur-xs font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5">Bagian / Menu</th>
                        <th className="px-4 py-2.5">Kemampuan / Fitur</th>
                        {ALL_ROLES.map((role) => (
                          <th key={role} className="px-4 py-2.5 text-center whitespace-nowrap">
                            {ROLE_LABELS[role].short}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredPermissions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-xs text-slate-500"
                          >
                            Tidak ada fitur atau menu yang cocok dengan pencarian &ldquo;{matrixSearch}&rdquo;.
                          </td>
                        </tr>
                      ) : (
                        filteredPermissions.map((perm) => (
                          <tr key={perm.key} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2 text-slate-500 font-medium whitespace-nowrap">
                              {perm.group}
                            </td>
                            <td className="px-4 py-2 font-medium text-slate-900">
                              {perm.label}
                            </td>
                            {ALL_ROLES.map((role) => {
                              const allowed = draftMatrix[role]?.includes(perm.key) ?? false;
                              const isLocked =
                                role === "SUPER_ADMIN" && SUPER_ADMIN_LOCKED.has(perm.key);
                              return (
                                <td key={role} className="px-4 py-1.5 text-center">
                                  <button
                                    type="button"
                                    disabled={!canEditRbac || isLocked}
                                    onClick={() => toggleRolePermission(role, perm.key)}
                                    title={
                                      isLocked
                                        ? "Izin wajib Pemilik (terkunci)"
                                        : canEditRbac
                                          ? `Klik untuk ${allowed ? "nonaktifkan" : "aktifkan"}`
                                          : undefined
                                    }
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                                      isLocked
                                        ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                                        : allowed
                                          ? "border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 cursor-pointer"
                                          : "border-slate-200 bg-white text-slate-300 hover:border-slate-300 hover:text-slate-500 cursor-pointer"
                                    } ${!canEditRbac ? "cursor-default" : ""}`}
                                  >
                                    {isLocked ? (
                                      <Lock className="h-3.5 w-3.5" />
                                    ) : allowed ? (
                                      <Check className="h-3.5 w-3.5" />
                                    ) : (
                                      <span>—</span>
                                    )}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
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
                    Role RBAC
                  </label>
                  <select
                    value={newEmpForm.role}
                    onChange={(e) =>
                      setNewEmpForm({
                        ...newEmpForm,
                        role: e.target.value as EmployeeRow["role"],
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="EMPLOYEE">EMPLOYEE</option>
                    <option value="BRANCH_MANAGER">BRANCH_MANAGER</option>
                    {currentUser.role === "SUPER_ADMIN" && (
                      <>
                        <option value="HR_ADMIN">HR_ADMIN</option>
                        <option value="SUPER_ADMIN">SUPER_ADMIN</option>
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
                      Role RBAC
                    </label>
                    <select
                      value={editUserForm.role}
                      onChange={(e) =>
                        setEditUserForm({
                          ...editUserForm,
                          role: e.target.value as EmployeeRow["role"],
                        })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="EMPLOYEE">EMPLOYEE</option>
                      <option value="BRANCH_MANAGER">BRANCH_MANAGER</option>
                      <option value="HR_ADMIN">HR_ADMIN</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN</option>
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
    </>
  );
}
