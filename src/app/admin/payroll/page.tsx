import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getBranchesData,
  getEmployeesData,
  getLoansData,
  getPayrollsData,
  requireAdminContext,
} from "@/lib/admin-data";
import { getSystemSettings } from "@/lib/settings";
import { PayrollPageClient } from "@/components/admin/pages/PayrollPageClient";

async function PayrollContent() {
  const { branchWhere, scopedWhere, permissions } = await requireAdminContext(
    "/admin/payroll",
  );
  if (!permissions.canViewPayroll) {
    redirect("/admin");
  }

  const [payrolls, branches, employees, loans, systemSettings] = await Promise.all([
    getPayrollsData(scopedWhere),
    getBranchesData(branchWhere),
    getEmployeesData(scopedWhere),
    getLoansData(scopedWhere),
    getSystemSettings(),
  ]);

  return (
    <PayrollPageClient
      initialPayrolls={payrolls}
      initialLoans={loans}
      employees={employees}
      branches={branches}
      systemSettings={systemSettings}
    />
  );
}

export default function AdminPayrollPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data payroll dan slip gaji...
        </div>
      }
    >
      <PayrollContent />
    </Suspense>
  );
}
