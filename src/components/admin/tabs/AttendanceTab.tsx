"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Edit3, Trash2, X } from "lucide-react";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import { useAppDialog } from "@/components/AppDialogProvider";
import type { AttendanceRow, BranchRow, EmployeeRow } from "../types";

interface AttendanceTabProps {
  attendances: AttendanceRow[];
  setAttendances: React.Dispatch<React.SetStateAction<AttendanceRow[]>>;
  branches: BranchRow[];
  employees: EmployeeRow[];
  canOverrideAttendance: boolean;
  showCreateModal: boolean;
  setShowCreateModal: (v: boolean) => void;
  showImportModal: boolean;
  setShowImportModal: (v: boolean) => void;
}

export function AttendanceTab({
  attendances,
  setAttendances,
  branches,
  employees,
  canOverrideAttendance,
  showCreateModal,
  setShowCreateModal,
  showImportModal,
  setShowImportModal,
}: AttendanceTabProps) {
  const router = useRouter();
  const { confirm } = useAppDialog();
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(10);

  const { pageItems: paginatedAttendances, safePage } = useMemo(
    () => paginateItems(attendances, page, pageSize),
    [attendances, page, pageSize],
  );

  const [attForm, setAttForm] = useState({
    userId: employees[0]?.id ?? "",
    branchId: employees[0]?.branchId ?? branches[0]?.id ?? "",
    date: new Date().toISOString().slice(0, 10),
    clockInTime: "08:00",
    clockOutTime: "17:00",
    status: "PRESENT" as AttendanceRow["status"],
    lateMinutes: 0,
    notes: "",
  });

  const [overrideTarget, setOverrideTarget] = useState<AttendanceRow | null>(
    null
  );
  const [overrideStatus, setOverrideStatus] =
    useState<AttendanceRow["status"]>("PRESENT");
  const [overrideLate, setOverrideLate] = useState<number>(0);
  const [overrideNotes, setOverrideNotes] = useState<string>("");

  const [selfieTarget, setSelfieTarget] = useState<AttendanceRow | null>(null);
  const [importCsvForm, setImportCsvForm] = useState({
    branchId: branches[0]?.id ?? "",
    csvText: "EMP-0004,2026-12-29,08:00,17:00,PRESENT",
  });
  const [importCsvMsg, setImportCsvMsg] = useState<string | null>(null);

  async function handleCreateAttendance(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...attForm,
          lateMinutes: Number(attForm.lateMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menambah absensi.");
        return;
      }
      const a = data.attendance;
      setAttendances((prev) => [
        {
          id: a.id,
          userId: a.userId,
          date: a.date,
          userName: a.user.name,
          employeeCode: a.user.employeeCode,
          branchId: a.branchId,
          branchCode: a.branch.code,
          branchName: a.branch.name,
          clockInAt: a.clockInAt,
          clockOutAt: a.clockOutAt,
          status: a.status,
          lateMinutes: a.lateMinutes,
          verificationMethod: a.verificationMethod,
          notes: a.notes,
        },
        ...prev,
      ]);
      setShowCreateModal(false);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!overrideTarget) return;
    setModalError(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/attendance/override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attendanceId: overrideTarget.id,
          status: overrideStatus,
          lateMinutes: Number(overrideLate),
          notes: overrideNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menyimpan override.");
        return;
      }
      setAttendances((prev) =>
        prev.map((row) =>
          row.id === overrideTarget.id
            ? {
                ...row,
                status: overrideStatus,
                lateMinutes: Number(overrideLate),
                notes: overrideNotes,
                verificationMethod: "MANUAL_OVERRIDE",
              }
            : row
        )
      );
      setOverrideTarget(null);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteAttendance(id: string) {
    const ok = await confirm({
      title: "Hapus Catatan Absensi",
      message: "Catatan absensi yang dihapus tidak dapat dikembalikan. Lanjutkan?",
      confirmLabel: "Ya, Hapus",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/attendance/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setAttendances((prev) => prev.filter((a) => a.id !== id));
      router.refresh();
    }
  }

  async function handleImportCsv(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setImportCsvMsg(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/attendance/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(importCsvForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal import CSV.");
        return;
      }
      setImportCsvMsg(
        `Berhasil mengimpor ${data.importedCount} baris.${
          data.errors?.length ? ` (${data.errors.length} baris dilewati)` : ""
        }`
      );
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-center text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3">Tanggal</th>
                <th className="px-5 py-3">Karyawan</th>
                <th className="px-5 py-3">Cabang</th>
                <th className="px-5 py-3">Clock In / Out</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Metode</th>
                {canOverrideAttendance && (
                  <th className="px-5 py-3">Aksi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedAttendances.length === 0 ? (
                <tr>
                  <td
                    colSpan={canOverrideAttendance ? 7 : 6}
                    className="px-5 py-10 text-center text-slate-500"
                  >
                    Belum ada data absensi.
                  </td>
                </tr>
              ) : (
                paginatedAttendances.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3 font-mono tabular-nums text-slate-600">
                    {row.date.slice(0, 10)}
                  </td>
                  <td className="px-5 py-3">
                    <div className="font-semibold text-slate-900">
                      {row.userName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {row.employeeCode ?? "-"}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                      {row.branchCode}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums text-slate-700">
                    {row.clockInAt
                      ? new Date(row.clockInAt).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}{" "}
                    /{" "}
                    {row.clockOutAt
                      ? new Date(row.clockOutAt).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        row.status === "LATE"
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : row.status === "ABSENT"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                      }`}
                    >
                      {row.status === "LATE"
                        ? `LATE (${row.lateMinutes}m)`
                        : row.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-mono text-[11px] text-slate-500">
                    {row.verificationMethod}
                  </td>
                  {canOverrideAttendance && (
                    <td className="px-5 py-3 space-x-1.5 whitespace-nowrap">
                      {(row.hasClockInSelfie || row.hasClockOutSelfie) && (
                        <button
                          type="button"
                          onClick={() => setSelfieTarget(row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:border-blue-300 hover:bg-blue-50 cursor-pointer"
                        >
                          <Camera className="h-3 w-3" />
                          Selfie
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideTarget(row);
                          setOverrideStatus(row.status);
                          setOverrideLate(row.lateMinutes);
                          setOverrideNotes(row.notes ?? "");
                          setModalError(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAttendance(row.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 hover:border-rose-200 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
            </tbody>
          </table>
        </div>
        <TablePagination
          totalItems={attendances.length}
          pageSize={pageSize}
          currentPage={safePage}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* MODAL: INPUT ABSENSI MANUAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Input Absensi Manual
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            <form onSubmit={handleCreateAttendance} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Karyawan
                </label>
                <select
                  value={attForm.userId}
                  onChange={(e) => {
                    const nextUserId = e.target.value;
                    const emp = employees.find((item) => item.id === nextUserId);
                    setAttForm((prev) => ({
                      ...prev,
                      userId: nextUserId,
                      branchId: emp?.branchId ?? prev.branchId,
                    }));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cabang
                  </label>
                  <select
                    value={attForm.branchId}
                    onChange={(e) =>
                      setAttForm({ ...attForm, branchId: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={attForm.date}
                    onChange={(e) =>
                      setAttForm({ ...attForm, date: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Clock In
                  </label>
                  <input
                    type="time"
                    value={attForm.clockInTime}
                    onChange={(e) =>
                      setAttForm({ ...attForm, clockInTime: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Clock Out
                  </label>
                  <input
                    type="time"
                    value={attForm.clockOutTime}
                    onChange={(e) =>
                      setAttForm({ ...attForm, clockOutTime: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={attForm.status}
                    onChange={(e) =>
                      setAttForm({
                        ...attForm,
                        status: e.target.value as AttendanceRow["status"],
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="PRESENT">PRESENT</option>
                    <option value="LATE">LATE</option>
                    <option value="HALF_DAY">HALF_DAY</option>
                    <option value="LEAVE">LEAVE</option>
                    <option value="ABSENT">ABSENT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telat (menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={attForm.lateMinutes}
                    onChange={(e) =>
                      setAttForm({
                        ...attForm,
                        lateMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={attForm.notes}
                  onChange={(e) =>
                    setAttForm({ ...attForm, notes: e.target.value })
                  }
                  placeholder="Contoh: Input manual mesin fingerprint"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Absensi"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: OVERRIDE ABSENSI */}
      {overrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Edit Absensi — {overrideTarget.userName}
              </h3>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            <form onSubmit={handleSaveOverride} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status Kehadiran
                </label>
                <select
                  value={overrideStatus}
                  onChange={(e) =>
                    setOverrideStatus(e.target.value as AttendanceRow["status"])
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="LATE">LATE</option>
                  <option value="HALF_DAY">HALF_DAY</option>
                  <option value="LEAVE">LEAVE</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Menit Terlambat
                </label>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={overrideLate}
                  onChange={(e) => setOverrideLate(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alasan Override
                </label>
                <textarea
                  required
                  minLength={3}
                  rows={3}
                  value={overrideNotes}
                  onChange={(e) => setOverrideNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SELFIE VIEWER */}
      {selfieTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Foto Selfie Absensi — {selfieTarget.userName}
              </h3>
              <button
                type="button"
                onClick={() => setSelfieTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1.5">
                  Clock In
                </div>
                {selfieTarget.hasClockInSelfie ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/admin/attendance/${selfieTarget.id}/selfie?type=in`}
                    alt="Selfie Clock In"
                    className="w-full h-52 rounded-xl object-cover border border-slate-200"
                  />
                ) : (
                  <div className="h-52 rounded-xl border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto
                  </div>
                )}
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-1.5">
                  Clock Out
                </div>
                {selfieTarget.hasClockOutSelfie ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/admin/attendance/${selfieTarget.id}/selfie?type=out`}
                    alt="Selfie Clock Out"
                    className="w-full h-52 rounded-xl object-cover border border-slate-200"
                  />
                ) : (
                  <div className="h-52 rounded-xl border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                    Belum clock out
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: IMPORT CSV */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Import CSV Absensi / Fingerprint
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {modalError && (
              <p className="rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
                {modalError}
              </p>
            )}
            {importCsvMsg && (
              <p className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-700">
                {importCsvMsg}
              </p>
            )}
            <form onSubmit={handleImportCsv} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cabang Tujuan
                </label>
                <select
                  value={importCsvForm.branchId}
                  onChange={(e) =>
                    setImportCsvForm({
                      ...importCsvForm,
                      branchId: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Data CSV (employeeCode,YYYY-MM-DD,HH:mm,HH:mm,STATUS)
                </label>
                <textarea
                  required
                  rows={5}
                  value={importCsvForm.csvText}
                  onChange={(e) =>
                    setImportCsvForm({
                      ...importCsvForm,
                      csvText: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-[11px]"
                />
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Mengimpor..." : "Import Sekarang"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
