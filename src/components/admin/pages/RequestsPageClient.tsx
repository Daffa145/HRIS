"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { RequestsTab } from "../tabs/RequestsTab";
import type { BranchRow, CorrectionRow, EmployeeRow, LeaveRow, OvertimeRow } from "../types";

interface RequestsPageClientProps {
  initialLeaves: LeaveRow[];
  initialOvertimes: OvertimeRow[];
  initialCorrections: CorrectionRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  canApproveFinal: boolean;
}

export function RequestsPageClient({
  initialLeaves,
  initialOvertimes,
  initialCorrections,
  employees,
  branches,
  canApproveFinal,
}: RequestsPageClientProps) {
  const [leaves, setLeaves] = useState(initialLeaves);
  const [overtimes, setOvertimes] = useState(initialOvertimes);
  const [corrections, setCorrections] = useState(initialCorrections);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  function showFeedback(type: "success" | "error", text: string) {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      <RequestsTab
        leaves={leaves}
        overtimes={overtimes}
        corrections={corrections}
        employees={employees}
        branches={branches}
        canApproveFinal={canApproveFinal}
        onLeavesChange={setLeaves}
        onOvertimesChange={setOvertimes}
        onCorrectionsChange={setCorrections}
        onFeedback={showFeedback}
      />
    </div>
  );
}
