"use client";

import { useMemo, useState } from "react";
import { Activity, Building2, Clock, SlidersHorizontal, Users } from "lucide-react";
import type { AttendanceRow, BranchRow, EmployeeRow } from "../types";

interface DashboardTabProps {
  attendances: AttendanceRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
}

export function DashboardTab({
  attendances,
  employees,
  branches,
}: DashboardTabProps) {
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [periodDays, setPeriodDays] = useState<"7" | "30" | "ALL">("30");
  const [referenceTime] = useState(() => Date.now());

  const filteredAttendances = useMemo(() => {
    const cutoff =
      periodDays === "ALL"
        ? null
        : new Date(referenceTime - Number(periodDays) * 86400000)
            .toISOString()
            .slice(0, 10);

    return attendances.filter((a) => {
      if (branchFilter !== "ALL" && a.branchId !== branchFilter) return false;
      if (cutoff && a.date.slice(0, 10) < cutoff) return false;
      return true;
    });
  }, [attendances, branchFilter, periodDays, referenceTime]);

  const kpi = useMemo(() => {
    const present = filteredAttendances.filter((a) => a.status === "PRESENT").length;
    const late = filteredAttendances.filter((a) => a.status === "LATE").length;
    const leave = filteredAttendances.filter(
      (a) => a.status === "LEAVE" || a.status === "HALF_DAY"
    ).length;
    const absent = filteredAttendances.filter((a) => a.status === "ABSENT").length;

    return {
      totalEmployees: employees.filter(
        (e) => e.isActive && (branchFilter === "ALL" || e.branchId === branchFilter)
      ).length,
      present,
      late,
      leave,
      absent,
      branchesCount:
        branchFilter === "ALL" ? branches.filter((b) => b.isActive).length : 1,
    };
  }, [filteredAttendances, employees, branches, branchFilter]);

  const dailyChartData = useMemo(() => {
    const days: Array<{
      dateStr: string;
      label: string;
      present: number;
      late: number;
      leave: number;
      absent: number;
    }> = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat("id-ID", {
        weekday: "short",
        day: "numeric",
      }).format(d);

      const dayRows = filteredAttendances.filter(
        (a) => a.date.slice(0, 10) === dateStr
      );

      days.push({
        dateStr,
        label,
        present: dayRows.filter((a) => a.status === "PRESENT").length,
        late: dayRows.filter((a) => a.status === "LATE").length,
        leave: dayRows.filter(
          (a) => a.status === "LEAVE" || a.status === "HALF_DAY"
        ).length,
        absent: dayRows.filter((a) => a.status === "ABSENT").length,
      });
    }

    const maxTotal = Math.max(
      1,
      ...days.map((d) => d.present + d.late + d.leave + d.absent)
    );
    return { days, maxTotal };
  }, [filteredAttendances]);

  const totalAll = kpi.present + kpi.late + kpi.leave + kpi.absent;
  const segments = [
    {
      label: "Masuk (Tepat Waktu)",
      value: kpi.present,
      color: "#10B981",
      badge: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Telat",
      value: kpi.late,
      color: "#FBBF24",
      badge: "bg-amber-50 text-amber-700",
    },
    {
      label: "Izin / Cuti",
      value: kpi.leave,
      color: "#3B82F6",
      badge: "bg-blue-50 text-blue-700",
    },
    {
      label: "Alfa",
      value: kpi.absent,
      color: "#F43F5E",
      badge: "bg-rose-50 text-rose-700",
    },
  ];

  const r = 42;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
          <span>Ringkasan &amp; Filter Analitik</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {branches.length > 1 && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-none"
            >
              <option value="ALL">Semua Cabang</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} - {b.name}
                </option>
              ))}
            </select>
          )}
          <select
            value={periodDays}
            onChange={(e) => setPeriodDays(e.target.value as "7" | "30" | "ALL")}
            className="rounded-xl border border-slate-200/90 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-slate-400 focus:outline-none"
          >
            <option value="7">7 Hari Terakhir</option>
            <option value="30">30 Hari Terakhir</option>
            <option value="ALL">Semua Data</option>
          </select>
        </div>
      </div>

      {/* 4 KPI Cards - hanya tampil di Dashboard */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_20px_-8px_rgba(15,23,42,0.05)] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Karyawan Aktif
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              {kpi.totalEmployees}
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <Users className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_20px_-8px_rgba(15,23,42,0.05)] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Tepat Waktu
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-600 tabular-nums">
              {kpi.present}
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Activity className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_20px_-8px_rgba(15,23,42,0.05)] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Terlambat
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-amber-600 tabular-nums">
              {kpi.late}
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Clock className="h-5 w-5" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_20px_-8px_rgba(15,23,42,0.05)] flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cabang Aktif
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              {kpi.branchesCount}
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Building2 className="h-5 w-5" />
          </div>
        </div>
      </section>

      {/* Grafik Kehadiran */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Grafik Kehadiran 7 Hari Terakhir
              </h2>
              <p className="text-xs text-slate-500">
                Distribusi harian karyawan masuk, telat, izin, dan alfa
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                Masuk
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
                Telat
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-500" />
                Izin
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
                Alfa
              </span>
            </div>
          </div>

          <div className="h-56 pt-4 flex items-end justify-between gap-2 sm:gap-4 border-b border-slate-200 pb-2">
            {dailyChartData.days.map((d) => {
              const total = d.present + d.late + d.leave + d.absent;
              const barHeightPct = Math.round(
                (total / dailyChartData.maxTotal) * 100
              );
              return (
                <div
                  key={d.dateStr}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group"
                >
                  <div className="text-[10px] font-mono text-slate-500 opacity-0 group-hover:opacity-100 transition tabular-nums">
                    {total}
                  </div>
                  <div
                    className="w-full max-w-[38px] rounded-t-lg overflow-hidden bg-slate-100 flex flex-col-reverse transition-all"
                    style={{
                      height: `${Math.max(total > 0 ? 12 : 4, barHeightPct)}%`,
                    }}
                    title={`${d.label}: Masuk ${d.present}, Telat ${d.late}, Izin ${d.leave}, Alfa ${d.absent}`}
                  >
                    {total > 0 ? (
                      <>
                        {d.present > 0 && (
                          <div
                            className="w-full bg-emerald-500"
                            style={{ height: `${(d.present / total) * 100}%` }}
                          />
                        )}
                        {d.late > 0 && (
                          <div
                            className="w-full bg-amber-400"
                            style={{ height: `${(d.late / total) * 100}%` }}
                          />
                        )}
                        {d.leave > 0 && (
                          <div
                            className="w-full bg-blue-500"
                            style={{ height: `${(d.leave / total) * 100}%` }}
                          />
                        )}
                        {d.absent > 0 && (
                          <div
                            className="w-full bg-rose-500"
                            style={{ height: `${(d.absent / total) * 100}%` }}
                          />
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full bg-slate-100" />
                    )}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500 whitespace-nowrap">
                    {d.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)] flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Ringkasan Status Kehadiran
            </h2>
            <p className="text-xs text-slate-500">
              Total {totalAll} catatan absensi
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg className="h-32 w-32 -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={r}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="12"
                />
                {totalAll > 0 &&
                  segments.map((seg) => {
                    const dash = (seg.value / totalAll) * c;
                    const offset = -cumulative;
                    cumulative += dash;
                    if (seg.value === 0) return null;
                    return (
                      <circle
                        key={seg.label}
                        cx="50"
                        cy="50"
                        r={r}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="12"
                        strokeDasharray={`${dash} ${c}`}
                        strokeDashoffset={offset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-slate-900 tabular-nums">
                  {totalAll}
                </span>
                <span className="text-[10px] text-slate-400">Total</span>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs">
              {segments.map((seg) => {
                const pct =
                  totalAll > 0 ? Math.round((seg.value / totalAll) * 100) : 0;
                return (
                  <div
                    key={seg.label}
                    className="flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2 text-slate-700">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      {seg.label}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${seg.badge}`}
                    >
                      {seg.value} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
