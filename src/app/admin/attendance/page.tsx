import { Suspense } from "react";
import {
  getAttendancesData,
  getBranchesData,
  getEmployeesData,
  requireAdminContext,
} from "@/lib/admin-data";
import { AttendancePageClient } from "@/components/admin/pages/AttendancePageClient";

async function AttendanceContent() {
  const { branchWhere, scopedWhere, permissions } = await requireAdminContext(
    "/admin/attendance",
  );
  const [attendances, branches, employees] = await Promise.all([
    getAttendancesData(scopedWhere, 80),
    getBranchesData(branchWhere),
    getEmployeesData(scopedWhere),
  ]);

  return (
    <AttendancePageClient
      initialAttendances={attendances}
      branches={branches}
      employees={employees}
      canOverrideAttendance={permissions.canOverrideAttendance}
      canImportAttendance={permissions.canImportAttendance}
    />
  );
}

export default function AdminAttendancePage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data absensi cabang...
        </div>
      }
    >
      <AttendanceContent />
    </Suspense>
  );
}
