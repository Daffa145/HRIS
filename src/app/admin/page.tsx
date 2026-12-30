import { Suspense } from "react";
import {
  getAttendancesData,
  getBranchesData,
  getEmployeesData,
  requireAdminContext,
} from "@/lib/admin-data";
import { DashboardTab } from "@/components/admin/tabs/DashboardTab";

async function DashboardContent() {
  const { branchWhere, scopedWhere } = await requireAdminContext("/admin");
  const [attendances, employees, branches] = await Promise.all([
    getAttendancesData(scopedWhere, 120),
    getEmployeesData(scopedWhere),
    getBranchesData(branchWhere),
  ]);

  return (
    <DashboardTab
      attendances={attendances}
      employees={employees}
      branches={branches}
    />
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat ringkasan dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
