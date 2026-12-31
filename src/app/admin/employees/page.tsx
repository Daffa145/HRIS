import { Suspense } from "react";
import {
  getBranchesData,
  getEmployeesData,
  requireAdminContext,
} from "@/lib/admin-data";
import { ensureDefaultRoleMasters } from "@/lib/role-master";
import { EmployeesPageClient } from "@/components/admin/pages/EmployeesPageClient";

async function EmployeesContent() {
  const { user, branchWhere, scopedWhere, permissions } =
    await requireAdminContext("/admin/employees");
  const [employees, branches, roleMasters] = await Promise.all([
    getEmployeesData(scopedWhere),
    getBranchesData(branchWhere),
    ensureDefaultRoleMasters(),
  ]);

  return (
    <EmployeesPageClient
      mode="employees"
      initialEmployees={employees}
      branches={branches}
      currentUser={{ id: user.id, name: user.name, role: user.role }}
      canManageEmployees={permissions.canManageEmployees}
      initialRoleMasters={roleMasters}
    />
  );
}

export default function AdminEmployeesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs text-slate-500">
          Memuat data karyawan...
        </div>
      }
    >
      <EmployeesContent />
    </Suspense>
  );
}
