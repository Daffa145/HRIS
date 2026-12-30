"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  ClipboardEdit,
  Clock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import type { BranchRow, CorrectionRow, EmployeeRow, LeaveRow, OvertimeRow } from "../types";

interface RequestsTabProps {
  leaves: LeaveRow[];
  overtimes: OvertimeRow[];
  corrections?: CorrectionRow[];
  employees: EmployeeRow[];
  branches: BranchRow[];
  canApproveFinal: boolean;
  onLeavesChange: React.Dispatch<React.SetStateAction<LeaveRow[]>>;
  onOvertimesChange: React.Dispatch<React.SetStateAction<OvertimeRow[]>>;
  onCorrectionsChange?: React.Dispatch<React.SetStateAction<CorrectionRow[]>>;
  onFeedback: (type: "success" | "error", text: string) => void;
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Menunggu",
  APPROVED_SPV: "Disetujui Atasan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700 ring-1 ring-amber-600/20",
  APPROVED_SPV: "bg-sky-50 text-sky-700 ring-1 ring-sky-600/20",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20",
  REJECTED: "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20",
};

export function RequestsTab({
  leaves,
  overtimes,
  corrections = [],
  employees,
  branches,
  canApproveFinal,
  onLeavesChange,
  onOvertimesChange,
  onCorrectionsChange,
  onFeedback,
}: RequestsTabProps) {
  const [subTab, setSubTab] = useState<"LEAVE" | "OVERTIME" | "CORRECTION">("LEAVE");
  const [reqPage, setReqPage] = useState(1);
  const [reqPageSize, setReqPageSize] = useState<PageSizeOption>(10);

  const { pageItems: paginatedLeaves, safePage: safeLeavePage } = useMemo(
    () => paginateItems(leaves, reqPage, reqPageSize),
    [leaves, reqPage, reqPageSize],
  );
  const { pageItems: paginatedOvertimes, safePage: safeOtPage } = useMemo(
    () => paginateItems(overtimes, reqPage, reqPageSize),
    [overtimes, reqPage, reqPageSize],
  );
  const { pageItems: paginatedCorrections, safePage: safeCorrPage } = useMemo(
    () => paginateItems(corrections, reqPage, reqPageSize),
    [corrections, reqPage, reqPageSize],
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [kind, setKind] = useState<"LEAVE" | "OVERTIME">("LEAVE");
  const [saving, setSaving] = useState(false);

  const [userId, setUserId] = useState(employees[0]?.id ?? "");
  const [branchId, setBranchId] = useState(
    employees[0]?.branchId ?? branches[0]?.id ?? "",
  );

  function handleSelectEmployee(nextUserId: string) {
    setUserId(nextUserId);
    const emp = employees.find((item) => item.id === nextUserId);
    if (emp?.branchId) {
      setBranchId(emp.branchId);
    }
  }
  const [leaveType, setLeaveType] = useState<"ANNUAL" | "SICK" | "PERMIT" | "UNPAID">("ANNUAL");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [otDate, setOtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("17:30");
  const [endTime, setEndTime] = useState("19:30");
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [reason, setReason] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload =
        kind === "LEAVE"
          ? { kind: "LEAVE", userId, branchId, type: leaveType, startDate, endDate, reason }
          : {
              kind: "OVERTIME",
              userId,
              branchId,
              date: otDate,
              startTime,
              endTime,
              durationMinutes: Number(durationMinutes),
              reason,
            };

      const res = await fetch("/api/admin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan pengajuan");

      if (kind === "LEAVE" && json.leave) {
        onLeavesChange((prev) => [json.leave, ...prev]);
        setSubTab("LEAVE");
      } else if (kind === "OVERTIME" && json.overtime) {
        onOvertimesChange((prev) => [json.overtime, ...prev]);
        setSubTab("OVERTIME");
      }

      onFeedback("success", "Pengajuan berhasil dibuat.");
      setReason("");
      setModalOpen(false);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatus(
    id: string,
    targetKind: "LEAVE" | "OVERTIME",
    status: "APPROVED_SPV" | "APPROVED" | "REJECTED",
  ) {
    try {
      const res = await fetch(`/api/admin/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: targetKind, status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memperbarui status");

      if (targetKind === "LEAVE") {
        onLeavesChange((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
      } else {
        onOvertimesChange((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
      }
      onFeedback("success", `Status pengajuan diubah menjadi ${status}.`);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal memperbarui status");
    }
  }

  async function handleCorrectionStatus(
    id: string,
    status: "APPROVED" | "REJECTED",
  ) {
    try {
      const res = await fetch(`/api/admin/corrections/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memproses koreksi");
      onCorrectionsChange?.((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status } : c)),
      );
      onFeedback("success", `Koreksi absen ${status === "APPROVED" ? "disetujui" : "ditolak"}.`);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal memproses koreksi");
    }
  }

  async function handleDelete(id: string, targetKind: "LEAVE" | "OVERTIME") {
    try {
      const res = await fetch(`/api/admin/requests/${id}?kind=${targetKind}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menghapus pengajuan");

      if (targetKind === "LEAVE") {
        onLeavesChange((prev) => prev.filter((item) => item.id !== id));
      } else {
        onOvertimesChange((prev) => prev.filter((item) => item.id !== id));
      }
      onFeedback("success", "Pengajuan berhasil dihapus.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menghapus pengajuan");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1">
          <button
            type="button"
            onClick={() => setSubTab("LEAVE")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "LEAVE"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Cuti &amp; Izin
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === "LEAVE" ? "bg-white/15 text-white" : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {leaves.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("OVERTIME")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "OVERTIME"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Lembur
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === "OVERTIME"
                  ? "bg-white/15 text-white"
                  : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {overtimes.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab("CORRECTION")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              subTab === "CORRECTION"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:bg-white/80 hover:text-slate-900"
            }`}
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            Koreksi Absen
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                subTab === "CORRECTION"
                  ? "bg-white/15 text-white"
                  : "bg-slate-200/80 text-slate-600"
              }`}
            >
              {corrections.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setKind(subTab === "OVERTIME" ? "OVERTIME" : "LEAVE");
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Buat Pengajuan
        </button>
      </div>

      {subTab === "LEAVE" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-center text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Karyawan</th>
                  <th className="px-5 py-3">Cabang</th>
                  <th className="px-5 py-3">Tipe &amp; Tanggal</th>
                  <th className="px-5 py-3">Alasan</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedLeaves.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Belum ada pengajuan cuti atau izin.
                    </td>
                  </tr>
                ) : (
                  paginatedLeaves.map((leave) => (
                    <tr key={leave.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-medium text-slate-900">{leave.userName}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{leave.branchCode}</td>
                      <td className="px-5 py-3.5">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                          {leave.type}
                        </span>
                        <div className="mt-1 text-xs text-slate-500">
                          {leave.startDate} s/d {leave.endDate}
                        </div>
                      </td>
                      <td className="max-w-xs px-5 py-3.5 text-xs text-slate-600">{leave.reason}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[leave.status] ?? "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {STATUS_LABEL[leave.status] ?? leave.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          {leave.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleStatus(leave.id, "LEAVE", "APPROVED_SPV")}
                              className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                            >
                              Acc Atasan
                            </button>
                          )}
                          {canApproveFinal &&
                            (leave.status === "PENDING" || leave.status === "APPROVED_SPV") && (
                              <button
                                type="button"
                                onClick={() => handleStatus(leave.id, "LEAVE", "APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" /> Setujui
                              </button>
                            )}
                          {leave.status !== "REJECTED" && leave.status !== "APPROVED" && (
                            <button
                              type="button"
                              onClick={() => handleStatus(leave.id, "LEAVE", "REJECTED")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <X className="h-3 w-3" /> Tolak
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(leave.id, "LEAVE")}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Hapus pengajuan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={leaves.length}
            pageSize={reqPageSize}
            currentPage={safeLeavePage}
            onPageChange={setReqPage}
            onPageSizeChange={setReqPageSize}
          />
        </div>
      ) : subTab === "OVERTIME" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-center text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Karyawan</th>
                  <th className="px-5 py-3">Cabang</th>
                  <th className="px-5 py-3">Jadwal Lembur</th>
                  <th className="px-5 py-3">Alasan</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedOvertimes.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Belum ada pengajuan lembur.
                    </td>
                  </tr>
                ) : (
                  paginatedOvertimes.map((ot) => (
                    <tr key={ot.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-medium text-slate-900">{ot.userName}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{ot.branchCode}</td>
                      <td className="px-5 py-3.5">
                        <div className="text-xs font-semibold text-slate-800">{ot.date}</div>
                        <div className="text-xs text-slate-500">
                          {ot.startTime} - {ot.endTime} ({ot.durationMinutes} mnt)
                        </div>
                      </td>
                      <td className="max-w-xs px-5 py-3.5 text-xs text-slate-600">{ot.reason}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[ot.status] ?? "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {STATUS_LABEL[ot.status] ?? ot.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          {ot.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleStatus(ot.id, "OVERTIME", "APPROVED_SPV")}
                              className="rounded-lg bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                            >
                              Acc Atasan
                            </button>
                          )}
                          {canApproveFinal &&
                            (ot.status === "PENDING" || ot.status === "APPROVED_SPV") && (
                              <button
                                type="button"
                                onClick={() => handleStatus(ot.id, "OVERTIME", "APPROVED")}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                <Check className="h-3 w-3" /> Setujui
                              </button>
                            )}
                          {ot.status !== "REJECTED" && ot.status !== "APPROVED" && (
                            <button
                              type="button"
                              onClick={() => handleStatus(ot.id, "OVERTIME", "REJECTED")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <X className="h-3 w-3" /> Tolak
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(ot.id, "OVERTIME")}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Hapus pengajuan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={overtimes.length}
            pageSize={reqPageSize}
            currentPage={safeOtPage}
            onPageChange={setReqPage}
            onPageSizeChange={setReqPageSize}
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-center text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Karyawan</th>
                  <th className="px-5 py-3">Cabang</th>
                  <th className="px-5 py-3">Tanggal &amp; Jam</th>
                  <th className="px-5 py-3">Alasan</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedCorrections.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Belum ada pengajuan koreksi absen.
                    </td>
                  </tr>
                ) : (
                  paginatedCorrections.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3.5 font-medium text-slate-900">{c.userName}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{c.branchCode}</td>
                      <td className="px-5 py-3.5 text-xs">
                        <div className="font-semibold text-slate-800">{c.date}</div>
                        <div className="text-slate-500">
                          {c.requestedClockIn || "--:--"} - {c.requestedClockOut || "--:--"}
                        </div>
                      </td>
                      <td className="max-w-xs px-5 py-3.5 text-xs text-slate-600">{c.reason}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            STATUS_BADGE[c.status] ?? "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {STATUS_LABEL[c.status] ?? c.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {c.status === "PENDING" && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCorrectionStatus(c.id, "APPROVED")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <Check className="h-3 w-3" /> Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCorrectionStatus(c.id, "REJECTED")}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <X className="h-3 w-3" /> Tolak
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <TablePagination
            totalItems={corrections.length}
            pageSize={reqPageSize}
            currentPage={safeCorrPage}
            onPageChange={setReqPage}
            onPageSizeChange={setReqPageSize}
          />
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">Buat Pengajuan Baru</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setKind("LEAVE")}
                  className={`rounded-xl py-2 text-xs font-semibold ${
                    kind === "LEAVE" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Cuti / Izin
                </button>
                <button
                  type="button"
                  onClick={() => setKind("OVERTIME")}
                  className={`rounded-xl py-2 text-xs font-semibold ${
                    kind === "OVERTIME" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  Lembur
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Karyawan</label>
                  <select
                    value={userId}
                    onChange={(e) => handleSelectEmployee(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Cabang</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} - {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {kind === "LEAVE" ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Jenis Cuti</label>
                    <select
                      value={leaveType}
                      onChange={(e) =>
                        setLeaveType(e.target.value as "ANNUAL" | "SICK" | "PERMIT" | "UNPAID")
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      <option value="ANNUAL">ANNUAL (Cuti Tahunan)</option>
                      <option value="SICK">SICK (Sakit)</option>
                      <option value="PERMIT">PERMIT (Izin)</option>
                      <option value="UNPAID">UNPAID (Tanpa Gaji)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Mulai</label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Selesai</label>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(e) => setEndDate(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Tanggal</label>
                      <input
                        type="date"
                        value={otDate}
                        onChange={(e) => setOtDate(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Durasi (menit)
                      </label>
                      <input
                        type="number"
                        min={15}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Jam Mulai</label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Jam Selesai</label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => setEndTime(e.target.value)}
                        required
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Alasan</label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  required
                  placeholder="Tuliskan keterangan pengajuan..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Pengajuan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
