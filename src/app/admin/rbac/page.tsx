import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  getBranchesData,
  getEmployeesData,
  requireAdminContext,
} from "@/lib/admin-data";
import { ensureRolePermissionsLoaded } from "@/lib/rbac-store";
import { ensureDefaultRoleMasters } from "@/lib/role-master";
import { EmployeesPageClient } from "@/components/admin/pages/EmployeesPageClient";

async function RbacContent() {
  const { user, branchWhere, scopedWhere, permissions } =
    await requireAdminContext("/admin/rbac");
  if (!permissions.canManageEmployees) {
    redirect("/admin");
  }

  const [employees, branches, rolePermissions, roleMasters] = await Promise.all([
    getEmployeesData(scopedWhere),
    getBranchesData(branchWhere),
    ensureRolePermissionsLoaded(true),
    ensureDefaultRoleMasters(),
  ]);

  return (
    <EmployeesPageClient
      mode="rbac"
      initialEmployees={employees}
      branches={branches}
      currentUser={{ id: user.id, name: user.name, role: user.role }}
      canManageEmployees={permissions.canManageEmployees}
      initialRolePermissions={rolePermissions}
      initialRoleMasters={roleMasters}
    />
  );
}

export default function AdminRbacPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat manajemen akun dan hak akses...
        </div>
      }
    >
      <RbacContent />
    </Suspense>
  );
}
