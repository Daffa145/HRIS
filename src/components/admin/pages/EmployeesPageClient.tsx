"use client";

import { useState } from "react";
import type { Permission } from "@/lib/rbac";
import { EmployeesAndRbacTab } from "../tabs/EmployeesAndRbacTab";
import type { BranchRow, CurrentAdminUser, EmployeeRow } from "../types";

interface EmployeesPageClientProps {
  mode: "employees" | "rbac";
  initialEmployees: EmployeeRow[];
  branches: BranchRow[];
  currentUser: CurrentAdminUser;
  canManageEmployees: boolean;
  initialRolePermissions?: Record<EmployeeRow["role"], Permission[]>;
}

export function EmployeesPageClient({
  mode,
  initialEmployees,
  branches,
  currentUser,
  canManageEmployees,
  initialRolePermissions,
}: EmployeesPageClientProps) {
  const [employees, setEmployees] = useState(initialEmployees);
  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <EmployeesAndRbacTab
      mode={mode}
      employees={employees}
      setEmployees={setEmployees}
      branches={branches}
      currentUser={currentUser}
      canManageEmployees={canManageEmployees}
      showCreateModal={showCreateModal}
      setShowCreateModal={setShowCreateModal}
      initialRolePermissions={initialRolePermissions}
    />
  );
}
