import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getAdminShellData,
  getSettingsPageData,
  requireAdminContext,
} from "@/lib/admin-data";
import { SettingsPageClient } from "@/components/admin/pages/SettingsPageClient";

async function SettingsContent() {
  const { user, branchWhere, permissions } = await requireAdminContext(
    "/admin/settings",
  );
  if (!permissions.canManageSettings) {
    redirect("/admin");
  }

  const [shellData, settingsData] = await Promise.all([
    getAdminShellData(user.id, branchWhere),
    getSettingsPageData(),
  ]);

  return (
    <SettingsPageClient
      currentUser={{
        id: user.id,
        name: user.name,
        role: user.role,
        twoFactorEnabled: shellData.twoFactorEnabled,
      }}
      initialSettings={settingsData.systemSettings}
      storageStatus={settingsData.storageStatus}
    />
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat pengaturan sistem...
        </div>
      }
    >
      <SettingsContent />
    </Suspense>
  );
}
