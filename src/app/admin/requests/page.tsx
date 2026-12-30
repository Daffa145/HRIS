import { Suspense } from "react";
import {
  getBranchesData,
  getCorrectionsData,
  getEmployeesData,
  getLeavesData,
  getOvertimesData,
  requireAdminContext,
} from "@/lib/admin-data";
import { RequestsPageClient } from "@/components/admin/pages/RequestsPageClient";

async function RequestsContent() {
  const { branchWhere, scopedWhere, permissions } = await requireAdminContext(
    "/admin/requests",
  );
  const [leaves, overtimes, corrections, employees, branches] = await Promise.all([
    getLeavesData(scopedWhere),
    getOvertimesData(scopedWhere),
    getCorrectionsData(scopedWhere),
    getEmployeesData(scopedWhere),
    getBranchesData(branchWhere),
  ]);

  return (
    <RequestsPageClient
      initialLeaves={leaves}
      initialOvertimes={overtimes}
      initialCorrections={corrections}
      employees={employees}
      branches={branches}
      canApproveFinal={permissions.canApproveFinal}
    />
  );
}

export default function AdminRequestsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data cuti, lembur, dan koreksi...
        </div>
      }
    >
      <RequestsContent />
    </Suspense>
  );
}
