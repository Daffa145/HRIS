import { Suspense } from "react";
import { getBranchesData, requireAdminContext } from "@/lib/admin-data";
import { BranchesPageClient } from "@/components/admin/pages/BranchesPageClient";

async function BranchesContent() {
  const { branchWhere, permissions } = await requireAdminContext("/admin/branches");
  const branches = await getBranchesData(branchWhere);

  return (
    <BranchesPageClient
      initialBranches={branches}
      canManageBranches={permissions.canManageBranches}
    />
  );
}

export default function AdminBranchesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data cabang dan lokasi...
        </div>
      }
    >
      <BranchesContent />
    </Suspense>
  );
}
