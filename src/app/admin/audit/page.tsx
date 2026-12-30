import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuditLogsData, requireAdminContext } from "@/lib/admin-data";
import { AuditTab } from "@/components/admin/tabs/AuditTab";

async function AuditContent() {
  const { permissions } = await requireAdminContext("/admin/audit");
  if (!permissions.canViewAuditLogs) {
    redirect("/admin");
  }

  const auditLogs = await getAuditLogsData();
  return <AuditTab auditLogs={auditLogs} />;
}

export default function AdminAuditPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat log audit sistem...
        </div>
      }
    >
      <AuditContent />
    </Suspense>
  );
}
