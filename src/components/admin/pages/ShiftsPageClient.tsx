"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ShiftsTab } from "../tabs/ShiftsTab";
import type { BranchRow, EmployeeRow, ScheduleRow, ShiftRow } from "../types";

interface ShiftsPageClientProps {
  initialShifts: ShiftRow[];
  initialSchedules: ScheduleRow[];
  branches: BranchRow[];
  employees: EmployeeRow[];
  canManageShifts: boolean;
}

export function ShiftsPageClient({
  initialShifts,
  initialSchedules,
  branches,
  employees,
  canManageShifts,
}: ShiftsPageClientProps) {
  const [shifts, setShifts] = useState(initialShifts);
  const [schedules, setSchedules] = useState(initialSchedules);
  const [subTab, setSubTab] = useState<"master" | "schedules">("master");
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [editShiftId, setEditShiftId] = useState<string | null>(null);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  return (
    <div className="space-y-4">
      {canManageShifts && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              if (subTab === "master") {
                setEditShiftId(null);
                setShowShiftModal(true);
              } else {
                setShowScheduleModal(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            {subTab === "master" ? "Tambah Shift" : "Jadwalkan Karyawan"}
          </button>
        </div>
      )}

      <ShiftsTab
        shifts={shifts}
        setShifts={setShifts}
        schedules={schedules}
        setSchedules={setSchedules}
        branches={branches}
        employees={employees}
        canManageShifts={canManageShifts}
        subTab={subTab}
        setSubTab={setSubTab}
        showShiftModal={showShiftModal}
        setShowShiftModal={setShowShiftModal}
        editShiftId={editShiftId}
        setEditShiftId={setEditShiftId}
        showScheduleModal={showScheduleModal}
        setShowScheduleModal={setShowScheduleModal}
      />
    </div>
  );
}
