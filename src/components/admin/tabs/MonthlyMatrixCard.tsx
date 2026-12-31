"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import type { AttendanceRow, BranchRow, EmployeeRow } from "../types";

interface MonthlyMatrixCardProps {
  attendances: AttendanceRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
}

const CODE_MAP: Record<AttendanceRow["status"], { label: string; cls: string }> = {
  PRESENT: { label: "H", cls: "bg-emerald-50 text-emerald-700" },
  LATE: { label: "T", cls: "bg-amber-50 text-amber-700" },
  LEAVE: { label: "I", cls: "bg-sky-50 text-sky-700" },
  HALF_DAY: { label: "S", cls: "bg-indigo-50 text-indigo-700" },
  ABSENT: { label: "A", cls: "bg-rose-50 text-rose-700" },
};

export function MonthlyMatrixCard({
  attendances,
  employees,
  branches,
}: MonthlyMatrixCardProps) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [branchId, setBranchId] = useState("ALL");

  const daysInMonth = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    return new Date(y, m, 0).getDate();
  }, [month]);

  const filteredEmployees = useMemo(
    () =>
      employees.filter(
        (e) => e.isActive && (branchId === "ALL" || e.branchId === branchId),
      ),
    [employees, branchId],
  );

  const cellMap = useMemo(() => {
    const map = new Map<string, AttendanceRow["status"]>();
    for (const a of attendances) {
      const dateStr = a.date.slice(0, 10);
      if (dateStr.startsWith(month)) {
        const day = Number(dateStr.slice(8, 10));
        map.set(`${a.userId}-${day}`, a.status);
      }
    }
    return map;
  }, [attendances, month]);

  function exportMatrixCsv() {
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
    const header = ["Nama", "Kode", ...days.map((d) => String(d)), "Hadir", "Telat", "Alfa"];
    const rows = filteredEmployees.map((emp) => {
      let h = 0;
      let t = 0;
      let a = 0;
      const cells = days.map((d) => {
        const st = cellMap.get(`${emp.id}-${d}`);
        if (st === "PRESENT") h += 1;
        if (st === "LATE") t += 1;
        if (st === "ABSENT") a += 1;
        return st ? CODE_MAP[st].label : "-";
      });
      return [`"${emp.name}"`, emp.employeeCode ?? "-", ...cells, h, t, a].join(",");
    });

    const csv = [header.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `matriks-absensi-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Matriks Kehadiran Bulanan (1–{daysInMonth})
          </h3>
          <p className="text-xs text-slate-500">
            Legenda: H = Hadir, T = Telat, I = Izin/Cuti, S = Setengah Hari, A = Alfa
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
          />
          {branches.length > 1 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
            >
              <option value="ALL">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} - {b.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={exportMatrixCsv}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Export Matriks
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left font-semibold">
                Karyawan
              </th>
              {Array.from({ length: daysInMonth }, (_, i) => (
                <th key={i + 1} className="min-w-7 px-1.5 py-2 text-center font-medium">
                  {i + 1}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredEmployees.map((emp) => (
              <tr key={emp.id} className="hover:bg-slate-50/70">
                <td className="sticky left-0 bg-white px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                  {emp.name}
                </td>
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const st = cellMap.get(`${emp.id}-${i + 1}`);
                  const meta = st ? CODE_MAP[st] : null;
                  return (
                    <td key={i + 1} className="px-1 py-1.5 text-center">
                      {meta ? (
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded font-bold ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
