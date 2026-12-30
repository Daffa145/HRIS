import { Suspense } from "react";
import {
  getBranchesData,
  getEmployeesData,
  getSchedulesData,
  getShiftsData,
  requireAdminContext,
} from "@/lib/admin-data";
import { ShiftsPageClient } from "@/components/admin/pages/ShiftsPageClient";

async function ShiftsContent() {
  const { user, allBranches, branchWhere, scopedWhere, permissions } =
    await requireAdminContext("/admin/shifts");

  const [shifts, schedules, branches, employees] = await Promise.all([
    getShiftsData(scopedWhere),
    getSchedulesData(allBranches, user.branchId),
    getBranchesData(branchWhere),
    getEmployeesData(scopedWhere),
  ]);

  return (
    <ShiftsPageClient
      initialShifts={shifts}
      initialSchedules={schedules}
      branches={branches}
      employees={employees}
      canManageShifts={permissions.canManageShifts}
    />
  );
}

export default function AdminShiftsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data shift kerja...
        </div>
      }
    >
      <ShiftsContent />
    </Suspense>
  );
}
