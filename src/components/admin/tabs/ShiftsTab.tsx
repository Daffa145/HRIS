"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, Search, Trash2, X } from "lucide-react";
import { TablePagination, paginateItems, type PageSizeOption } from "../TablePagination";
import { useAppDialog } from "@/components/AppDialogProvider";
import type { BranchRow, EmployeeRow, ScheduleRow, ShiftRow } from "../types";

interface ShiftsTabProps {
  shifts: ShiftRow[];
  setShifts: React.Dispatch<React.SetStateAction<ShiftRow[]>>;
  schedules: ScheduleRow[];
  setSchedules: React.Dispatch<React.SetStateAction<ScheduleRow[]>>;
  branches: BranchRow[];
  employees: EmployeeRow[];
  canManageShifts: boolean;
  subTab: "master" | "schedules";
  setSubTab: (t: "master" | "schedules") => void;
  showShiftModal: boolean;
  setShowShiftModal: (v: boolean) => void;
  editShiftId: string | null;
  setEditShiftId: (id: string | null) => void;
  showScheduleModal: boolean;
  setShowScheduleModal: (v: boolean) => void;
}

export function ShiftsTab({
  shifts,
  setShifts,
  schedules,
  setSchedules,
  branches,
  employees,
  canManageShifts,
  subTab,
  setSubTab,
  showShiftModal,
  setShowShiftModal,
  editShiftId,
  setEditShiftId,
  showScheduleModal,
  setShowScheduleModal,
}: ShiftsTabProps) {
  const router = useRouter();
  const { confirm } = useAppDialog();
  const [modalError, setModalError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [scheduleSearch, setScheduleSearch] = useState("");
  const [schedulePageSize, setSchedulePageSize] = useState<PageSizeOption>(5);
  const [schedulePage, setSchedulePage] = useState(1);
  const [shiftPageSize, setShiftPageSize] = useState<PageSizeOption>(5);
  const [shiftPage, setShiftPage] = useState(1);

  const filteredSchedules = useMemo(() => {
    const q = scheduleSearch.trim().toLowerCase();
    if (!q) return schedules;
    return schedules.filter(
      (sc) =>
        sc.userName.toLowerCase().includes(q) ||
        sc.branchCode.toLowerCase().includes(q) ||
        sc.shiftName.toLowerCase().includes(q) ||
        sc.date.toLowerCase().includes(q),
    );
  }, [schedules, scheduleSearch]);

  const { pageItems: paginatedShifts, safePage: safeShiftPage } = useMemo(
    () => paginateItems(shifts, shiftPage, shiftPageSize),
    [shifts, shiftPage, shiftPageSize],
  );

  const { pageItems: paginatedSchedules, safePage: safeSchedulePage } = useMemo(
    () => paginateItems(filteredSchedules, schedulePage, schedulePageSize),
    [filteredSchedules, schedulePage, schedulePageSize],
  );

  const [shiftForm, setShiftForm] = useState({
    branchId: branches[0]?.id ?? "",
    name: "",
    startTime: "08:00",
    endTime: "16:00",
    graceMinutes: 15,
    isOvernight: false,
    isActive: true,
  });

  const [scheduleForm, setScheduleForm] = useState({
    userId: employees[0]?.id ?? "",
    shiftId:
      shifts.find((s) => s.branchId === employees[0]?.branchId)?.id ??
      shifts[0]?.id ??
      "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
  });

  function openEditShift(s: ShiftRow) {
    setEditShiftId(s.id);
    setShiftForm({
      branchId: s.branchId,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      graceMinutes: s.graceMinutes,
      isOvernight: s.isOvernight,
      isActive: s.isActive,
    });
    setModalError(null);
    setShowShiftModal(true);
  }

  async function handleSaveShift(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setIsSaving(true);
    try {
      const url = editShiftId
        ? `/api/admin/shifts/${editShiftId}`
        : "/api/admin/shifts";
      const method = editShiftId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...shiftForm,
          graceMinutes: Number(shiftForm.graceMinutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menyimpan shift.");
        return;
      }
      const s = data.shift;
      const mapped: ShiftRow = {
        id: s.id,
        branchId: s.branchId,
        branchCode: s.branch.code,
        branchName: s.branch.name,
        name: s.name,
        startTime: s.startTime,
        endTime: s.endTime,
        graceMinutes: s.graceMinutes,
        isOvernight: s.isOvernight,
        isActive: s.isActive,
      };
      if (editShiftId) {
        setShifts((prev) =>
          prev.map((item) => (item.id === editShiftId ? mapped : item))
        );
      } else {
        setShifts((prev) => [...prev, mapped]);
      }
      setShowShiftModal(false);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteShift(s: ShiftRow) {
    const ok = await confirm({
      title: "Hapus Shift Kerja",
      message: `Yakin ingin menghapus shift "${s.name}"?`,
      confirmLabel: "Ya, Hapus",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/shifts/${s.id}`, { method: "DELETE" });
    if (res.ok) {
      setShifts((prev) => prev.filter((item) => item.id !== s.id));
      router.refresh();
    }
  }

  async function handleAssignSchedule(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/admin/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scheduleForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? "Gagal menyimpan jadwal shift.");
        return;
      }
      const mapped: ScheduleRow[] = (data.schedules || []).map(
        (sc: {
          id: string;
          date: string;
          user: { id: string; name: string };
          shift: {
            id: string;
            name: string;
            startTime: string;
            endTime: string;
            branch: { code: string };
          };
        }) => ({
          id: sc.id,
          date: sc.date.slice(0, 10),
          userId: sc.user.id,
          userName: sc.user.name,
          shiftId: sc.shift.id,
          shiftName: sc.shift.name,
          startTime: sc.shift.startTime,
          endTime: sc.shift.endTime,
          branchCode: sc.shift.branch.code,
        })
      );
      setSchedules((prev) => [...mapped, ...prev]);
      setShowScheduleModal(false);
      router.refresh();
    } catch {
      setModalError("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteSchedule(id: string) {
    const ok = await confirm({
      title: "Hapus Jadwal Karyawan",
      message: "Hapus jadwal shift karyawan ini dari daftar?",
      confirmLabel: "Ya, Hapus",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/schedules?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSchedules((prev) => prev.filter((s) => s.id !== id));
    }
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubTab("master")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                subTab === "master"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Master Shift ({shifts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab("schedules")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                subTab === "schedules"
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Jadwal Karyawan ({schedules.length})
            </button>
          </div>

          {subTab === "schedules" && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={scheduleSearch}
                onChange={(e) => {
                  setScheduleSearch(e.target.value);
                  setSchedulePage(1);
                }}
                placeholder="Cari karyawan, cabang, shift, tanggal..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          )}
        </div>

        {subTab === "master" ? (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-center text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-2.5">Cabang</th>
                    <th className="px-5 py-2.5">Nama Shift</th>
                    <th className="px-5 py-2.5">Jam Kerja</th>
                    <th className="px-5 py-2.5">Toleransi Telat</th>
                    {canManageShifts && (
                      <th className="px-5 py-2.5">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedShifts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageShifts ? 5 : 4}
                        className="px-5 py-10 text-center text-slate-500"
                      >
                        Belum ada jadwal shift.
                      </td>
                    </tr>
                  ) : (
                    paginatedShifts.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 font-mono text-slate-700">
                          {s.branchCode}
                        </td>
                        <td className="px-5 py-3 font-semibold text-slate-900">
                          {s.name}
                          {s.isOvernight && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                              Lintas Hari
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-700">
                          {s.startTime} — {s.endTime}
                        </td>
                        <td className="px-5 py-3 font-mono tabular-nums text-slate-600">
                          {s.graceMinutes} menit
                        </td>
                        {canManageShifts && (
                          <td className="px-5 py-3 space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditShift(s)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteShift(s)}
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
              totalItems={shifts.length}
              pageSize={shiftPageSize}
              currentPage={safeShiftPage}
              onPageChange={setShiftPage}
              onPageSizeChange={setShiftPageSize}
            />
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-center text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-center text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-2.5">Tanggal</th>
                    <th className="px-5 py-2.5">Karyawan</th>
                    <th className="px-5 py-2.5">Cabang</th>
                    <th className="px-5 py-2.5">Shift</th>
                    {canManageShifts && (
                      <th className="px-5 py-2.5">Aksi</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedSchedules.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManageShifts ? 5 : 4}
                        className="px-5 py-10 text-center text-slate-500"
                      >
                        {scheduleSearch.trim()
                          ? `Tidak ada jadwal yang cocok dengan "${scheduleSearch}".`
                          : "Belum ada penugasan jadwal shift karyawan."}
                      </td>
                    </tr>
                  ) : (
                    paginatedSchedules.map((sc) => (
                      <tr key={sc.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-2.5 font-mono tabular-nums text-slate-700">
                          {sc.date}
                        </td>
                        <td className="px-5 py-2.5 font-semibold text-slate-900">
                          {sc.userName}
                        </td>
                        <td className="px-5 py-2.5 font-mono text-slate-600">
                          {sc.branchCode}
                        </td>
                        <td className="px-5 py-2.5 text-slate-700">
                          {sc.shiftName} ({sc.startTime}–{sc.endTime})
                        </td>
                        {canManageShifts && (
                          <td className="px-5 py-2.5">
                            <button
                              type="button"
                              onClick={() => void handleDeleteSchedule(sc.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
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
              totalItems={filteredSchedules.length}
              pageSize={schedulePageSize}
              currentPage={safeSchedulePage}
              onPageChange={setSchedulePage}
              onPageSizeChange={setSchedulePageSize}
            />
          </div>
        )}
      </div>

      {/* MODAL: CREATE/EDIT SHIFT */}
      {showShiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editShiftId ? "Edit Shift" : "Tambah Shift Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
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
            <form onSubmit={handleSaveShift} className="space-y-3">
              {!editShiftId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cabang
                  </label>
                  <select
                    value={shiftForm.branchId}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, branchId: e.target.value })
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
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Shift
                </label>
                <input
                  type="text"
                  required
                  value={shiftForm.name}
                  onChange={(e) =>
                    setShiftForm({ ...shiftForm, name: e.target.value })
                  }
                  placeholder="Shift 3 (Malam)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Masuk
                  </label>
                  <input
                    type="time"
                    required
                    value={shiftForm.startTime}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, startTime: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pulang
                  </label>
                  <input
                    type="time"
                    required
                    value={shiftForm.endTime}
                    onChange={(e) =>
                      setShiftForm({ ...shiftForm, endTime: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Toleransi (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={shiftForm.graceMinutes}
                    onChange={(e) =>
                      setShiftForm({
                        ...shiftForm,
                        graceMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={shiftForm.isOvernight}
                  onChange={(e) =>
                    setShiftForm({
                      ...shiftForm,
                      isOvernight: e.target.checked,
                    })
                  }
                />
                Shift Lintas Hari (Overnight)
              </label>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Shift"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ATUR JADWAL SHIFT */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Atur Jadwal Shift Karyawan
              </h3>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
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
            <form onSubmit={handleAssignSchedule} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Karyawan
                </label>
                <select
                  value={scheduleForm.userId}
                  onChange={(e) => {
                    const nextUserId = e.target.value;
                    const emp = employees.find((item) => item.id === nextUserId);
                    const branchShift = emp?.branchId
                      ? shifts.find((s) => s.branchId === emp.branchId)
                      : undefined;
                    setScheduleForm((prev) => ({
                      ...prev,
                      userId: nextUserId,
                      shiftId: branchShift?.id ?? prev.shiftId,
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shift
                </label>
                <select
                  value={scheduleForm.shiftId}
                  onChange={(e) =>
                    setScheduleForm({
                      ...scheduleForm,
                      shiftId: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.branchCode}] {s.name} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.startDate}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        startDate: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.endDate}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        endDate: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
              >
                {isSaving ? "Menyimpan..." : "Simpan Jadwal"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
