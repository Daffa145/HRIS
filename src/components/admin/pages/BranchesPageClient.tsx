"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { BranchesTab } from "../tabs/BranchesTab";
import type { BranchRow } from "../types";

interface BranchesPageClientProps {
  initialBranches: BranchRow[];
  canManageBranches: boolean;
}

export function BranchesPageClient({
  initialBranches,
  canManageBranches,
}: BranchesPageClientProps) {
  const [branches, setBranches] = useState(initialBranches);
  const [showModal, setShowModal] = useState(false);
  const [editBranchId, setEditBranchId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {canManageBranches && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              setEditBranchId(null);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" /> Tambah Cabang
          </button>
        </div>
      )}

      <BranchesTab
        branches={branches}
        setBranches={setBranches}
        canManageBranches={canManageBranches}
        showModal={showModal}
        setShowModal={setShowModal}
        editBranchId={editBranchId}
        setEditBranchId={setEditBranchId}
      />
    </div>
  );
}
