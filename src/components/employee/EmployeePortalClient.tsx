"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calendar,
  CalendarRange,
  ClipboardList,
  Clock,
  KeyRound,
  LogOut,
  Plus,
  QrCode,
  Trash2,
  User,
} from "lucide-react";
import { NotificationBell } from "@/components/NotificationBell";
import { useAppDialog } from "@/components/AppDialogProvider";
import {
  EmployeeCorrectionsSection,
  EmployeePayslipsSection,
  EmployeeScheduleSection,
  type EmployeeCorrectionItem,
  type EmployeePayslipItem,
  type EmployeeScheduleItem,
} from "./EmployeeSelfServiceSections";

interface AttendanceItem {
  id: string;
  date: string;
  branchName: string;
  branchCode: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  status: string;
  lateMinutes: number;
}

interface LeaveItem {
  id: string;
  type: "ANNUAL" | "SICK" | "PERMIT" | "UNPAID";
  startDate: string;
  endDate: string;
  reason: string;
  status: string;
}

interface OvertimeItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason: string;
  status: string;
}

interface EmployeePortalClientProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    branchId: string | null;
    phone: string | null;
    position: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
  };
  systemName: string;
  leaveBalance?: {
    quota: number;
    usedDays: number;
    remainingDays: number;
  };
  attendances: AttendanceItem[];
  leaves: LeaveItem[];
  overtimes: OvertimeItem[];
  schedules: EmployeeScheduleItem[];
  corrections: EmployeeCorrectionItem[];
  payslips: EmployeePayslipItem[];
}

export function EmployeePortalClient({
  user,
  systemName,
  leaveBalance = { quota: 12, usedDays: 0, remainingDays: 12 },
  attendances,
  leaves: initialLeaves,
  overtimes: initialOvertimes,
  schedules,
  corrections,
  payslips,
}: EmployeePortalClientProps) {
  const router = useRouter();
  const { confirm } = useAppDialog();
  const [tab, setTab] = useState<
    "history" | "schedule" | "requests" | "payslips" | "profile"
  >("history");
  const [leaves, setLeaves] = useState(initialLeaves);
  const [overtimes, setOvertimes] = useState(initialOvertimes);

  // Request Form
  const [showForm, setShowForm] = useState(false);
  const [reqKind, setReqKind] = useState<"LEAVE" | "OVERTIME">("LEAVE");
  const [reqForm, setReqForm] = useState({
    type: "ANNUAL" as LeaveItem["type"],
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    date: new Date().toISOString().slice(0, 10),
    startTime: "17:00",
    endTime: "19:00",
    durationMinutes: 120,
    reason: "",
  });
  const [reqMsg, setReqMsg] = useState<string | null>(null);
  const [reqErr, setReqErr] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Profile Form
  const [phone, setPhone] = useState(user.phone ?? "");
  const [bankName, setBankName] = useState(user.bankName ?? "");
  const [bankAccountNumber, setBankAccountNumber] = useState(
    user.bankAccountNumber ?? ""
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [profMsg, setProfMsg] = useState<string | null>(null);
  const [profErr, setProfErr] = useState<string | null>(null);

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!user.branchId) {
      setReqErr("Akun Anda belum terhubung ke cabang mana pun.");
      return;
    }
    setReqErr(null);
    setReqMsg(null);
    setIsSaving(true);
    try {
      const payload =
        reqKind === "LEAVE"
          ? {
              kind: "LEAVE",
              userId: user.id,
              branchId: user.branchId,
              type: reqForm.type,
              startDate: reqForm.startDate,
              endDate: reqForm.endDate,
              reason: reqForm.reason,
            }
          : {
              kind: "OVERTIME",
              userId: user.id,
              branchId: user.branchId,
              date: reqForm.date,
              startTime: reqForm.startTime,
              endTime: reqForm.endTime,
              durationMinutes: Number(reqForm.durationMinutes),
              reason: reqForm.reason,
            };

      const res = await fetch("/api/admin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setReqErr(data.error ?? "Gagal mengirim pengajuan.");
        return;
      }

      if (reqKind === "LEAVE" && data.leave) {
        const l = data.leave;
        setLeaves((prev) => [
          {
            id: l.id,
            type: l.type,
            startDate: l.startDate.slice(0, 10),
            endDate: l.endDate.slice(0, 10),
            reason: l.reason,
            status: l.status,
          },
          ...prev,
        ]);
      } else if (reqKind === "OVERTIME" && data.overtime) {
        const o = data.overtime;
        setOvertimes((prev) => [
          {
            id: o.id,
            date: o.date.slice(0, 10),
            startTime: o.startTime,
            endTime: o.endTime,
            durationMinutes: o.durationMinutes,
            reason: o.reason,
            status: o.status,
          },
          ...prev,
        ]);
      }
      setReqForm({ ...reqForm, reason: "" });
      setShowForm(false);
      setReqMsg("Pengajuan berhasil dikirim.");
      router.refresh();
    } catch {
      setReqErr("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteRequest(kind: "LEAVE" | "OVERTIME", id: string) {
    const ok = await confirm({
      title: "Batalkan Pengajuan",
      message: "Yakin ingin membatalkan pengajuan ini?",
      confirmLabel: "Ya, Batalkan",
      tone: "danger",
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/requests/${id}?kind=${kind}`, {
      method: "DELETE",
    });
    if (res.ok) {
      if (kind === "LEAVE") {
        setLeaves((prev) => prev.filter((l) => l.id !== id));
      } else {
        setOvertimes((prev) => prev.filter((o) => o.id !== id));
      }
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfErr(null);
    setProfMsg(null);
    setIsSaving(true);
    try {
      const res = await fetch("/api/employee/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          bankName,
          bankAccountNumber,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfErr(data.error ?? "Gagal memperbarui profil.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setProfMsg("Profil & keamanan berhasil diperbarui.");
    } catch {
      setProfErr("Koneksi gagal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-slate-900 pb-24">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 h-16 flex items-center justify-between">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-slate-950 truncate">
              {user.name}
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              {user.position ?? user.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell />
            <Link
              href="/employee/scan"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1120] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition shadow-xs"
            >
              <QrCode className="h-3.5 w-3.5 text-amber-300" />
              Scan
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pt-4 space-y-4">
        {/* Sub-tab switcher */}
        <div className="grid grid-cols-5 gap-1 rounded-2xl border border-slate-200/80 bg-slate-200/60 p-1">
          <button
            type="button"
            onClick={() => setTab("history")}
            className={`rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === "history"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Absensi
          </button>
          <button
            type="button"
            onClick={() => setTab("schedule")}
            className={`rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === "schedule"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Jadwal
          </button>
          <button
            type="button"
            onClick={() => setTab("requests")}
            className={`rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === "requests"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Ajuan
          </button>
          <button
            type="button"
            onClick={() => setTab("payslips")}
            className={`rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === "payslips"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Slip Gaji
          </button>
          <button
            type="button"
            onClick={() => setTab("profile")}
            className={`rounded-xl py-2 text-[11px] font-semibold transition cursor-pointer ${
              tab === "profile"
                ? "bg-slate-900 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Profil
          </button>
        </div>

        {/* TAB 1: RIWAYAT ABSENSI */}
        {tab === "history" && (
          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-blue-600" />
              14 Hari Terakhir
            </h2>
            {attendances.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                Belum ada catatan absensi.
              </div>
            ) : (
              attendances.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      {new Intl.DateTimeFormat("id-ID", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      }).format(new Date(item.date))}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.branchName} ({item.branchCode})
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-[11px] font-mono text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-emerald-600" />
                        In:{" "}
                        {item.clockInAt
                          ? new Intl.DateTimeFormat("id-ID", {
                              timeZone: "Asia/Jakarta",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            }).format(new Date(item.clockInAt))
                          : "-"}
                      </span>
                      <span>
                        Out:{" "}
                        {item.clockOutAt
                          ? new Intl.DateTimeFormat("id-ID", {
                              timeZone: "Asia/Jakarta",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            }).format(new Date(item.clockOutAt))
                          : "-"}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      item.status === "LATE"
                        ? "border-amber-200 bg-amber-50 text-amber-700"
                        : item.status === "ABSENT"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {item.status === "LATE"
                      ? `Telat ${item.lateMinutes}m`
                      : item.status}
                  </span>
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB 2: CUTI & LEMBUR */}
        {tab === "requests" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CalendarRange className="h-3.5 w-3.5 text-blue-600" />
                Pengajuan Saya
              </h2>
              <button
                type="button"
                onClick={() => setShowForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showForm ? "Tutup Form" : "Ajukan Baru"}
              </button>
            </div>

            {/* Saldo Cuti Tahunan */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-500">
                  Saldo Cuti Tahunan
                </div>
                <div className="mt-0.5 text-xs font-bold text-slate-900 tabular-nums">
                  Sisa {leaveBalance.remainingDays} dari {leaveBalance.quota} hari
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 tabular-nums">
                Terpakai {leaveBalance.usedDays} hari
              </span>
            </div>

            {reqMsg && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">
                {reqMsg}
              </p>
            )}
            {reqErr && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                {reqErr}
              </p>
            )}

            {showForm && (
              <form
                onSubmit={handleSubmitRequest}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setReqKind("LEAVE")}
                    className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                      reqKind === "LEAVE"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Cuti / Izin
                  </button>
                  <button
                    type="button"
                    onClick={() => setReqKind("OVERTIME")}
                    className={`rounded-md py-1.5 text-xs font-semibold cursor-pointer ${
                      reqKind === "OVERTIME"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Lembur
                  </button>
                </div>

                {reqKind === "LEAVE" ? (
                  <>
                    <select
                      value={reqForm.type}
                      onChange={(e) =>
                        setReqForm({
                          ...reqForm,
                          type: e.target.value as LeaveItem["type"],
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="ANNUAL">Cuti Tahunan</option>
                      <option value="SICK">Sakit</option>
                      <option value="PERMIT">Izin</option>
                      <option value="UNPAID">Izin Tanpa Gaji</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        required
                        value={reqForm.startDate}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, startDate: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                      <input
                        type="date"
                        required
                        value={reqForm.endDate}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, endDate: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                      />
                    </div>
                    {reqForm.type === "ANNUAL" && reqForm.startDate && reqForm.endDate && (
                      (() => {
                        const startMs = Date.parse(`${reqForm.startDate}T00:00:00Z`);
                        const endMs = Date.parse(`${reqForm.endDate}T00:00:00Z`);
                        const days =
                          Number.isFinite(startMs) && Number.isFinite(endMs) && endMs >= startMs
                            ? Math.floor((endMs - startMs) / 86_400_000) + 1
                            : 0;
                        const exceeds = days > leaveBalance.remainingDays;
                        return (
                          <div
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                              exceeds
                                ? "bg-rose-50 text-rose-700 border border-rose-200"
                                : "bg-slate-50 text-slate-600 border border-slate-200"
                            }`}
                          >
                            Durasi: <strong>{days} hari</strong> (sisa saldo:{" "}
                            {leaveBalance.remainingDays} hari)
                          </div>
                        );
                      })()
                    )}
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="date"
                        required
                        value={reqForm.date}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, date: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                      />
                      <input
                        type="time"
                        required
                        value={reqForm.startTime}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, startTime: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                      />
                      <input
                        type="time"
                        required
                        value={reqForm.endTime}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, endTime: e.target.value })
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="number"
                      min={15}
                      max={720}
                      value={reqForm.durationMinutes}
                      onChange={(e) =>
                        setReqForm({
                          ...reqForm,
                          durationMinutes: Number(e.target.value),
                        })
                      }
                      placeholder="Durasi (menit)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </>
                )}

                <textarea
                  required
                  minLength={3}
                  rows={2}
                  value={reqForm.reason}
                  onChange={(e) =>
                    setReqForm({ ...reqForm, reason: e.target.value })
                  }
                  placeholder="Tuliskan alasan pengajuan..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {isSaving ? "Mengirim..." : "Kirim Pengajuan"}
                </button>
              </form>
            )}

            <div className="space-y-2">
              {leaves.map((l) => (
                <div
                  key={l.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Cuti ({l.type}) • {l.startDate} s/d {l.endDate}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {l.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {l.status}
                    </span>
                    {l.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRequest("LEAVE", l.id)}
                        className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {overtimes.map((o) => (
                <div
                  key={o.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900">
                      Lembur {o.date} ({o.startTime}–{o.endTime})
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {o.durationMinutes} menit • {o.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {o.status}
                    </span>
                    {o.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleDeleteRequest("OVERTIME", o.id)
                        }
                        className="text-rose-600 hover:text-rose-700 p-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {leaves.length === 0 && overtimes.length === 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  Belum ada pengajuan cuti atau lembur.
                </div>
              )}
            </div>

            <EmployeeCorrectionsSection initialCorrections={corrections} />
          </section>
        )}

        {/* TAB: JADWAL SHIFT */}
        {tab === "schedule" && <EmployeeScheduleSection schedules={schedules} />}

        {/* TAB: SLIP GAJI */}
        {tab === "payslips" && (
          <EmployeePayslipsSection
            payslips={payslips}
            employeeName={user.name}
            systemName={systemName}
          />
        )}

        {/* TAB 3: PROFIL & GANTI PASSWORD */}
        {tab === "profile" && (
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
          >
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <User className="h-4 w-4 text-blue-600" />
              Profil &amp; Keamanan
            </h2>

            {profMsg && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">
                {profMsg}
              </p>
            )}
            {profErr && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                {profErr}
              </p>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                No. WhatsApp / HP
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                placeholder="0812..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Bank
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="BCA / Mandiri / BRI..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  No. Rekening
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={bankAccountNumber}
                  onChange={(e) =>
                    setBankAccountNumber(e.target.value.replace(/\D/g, ""))
                  }
                  placeholder="1234567890"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                Ganti Password (opsional)
              </div>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Password saat ini"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password baru (minimal 6 karakter)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full rounded-lg bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 disabled:opacity-60 cursor-pointer"
            >
              {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </form>
        )}
      </main>

      {/* Sleek Docked Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-md grid grid-cols-3 h-16 px-3 py-1.5 gap-1.5">
          <Link
            href="/employee"
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#0B1120] text-[11px] font-semibold text-white shadow-xs"
          >
            <ClipboardList className="h-4 w-4 text-amber-300" />
            <span>Riwayat</span>
          </Link>

          <Link
            href="/employee/scan"
            className="flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-900 transition"
          >
            <QrCode className="h-4 w-4" />
            <span>Scan Absen</span>
          </Link>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
