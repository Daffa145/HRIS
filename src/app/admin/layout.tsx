import { Suspense } from "react";
import { getAdminShellData, requireAdminContext } from "@/lib/admin-data";
import { AdminShell } from "@/components/admin/AdminShell";

async function AdminLayoutInner({ children }: { children: React.ReactNode }) {
  const { user, branchWhere, permissions } = await requireAdminContext("/admin");
  const { twoFactorEnabled, branches, systemSettings } = await getAdminShellData(
    user.id,
    branchWhere,
  );

  return (
    <AdminShell
      currentUser={{
        id: user.id,
        name: user.name,
        role: user.role,
        twoFactorEnabled,
      }}
      branches={branches}
      systemSettings={systemSettings}
      permissions={{
        canManageEmployees: permissions.canManageEmployees,
        canViewAuditLogs: permissions.canViewAuditLogs,
        canManageSettings: permissions.canManageSettings,
        canViewPayroll: permissions.canViewPayroll,
      }}
    >
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F6F7F9] flex items-center justify-center">
          <div className="h-8 w-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
        </div>
      }
    >
      <AdminLayoutInner>{children}</AdminLayoutInner>
    </Suspense>
  );
}
