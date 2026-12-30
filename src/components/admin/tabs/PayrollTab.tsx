"use client";

import { useMemo, useState } from "react";
import {
  Banknote,
  Building2,
  Calculator,
  Calendar,
  Car,
  CheckCircle2,
  Download,
  FileText,
  HeartPulse,
  Landmark,
  Moon,
  Plus,
  Printer,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Utensils,
  Wallet,
  X,
} from "lucide-react";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import type {
  BranchRow,
  EmployeeLoanRow,
  EmployeeRow,
  PayrollRow,
  SystemSettingsState,
} from "../types";

interface PayrollTabProps {
  payrolls: PayrollRow[];
  loans?: EmployeeLoanRow[];
  employees?: EmployeeRow[];
  branches: BranchRow[];
  systemSettings: SystemSettingsState;
  onPayrollsChange: React.Dispatch<React.SetStateAction<PayrollRow[]>>;
  onLoansChange?: React.Dispatch<React.SetStateAction<EmployeeLoanRow[]>>;
  onEmployeesChange?: React.Dispatch<React.SetStateAction<EmployeeRow[]>>;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const PAYROLL_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draf",
  FINALIZED: "Siap Dibayar",
  PAID: "Sudah Lunas",
};

const PAYROLL_STATUS_BADGE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 ring-1 ring-slate-300",
  FINALIZED: "bg-sky-50 text-sky-700 ring-1 ring-sky-600/20",
  PAID: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
};

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function CurrencyInput({
  label,
  icon: Icon,
  value,
  onChange,
  accent = "slate",
  hint,
}: {
  label: string;
  icon: typeof Utensils;
  value: number;
  onChange: (v: number) => void;
  accent?: "emerald" | "rose" | "slate";
  hint?: string;
}) {
  const ringClass =
    accent === "emerald"
      ? "focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/15"
      : accent === "rose"
        ? "focus-within:border-rose-500 focus-within:ring-2 focus-within:ring-rose-500/15"
        : "focus-within:border-slate-500 focus-within:ring-2 focus-within:ring-slate-500/15";

  const iconBg =
    accent === "emerald"
      ? "bg-emerald-50 text-emerald-600"
      : accent === "rose"
        ? "bg-rose-50 text-rose-600"
        : "bg-slate-100 text-slate-600";

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <span className={`inline-flex h-5 w-5 items-center justify-center rounded-md ${iconBg}`}>
            <Icon className="h-3 w-3" />
          </span>
          {label}
        </label>
        {hint && <span className="text-[10px] text-slate-400">{hint}</span>}
      </div>
      <div
        className={`flex items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition ${ringClass}`}
      >
        <span className="border-r border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-500 select-none">
          Rp
        </span>
        <input
          type="number"
          min={0}
          step={1}
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className="w-full bg-transparent px-3 py-2 text-sm font-medium text-slate-900 tabular-nums focus:outline-none"
        />
      </div>
    </div>
  );
}

export function PayrollTab({
  payrolls,
  loans = [],
  employees = [],
  branches,
  systemSettings,
  onPayrollsChange,
  onLoansChange,
  onEmployeesChange,
  onFeedback,
}: PayrollTabProps) {
  const [subTab, setSubTab] = useState<"payroll" | "components" | "loans">("payroll");
  const [payrollPage, setPayrollPage] = useState(1);
  const [payrollPageSize, setPayrollPageSize] = useState<PageSizeOption>(10);
  const [loanPage, setLoanPage] = useState(1);
  const [loanPageSize, setLoanPageSize] = useState<PageSizeOption>(10);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [slipTarget, setSlipTarget] = useState<PayrollRow | null>(null);
  const [generating, setGenerating] = useState(false);

  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [periodStart, setPeriodStart] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  });
  const [periodEnd, setPeriodEnd] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);
  });

  // Component form state initialized from first employee's stored values
  const initialEmp = employees[0];
  const [compUserId, setCompUserId] = useState(initialEmp?.id ?? "");
  const [mealAllowance, setMealAllowance] = useState(initialEmp?.mealAllowance ?? 25000);
  const [transportAllowance, setTransportAllowance] = useState(
    initialEmp?.transportAllowance ?? 25000,
  );
  const [nightShiftAllowance, setNightShiftAllowance] = useState(
    initialEmp?.nightShiftAllowance ?? 35000,
  );
  const [bpjsHealth, setBpjsHealth] = useState(initialEmp?.bpjsHealthDeduction ?? 50000);
  const [bpjsLabor, setBpjsLabor] = useState(initialEmp?.bpjsLaborDeduction ?? 75000);
  const [pph21, setPph21] = useState(initialEmp?.pph21Deduction ?? 0);
  const [autoDeductions, setAutoDeductions] = useState(false);
  const [savingComp, setSavingComp] = useState(false);

  // Loan form state
  const [loanUserId, setLoanUserId] = useState(employees[0]?.id ?? "");
  const [loanTitle, setLoanTitle] = useState("");
  const [loanTotal, setLoanTotal] = useState(1000000);
  const [loanInstallment, setLoanInstallment] = useState(250000);
  const [savingLoan, setSavingLoan] = useState(false);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === compUserId) ?? null,
    [employees, compUserId],
  );

  function computeAutoDeductions(emp: EmployeeRow) {
    const monthlyBase =
      emp.payType === "MONTHLY"
        ? emp.baseSalary
        : emp.payType === "DAILY"
          ? emp.baseSalary * 22
          : emp.baseSalary * 176;
    const kes = Math.round(Math.min(monthlyBase, 12_000_000) * 0.01);
    const tk = Math.round(monthlyBase * 0.03);
    const tax =
      monthlyBase <= 5_400_000 ? 0 : Math.round((monthlyBase - 4_500_000) * 0.05);
    return { kes, tk, tax };
  }

  function handleToggleAutoDeductions(checked: boolean) {
    setAutoDeductions(checked);
    if (checked && selectedEmployee) {
      const calc = computeAutoDeductions(selectedEmployee);
      setBpjsHealth(calc.kes);
      setBpjsLabor(calc.tk);
      setPph21(calc.tax);
    }
  }

  function selectEmployeeForComponents(empId: string) {
    setCompUserId(empId);
    const emp = employees.find((e) => e.id === empId);
    if (!emp) return;
    setMealAllowance(emp.mealAllowance ?? 0);
    setTransportAllowance(emp.transportAllowance ?? 0);
    setNightShiftAllowance(emp.nightShiftAllowance ?? 0);
    if (autoDeductions) {
      const calc = computeAutoDeductions(emp);
      setBpjsHealth(calc.kes);
      setBpjsLabor(calc.tk);
      setPph21(calc.tax);
    } else {
      setBpjsHealth(emp.bpjsHealthDeduction ?? 0);
      setBpjsLabor(emp.bpjsLaborDeduction ?? 0);
      setPph21(emp.pph21Deduction ?? 0);
    }
  }

  const dailyAllowance = mealAllowance + transportAllowance;
  const estMonthlyAllowance = dailyAllowance * 22;
  const totalFixedDeduction = bpjsHealth + bpjsLabor + pph21;
  const baseSalaryRef =
    selectedEmployee?.payType === "MONTHLY"
      ? selectedEmployee.baseSalary
      : selectedEmployee?.payType === "DAILY"
        ? selectedEmployee.baseSalary * 22
        : (selectedEmployee?.baseSalary ?? 0) * 176;
  const estTakeHome = Math.max(0, baseSalaryRef + estMonthlyAllowance - totalFixedDeduction);

  const payrollSummary = useMemo(() => {
    const totalNet = payrolls.reduce((s, p) => s + p.netPay, 0);
    const paidCount = payrolls.filter((p) => p.status === "PAID").length;
    const finalizedCount = payrolls.filter((p) => p.status === "FINALIZED").length;
    return { totalNet, paidCount, finalizedCount };
  }, [payrolls]);

  const { pageItems: paginatedPayrolls, safePage: safePayrollPage } = useMemo(
    () => paginateItems(payrolls, payrollPage, payrollPageSize),
    [payrolls, payrollPage, payrollPageSize],
  );

  const { pageItems: paginatedLoans, safePage: safeLoanPage } = useMemo(
    () => paginateItems(loans, loanPage, loanPageSize),
    [loans, loanPage, loanPageSize],
  );

  const loanSummary = useMemo(() => {
    const totalPrincipal = loans.reduce((s, l) => s + l.totalAmount, 0);
    const totalRemaining = loans.reduce((s, l) => s + l.remainingAmount, 0);
    const activeCount = loans.filter((l) => l.isActive && l.remainingAmount > 0).length;
    return { totalPrincipal, totalRemaining, activeCount };
  }, [loans]);

  const selectedBranchEmployeeCount = useMemo(
    () => employees.filter((e) => e.isActive && e.branchId === branchId).length,
    [employees, branchId],
  );

  function applyPeriodPreset(preset: "this_month" | "last_month" | "last_14") {
    const now = new Date();
    if (preset === "this_month") {
      setPeriodStart(new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10));
      setPeriodEnd(new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10));
    } else if (preset === "last_month") {
      setPeriodStart(new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().slice(0, 10));
      setPeriodEnd(new Date(now.getFullYear(), now.getMonth(), 0).toISOString().slice(0, 10));
    } else {
      const end = new Date();
      const start = new Date();
      start.setDate(end.getDate() - 13);
      setPeriodStart(start.toISOString().slice(0, 10));
      setPeriodEnd(end.toISOString().slice(0, 10));
    }
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId, periodStart, periodEnd }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal generate payroll");

      if (Array.isArray(json.payrolls)) {
        onPayrollsChange((prev) => {
          const incomingIds = new Set(json.payrolls.map((p: PayrollRow) => p.id));
          return [...json.payrolls, ...prev.filter((p) => !incomingIds.has(p.id))];
        });
      }
      onFeedback("success", "Payroll periode berhasil di-generate.");
      setGenerateOpen(false);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal generate payroll");
    } finally {
      setGenerating(false);
    }
  }

  async function handleStatus(id: string, status: "DRAFT" | "FINALIZED" | "PAID") {
    try {
      const res = await fetch(`/api/admin/payroll/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memperbarui status payroll");

      onPayrollsChange((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
      onFeedback("success", `Status payroll diubah menjadi ${status}.`);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal memperbarui status");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/admin/payroll/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menghapus payroll");

      onPayrollsChange((prev) => prev.filter((p) => p.id !== id));
      onFeedback("success", "Data payroll berhasil dihapus.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menghapus payroll");
    }
  }

  async function handleSaveComponents(e: React.FormEvent) {
    e.preventDefault();
    setSavingComp(true);
    try {
      const payload = {
        userId: compUserId,
        mealAllowance: Number(mealAllowance),
        transportAllowance: Number(transportAllowance),
        nightShiftAllowance: Number(nightShiftAllowance),
        bpjsHealthDeduction: Number(bpjsHealth),
        bpjsLaborDeduction: Number(bpjsLabor),
        pph21Deduction: Number(pph21),
      };
      const res = await fetch("/api/admin/payroll/components", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan komponen gaji");

      onEmployeesChange?.((prev) =>
        prev.map((emp) =>
          emp.id === compUserId
            ? {
                ...emp,
                mealAllowance: payload.mealAllowance,
                transportAllowance: payload.transportAllowance,
                nightShiftAllowance: payload.nightShiftAllowance,
                bpjsHealthDeduction: payload.bpjsHealthDeduction,
                bpjsLaborDeduction: payload.bpjsLaborDeduction,
                pph21Deduction: payload.pph21Deduction,
              }
            : emp,
        ),
      );
      setMealAllowance(0);
      setTransportAllowance(0);
      setNightShiftAllowance(0);
      setBpjsHealth(0);
      setBpjsLabor(0);
      setPph21(0);
      setAutoDeductions(false);
      onFeedback("success", "Komponen tunjangan & potongan karyawan berhasil disimpan.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menyimpan komponen");
    } finally {
      setSavingComp(false);
    }
  }

  async function handleCreateLoan(e: React.FormEvent) {
    e.preventDefault();
    setSavingLoan(true);
    try {
      const res = await fetch("/api/admin/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: loanUserId,
          title: loanTitle,
          totalAmount: Number(loanTotal),
          monthlyInstallment: Number(loanInstallment),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menambah kasbon");
      if (json.loan) {
        onLoansChange?.((prev) => [json.loan, ...prev]);
      }
      setLoanTitle("");
      setLoanTotal(0);
      setLoanInstallment(0);
      onFeedback("success", "Kasbon karyawan berhasil dicatat.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menambah kasbon");
    } finally {
      setSavingLoan(false);
    }
  }

  async function handleDeleteLoan(id: string) {
    const res = await fetch(`/api/admin/loans?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      onLoansChange?.((prev) => prev.filter((l) => l.id !== id));
      onFeedback("success", "Kasbon dihapus.");
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Editorial sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
          <button
            type="button"
            onClick={() => setSubTab("payroll")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "payroll"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <Banknote className="h-3.5 w-3.5" />
            Daftar Payroll
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === "payroll"
                  ? "bg-white/15 text-white"
                  : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {payrolls.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("components")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "components"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Tunjangan &amp; BPJS
          </button>
          <button
            type="button"
            onClick={() => setSubTab("loans")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "loans"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            Kasbon
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === "loans"
                  ? "bg-white/15 text-white"
                  : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {loans.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {subTab === "components" && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-2xs">
              <Users className="h-3.5 w-3.5 text-slate-400" />
              <span>
                <strong className="font-semibold text-slate-900">{employees.length}</strong>{" "}
                karyawan terdaftar
              </span>
            </div>
          )}
          {subTab === "loans" && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-2xs">
              <Wallet className="h-3.5 w-3.5 text-slate-400" />
              <span>
                <strong className="font-semibold text-slate-900">
                  {loanSummary.activeCount}
                </strong>{" "}
                kasbon aktif
              </span>
            </div>
          )}
          {subTab === "payroll" && (
            <a
              href="/api/admin/payroll/export"
              download
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          )}
          <button
            type="button"
            onClick={() => setGenerateOpen(true)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "payroll"
                ? "bg-slate-900 text-white shadow-xs hover:bg-slate-800"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 shadow-2xs"
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Generate Payroll
          </button>
        </div>
      </div>

      {/* TAB 1: DAFTAR PAYROLL */}
      {subTab === "payroll" && (
        <div className="space-y-3">
          {payrolls.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
                <div className="text-[11px] font-medium text-slate-500">Total Take Home Pay</div>
                <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {formatRupiah(payrollSummary.totalNet)}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
                <div className="text-[11px] font-medium text-slate-500">Siap Dibayar (Finalized)</div>
                <div className="mt-0.5 text-base font-bold text-sky-700 tabular-nums">
                  {payrollSummary.finalizedCount} Slip
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-xs">
                <div className="text-[11px] font-medium text-slate-500">Sudah Lunas (Paid)</div>
                <div className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                  {payrollSummary.paidCount} Slip
                </div>
              </div>
            </div>
          )}

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
            <div className="overflow-x-auto max-h-[calc(100vh-305px)] overflow-y-auto">
              <table className="w-full text-center text-xs">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs text-center text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-2.5">Karyawan</th>
                    <th className="px-5 py-2.5">Periode &amp; Cabang</th>
                    <th className="px-5 py-2.5">Kehadiran</th>
                    <th className="px-5 py-2.5">Take Home Pay</th>
                    <th className="px-5 py-2.5">Status</th>
                    <th className="px-5 py-2.5">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedPayrolls.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-14 text-center">
                        <div className="mx-auto flex max-w-sm flex-col items-center gap-2.5">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                            <Banknote className="h-5 w-5" />
                          </div>
                          <div className="text-sm font-semibold text-slate-800">
                            Belum Ada Slip Payroll
                          </div>
                          <p className="text-xs text-slate-500">
                            Hitung otomatis gaji pokok, tunjangan, lembur, BPJS, PPh 21, dan kasbon
                            karyawan per cabang.
                          </p>
                          <button
                            type="button"
                            onClick={() => setGenerateOpen(true)}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" /> Generate Payroll Sekarang
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedPayrolls.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-2.5 text-left">
                          <div className="font-semibold text-slate-900">{p.userName}</div>
                          <div className="text-[11px] text-slate-500">
                            {p.employeeCode || "-"} • {p.position || p.payType}
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                            {p.periodStart.slice(0, 10)} s/d {p.periodEnd.slice(0, 10)}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">{p.branchCode}</div>
                        </td>
                        <td className="px-5 py-2.5 text-slate-600 tabular-nums">
                          <div className="font-medium text-slate-700">Hadir: {p.presentDays} hari</div>
                          <div className="text-[11px] text-slate-500">
                            Telat: {p.lateMinutesTotal}m • Lembur: {p.overtimeMinutesTotal}m
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="font-mono font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(p.netPay)}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            Pokok {formatRupiah(p.grossPay)} • Tunj {formatRupiah(p.allowances)}
                          </div>
                        </td>
                        <td className="px-5 py-2.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              PAYROLL_STATUS_BADGE[p.status] ?? "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {PAYROLL_STATUS_LABEL[p.status] ?? p.status}
                          </span>
                        </td>
                        <td className="px-5 py-2.5">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSlipTarget(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                            >
                              <FileText className="h-3 w-3" /> Slip
                            </button>
                            {p.status === "DRAFT" && (
                              <button
                                type="button"
                                onClick={() => handleStatus(p.id, "FINALIZED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" /> Finalize
                              </button>
                            )}
                            {p.status === "FINALIZED" && (
                              <button
                                type="button"
                                onClick={() => handleStatus(p.id, "PAID")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                              >
                                <Banknote className="h-3 w-3" /> Tandai Lunas
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              title="Hapus payroll"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              totalItems={payrolls.length}
              pageSize={payrollPageSize}
              currentPage={safePayrollPage}
              onPageChange={setPayrollPage}
              onPageSizeChange={setPayrollPageSize}
            />
          </div>
        </div>
      )}

      {/* TAB 2: TUNJANGAN & BPJS */}
      {subTab === "components" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 items-stretch">
          {/* Form Komponen Gaji (Kiri) */}
          <form
            onSubmit={handleSaveComponents}
            className="xl:col-span-7 flex flex-col justify-between h-full rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs gap-4"
          >
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Atur Tunjangan, BPJS &amp; PPh 21
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Konfigurasi komponen gaji per karyawan untuk kalkulasi otomatis saat Generate
                  Payroll.
                </p>
              </div>
              {selectedEmployee && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1 text-right">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Gaji Pokok ({selectedEmployee.payType})
                  </div>
                  <div className="text-xs font-bold text-slate-900 tabular-nums">
                    {formatRupiah(selectedEmployee.baseSalary)}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Pilih Karyawan
              </label>
              <select
                value={compUserId}
                onChange={(e) => selectEmployeeForComponents(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} — {emp.branchName ?? "Pusat"}
                  </option>
                ))}
              </select>
            </div>

            {/* Section Penambahan */}
            <div className="rounded-2xl border border-emerald-200/70 bg-emerald-50/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Komponen Penambah (Tunjangan)
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
                  +{formatRupiah(dailyAllowance)} / hadir
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <CurrencyInput
                  label="Uang Makan"
                  hint="/ hari"
                  icon={Utensils}
                  accent="emerald"
                  value={mealAllowance}
                  onChange={setMealAllowance}
                />
                <CurrencyInput
                  label="Transport"
                  hint="/ hari"
                  icon={Car}
                  accent="emerald"
                  value={transportAllowance}
                  onChange={setTransportAllowance}
                />
                <CurrencyInput
                  label="Shift Malam"
                  hint="/ shift"
                  icon={Moon}
                  accent="emerald"
                  value={nightShiftAllowance}
                  onChange={setNightShiftAllowance}
                />
              </div>
            </div>

            {/* Section Pengurangan */}
            <div className="rounded-2xl border border-rose-200/70 bg-rose-50/30 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Potongan Tetap (BPJS &amp; Pajak)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer hover:bg-rose-50/60 select-none">
                    <input
                      type="checkbox"
                      checked={autoDeductions}
                      onChange={(e) => handleToggleAutoDeductions(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                    Isi Otomatis
                  </label>
                  <span className="text-[11px] font-semibold text-rose-700 tabular-nums">
                    -{formatRupiah(totalFixedDeduction)} / periode
                  </span>
                </div>
              </div>
              {autoDeductions && (
                <p className="text-[11px] text-rose-700/80">
                  Terisi otomatis dari gaji pokok (BPJS Kes 1% • BPJS TK 3% • PPh 21 estimasi di
                  atas PTKP Rp 5,4 jt). Anda tetap dapat mengubah angka secara manual.
                </p>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <CurrencyInput
                  label="BPJS Kesehatan"
                  icon={HeartPulse}
                  accent="rose"
                  value={bpjsHealth}
                  onChange={(v) => {
                    setAutoDeductions(false);
                    setBpjsHealth(v);
                  }}
                />
                <CurrencyInput
                  label="BPJS TK"
                  icon={ShieldCheck}
                  accent="rose"
                  value={bpjsLabor}
                  onChange={(v) => {
                    setAutoDeductions(false);
                    setBpjsLabor(v);
                  }}
                />
                <CurrencyInput
                  label="PPh 21"
                  icon={Landmark}
                  accent="rose"
                  value={pph21}
                  onChange={(v) => {
                    setAutoDeductions(false);
                    setPph21(v);
                  }}
                />
              </div>
            </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <p className="text-[11px] text-slate-500">
                Perubahan berlaku untuk proses Generate Payroll berikutnya.
              </p>
              <button
                type="submit"
                disabled={savingComp || !compUserId}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {savingComp ? "Menyimpan..." : "Simpan Komponen Gaji"}
              </button>
            </div>
          </form>

          {/* Simulasi & Ringkasan Karyawan (Kanan) */}
          <div className="xl:col-span-5 space-y-3.5">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Calculator className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Simulasi Take Home Pay
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Asumsi 22 hari kerja tanpa lembur &amp; keterlambatan
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Estimasi Gaji Pokok ({selectedEmployee?.name ?? "-"})
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatRupiah(baseSalaryRef)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">
                    Tunjangan Makan &amp; Transport (22 hari)
                  </span>
                  <span className="font-semibold text-emerald-700 tabular-nums">
                    + {formatRupiah(estMonthlyAllowance)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Potongan BPJS &amp; PPh 21</span>
                  <span className="font-semibold text-rose-600 tabular-nums">
                    - {formatRupiah(totalFixedDeduction)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200/70">
                  <span className="font-bold text-slate-800">Estimasi Gaji Bersih</span>
                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                    {formatRupiah(estTakeHome)}
                  </span>
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Daftar Komponen Karyawan (Klik untuk Edit)
                </h4>
              </div>
              <div className="max-h-[calc(100vh-450px)] overflow-y-auto divide-y divide-slate-100">
                {employees.map((emp) => {
                  const tunj = (emp.mealAllowance ?? 0) + (emp.transportAllowance ?? 0);
                  const pot =
                    (emp.bpjsHealthDeduction ?? 0) +
                    (emp.bpjsLaborDeduction ?? 0) +
                    (emp.pph21Deduction ?? 0);
                  const active = emp.id === compUserId;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => selectEmployeeForComponents(emp.id)}
                      className={`w-full flex items-center justify-between px-4 py-2.5 text-left text-xs transition cursor-pointer ${
                        active ? "bg-slate-900 text-white" : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-semibold">{emp.name}</div>
                        <div
                          className={`truncate text-[10px] ${
                            active ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {emp.branchName ?? "Pusat"}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div
                          className={`text-[11px] font-semibold ${
                            active ? "text-emerald-300" : "text-emerald-700"
                          }`}
                        >
                          +{formatRupiah(tunj)}/hr
                        </div>
                        <div
                          className={`text-[10px] ${
                            active ? "text-rose-300" : "text-rose-600"
                          }`}
                        >
                          -{formatRupiah(pot)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KASBON */}
      {subTab === "loans" && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleCreateLoan}
            className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-2.5"
          >
            <div className="flex items-start gap-2.5 border-b border-slate-100 pb-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Catat Kasbon Baru</h3>
                <p className="text-[11px] text-slate-500">
                  Cicilan otomatis memotong slip gaji saat payroll berstatus PAID.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">Karyawan</label>
              <select
                value={loanUserId}
                onChange={(e) => setLoanUserId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-sm font-medium text-slate-900"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Keterangan Pinjaman
              </label>
              <input
                type="text"
                value={loanTitle}
                onChange={(e) => setLoanTitle(e.target.value)}
                required
                placeholder="Contoh: Kasbon Darurat / Biaya Sekolah"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-slate-400 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <CurrencyInput
                label="Total Pinjaman"
                icon={Wallet}
                value={loanTotal}
                onChange={setLoanTotal}
              />
              <div className="flex flex-wrap gap-1.5">
                {[500000, 1000000, 2000000, 5000000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setLoanTotal(preset)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      loanTotal === preset
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {preset >= 1000000 ? `${preset / 1000000} Jt` : `${preset / 1000} Rb`}
                  </button>
                ))}
              </div>
            </div>

            <CurrencyInput
              label="Cicilan / Periode"
              icon={Banknote}
              value={loanInstallment}
              onChange={setLoanInstallment}
            />

            {loanTotal > 0 && loanInstallment > 0 && (
              <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Estimasi Tenor</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {Math.ceil(loanTotal / loanInstallment)} periode gaji
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingLoan}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {savingLoan ? "Menyimpan..." : "Simpan Kasbon"}
            </button>
          </form>

          <div className="lg:col-span-8 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Total Pinjaman</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                    {formatRupiah(loanSummary.totalPrincipal)}
                  </div>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Sisa Tagihan</div>
                  <div className="mt-0.5 text-base font-bold text-rose-600 tabular-nums">
                    {formatRupiah(loanSummary.totalRemaining)}
                  </div>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <Banknote className="h-4 w-4" />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                <div>
                  <div className="text-[11px] font-medium text-slate-500">Kasbon Berjalan</div>
                  <div className="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
                    {loanSummary.activeCount} Aktif
                  </div>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
              <div className="overflow-x-auto max-h-[calc(100vh-310px)] overflow-y-auto">
                <table className="w-full text-center text-xs">
                  <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50/95 backdrop-blur-xs text-center text-slate-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-2.5">Karyawan</th>
                      <th className="px-5 py-2.5">Keterangan</th>
                      <th className="px-5 py-2.5">Cicilan / Bln</th>
                      <th className="px-5 py-2.5">Progres Pelunasan</th>
                      <th className="px-5 py-2.5">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedLoans.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-12 text-center">
                          <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                              <Wallet className="h-5 w-5" />
                            </div>
                            <div className="text-xs font-semibold text-slate-700">
                              Belum Ada Catatan Kasbon
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Gunakan formulir di sebelah kiri untuk menambahkan pinjaman atau kasbon
                              karyawan.
                            </p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      paginatedLoans.map((l) => {
                        const paidPct =
                          l.totalAmount > 0
                            ? Math.round(
                                ((l.totalAmount - l.remainingAmount) / l.totalAmount) * 100,
                              )
                            : 100;
                        return (
                          <tr key={l.id} className="hover:bg-slate-50/80">
                            <td className="px-5 py-3 font-semibold text-slate-900">{l.userName}</td>
                            <td className="px-5 py-3 text-slate-600">{l.title}</td>
                            <td className="px-5 py-3 font-mono font-medium tabular-nums text-slate-800">
                              {formatRupiah(l.monthlyInstallment)}
                            </td>
                            <td className="px-5 py-3 min-w-44">
                              <div className="flex items-center justify-between text-[11px] tabular-nums">
                                <span className="font-mono font-semibold text-slate-900">
                                  Sisa {formatRupiah(l.remainingAmount)}
                                </span>
                                <span className="font-mono text-slate-400">{paidPct}%</span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-emerald-500"
                                  style={{ width: `${paidPct}%` }}
                                />
                              </div>
                            </td>
                            <td className="px-5 py-3">
                              <button
                                type="button"
                                onClick={() => handleDeleteLoan(l.id)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <TablePagination
                totalItems={loans.length}
                pageSize={loanPageSize}
                currentPage={safeLoanPage}
                onPageChange={setLoanPage}
                onPageSizeChange={setLoanPageSize}
              />
            </div>
          </div>
        </div>
      )}

      {generateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <Calculator className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Generate Payroll Periode</h3>
                  <p className="text-xs text-slate-500">
                    Rekap otomatis gaji, tunjangan, lembur &amp; potongan karyawan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGenerateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleGenerate} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Building2 className="h-3.5 w-3.5 text-slate-400" />
                  Cabang Target
                </label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm font-medium text-slate-900"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} - {b.name}
                    </option>
                  ))}
                </select>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Users className="h-3.5 w-3.5 text-blue-600" />
                  <span>
                    <strong className="text-slate-800">{selectedBranchEmployeeCount}</strong>{" "}
                    karyawan aktif di cabang ini akan dikalkulasi.
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    Rentang Periode
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPeriodPreset("this_month")}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                    >
                      Bulan Ini
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPeriodPreset("last_month")}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                    >
                      Bulan Lalu
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPeriodPreset("last_14")}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                    >
                      14 Hari
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Dari Tanggal
                    </label>
                    <input
                      type="date"
                      value={periodStart}
                      onChange={(e) => setPeriodStart(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      Sampai Tanggal
                    </label>
                    <input
                      type="date"
                      value={periodEnd}
                      onChange={(e) => setPeriodEnd(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
                <div className="font-semibold text-slate-800">Komponen yang ikut dihitung:</div>
                <div>• Gaji pokok (Bulanan/Harian/Per Jam) + Tunjangan + Upah Lembur (APPROVED)</div>
                <div>• Potongan keterlambatan + BPJS Kesehatan/TK + PPh 21 + Cicilan Kasbon</div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGenerateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={generating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {generating ? "Menghitung..." : "Proses Payroll"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {slipTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs print:bg-white print:p-0">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl print:border-0 print:shadow-none">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {systemSettings.systemName}
                </p>
                <h3 className="mt-1 text-lg font-bold text-slate-900">SLIP GAJI KARYAWAN</h3>
                <p className="text-xs text-slate-500">
                  Periode: {slipTarget.periodStart} s/d {slipTarget.periodEnd}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlipTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 print:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
              <div>
                <div className="text-slate-500">Nama Karyawan</div>
                <div className="font-semibold text-slate-900">{slipTarget.userName}</div>
              </div>
              <div>
                <div className="text-slate-500">Cabang / Kode</div>
                <div className="font-semibold text-slate-900">
                  {slipTarget.branchName} ({slipTarget.branchCode})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Jabatan / Tipe</div>
                <div className="font-semibold text-slate-900">
                  {slipTarget.position || "-"} ({slipTarget.payType})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Kehadiran</div>
                <div className="font-semibold text-slate-900">{slipTarget.presentDays} hari</div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Gaji Pokok ({slipTarget.payType})</span>
                <span className="font-medium text-slate-900">{formatRupiah(slipTarget.grossPay)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Tunjangan (Makan, Transport, Shift)</span>
                <span className="font-medium text-emerald-700">
                  + {formatRupiah(slipTarget.allowances)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Upah Lembur ({slipTarget.overtimeMinutesTotal} menit)
                </span>
                <span className="font-medium text-emerald-700">
                  + {formatRupiah(slipTarget.overtimePay)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Potongan Keterlambatan ({slipTarget.lateMinutesTotal} menit)
                </span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(slipTarget.deductions)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">BPJS Kesehatan &amp; TK</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(slipTarget.bpjsDeduction)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">PPh 21</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(slipTarget.taxDeduction)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Cicilan Kasbon</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(slipTarget.loanDeduction)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                <span>Total Diterima (Net Pay)</span>
                <span>{formatRupiah(slipTarget.netPay)}</span>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setSlipTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Slip
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
