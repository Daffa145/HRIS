import { Suspense } from "react";
import { getBranchesData, requireAdminContext } from "@/lib/admin-data";
import { canAccessAllBranches } from "@/lib/rbac";
import { BroadcastPageClient } from "@/components/admin/pages/BroadcastPageClient";

async function BroadcastContent() {
  const { user, branchWhere, permissions } =
    await requireAdminContext("/admin/broadcast");
  const branches = await getBranchesData(branchWhere);

  return (
    <BroadcastPageClient
      branches={branches}
      currentUser={{ id: user.id, name: user.name, role: user.role }}
      canAccessAllBranches={canAccessAllBranches(user.role)}
      canConfigureGateway={permissions.canManageSettings}
    />
  );
}

export default function AdminBroadcastPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat halaman broadcast...
        </div>
      }
    >
      <BroadcastContent />
    </Suspense>
  );
}
