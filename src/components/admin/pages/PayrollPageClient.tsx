"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { PayrollTab } from "../tabs/PayrollTab";
import type {
  BranchRow,
  EmployeeLoanRow,
  EmployeeRow,
  PayrollRow,
  SystemSettingsState,
} from "../types";

interface PayrollPageClientProps {
  initialPayrolls: PayrollRow[];
  initialLoans: EmployeeLoanRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  systemSettings: SystemSettingsState;
}

export function PayrollPageClient({
  initialPayrolls,
  initialLoans,
  employees: initialEmployees,
  branches,
  systemSettings,
}: PayrollPageClientProps) {
  const [payrolls, setPayrolls] = useState(initialPayrolls);
  const [loans, setLoans] = useState(initialLoans);
  const [employees, setEmployees] = useState(initialEmployees);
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

      <PayrollTab
        payrolls={payrolls}
        loans={loans}
        employees={employees}
        branches={branches}
        systemSettings={systemSettings}
        onPayrollsChange={setPayrolls}
        onLoansChange={setLoans}
        onEmployeesChange={setEmployees}
        onFeedback={showFeedback}
      />
    </div>
  );
}
