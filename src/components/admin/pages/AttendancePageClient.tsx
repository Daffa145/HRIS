"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ClipboardCheck, Download, FileSpreadsheet, Plus, UserX } from "lucide-react";
import { AttendanceTab } from "../tabs/AttendanceTab";
import { MonthlyMatrixCard } from "../tabs/MonthlyMatrixCard";
import type { AttendanceRow, BranchRow, EmployeeRow } from "../types";

interface AttendancePageClientProps {
  initialAttendances: AttendanceRow[];
  branches: BranchRow[];
  employees: EmployeeRow[];
  canOverrideAttendance: boolean;
  canImportAttendance: boolean;
}

export function AttendancePageClient({
  initialAttendances,
  branches,
  employees,
  canOverrideAttendance,
  canImportAttendance,
}: AttendancePageClientProps) {
  const router = useRouter();
  const [attendances, setAttendances] = useState(initialAttendances);
  const [viewMode, setViewMode] = useState<"daily" | "matrix">("daily");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [autoMsg, setAutoMsg] = useState<string | null>(null);
  const [autoLoading, setAutoLoading] = useState(false);

  async function handleAutoAbsent() {
    setAutoLoading(true);
    setAutoMsg(null);
    try {
      const res = await fetch("/api/admin/attendance/auto-absent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal memproses auto-alfa");
      setAutoMsg(
        `Auto-Alfa (${json.date}): ${json.createdCount} karyawan terjadwal tanpa absen ditandai ABSENT.`,
      );
      if (json.createdCount > 0) {
        router.refresh();
      }
    } catch (e) {
      setAutoMsg(e instanceof Error ? e.message : "Gagal memproses auto-alfa");
    } finally {
      setAutoLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
          <button
            type="button"
            onClick={() => setViewMode("daily")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              viewMode === "daily"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Log Harian
          </button>
          <button
            type="button"
            onClick={() => setViewMode("matrix")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              viewMode === "matrix"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" /> Matriks Bulanan
          </button>
        </div>

        {viewMode === "daily" && (
          <div className="flex flex-wrap items-center gap-2">
            {canOverrideAttendance && (
              <button
                type="button"
                onClick={handleAutoAbsent}
                disabled={autoLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
              >
                <UserX className="h-3.5 w-3.5" />
                {autoLoading ? "Memproses..." : "Proses Auto-Alfa"}
              </button>
            )}
            <a
              href="/api/admin/attendance/export"
              download
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </a>
            {canImportAttendance && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV
              </button>
            )}
            {canOverrideAttendance && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" /> Catat Manual
              </button>
            )}
          </div>
        )}
      </div>

      {autoMsg && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
          {autoMsg}
        </div>
      )}

      {viewMode === "daily" ? (
        <AttendanceTab
          attendances={attendances}
          setAttendances={setAttendances}
          branches={branches}
          employees={employees}
          canOverrideAttendance={canOverrideAttendance}
          showCreateModal={showCreateModal}
          setShowCreateModal={setShowCreateModal}
          showImportModal={showImportModal}
          setShowImportModal={setShowImportModal}
        />
      ) : (
        <MonthlyMatrixCard
          attendances={attendances}
          employees={employees}
          branches={branches}
        />
      )}
    </div>
  );
}
