"use client";

import { useState } from "react";
import { Banknote, CalendarClock, Clock, FileText, Plus, Printer, Trash2, X } from "lucide-react";

export interface EmployeeScheduleItem {
  id: string;
  date: string;
  shiftName: string;
  startTime: string;
  endTime: string;
  branchCode: string;
}

export interface EmployeeCorrectionItem {
  id: string;
  date: string;
  requestedClockIn: string | null;
  requestedClockOut: string | null;
  reason: string;
  status: string;
}

export interface EmployeePayslipItem {
  id: string;
  periodStart: string;
  periodEnd: string;
  branchName: string;
  payType: string;
  presentDays: number;
  lateMinutesTotal: number;
  overtimeMinutesTotal: number;
  grossPay: number;
  allowances: number;
  overtimePay: number;
  deductions: number;
  bpjsDeduction: number;
  taxDeduction: number;
  loanDeduction: number;
  netPay: number;
  status: string;
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function EmployeeScheduleSection({ schedules }: { schedules: EmployeeScheduleItem[] }) {
  return (
    <section className="space-y-2.5">
      <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
        <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
        Jadwal Shift Saya
      </h2>
      {schedules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Belum ada jadwal shift yang ditetapkan.
        </div>
      ) : (
        schedules.map((sc) => (
          <div
            key={sc.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5"
          >
            <div>
              <div className="text-xs font-bold text-slate-900">
                {new Intl.DateTimeFormat("id-ID", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                }).format(new Date(`${sc.date}T00:00:00`))}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {sc.shiftName} • Cabang {sc.branchCode}
              </div>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-blue-700">
              <Clock className="h-3 w-3" />
              {sc.startTime} - {sc.endTime}
            </div>
          </div>
        ))
      )}
    </section>
  );
}

export function EmployeeCorrectionsSection({
  initialCorrections,
}: {
  initialCorrections: EmployeeCorrectionItem[];
}) {
  const [corrections, setCorrections] = useState(initialCorrections);
  const [openForm, setOpenForm] = useState(false);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [clockIn, setClockIn] = useState("08:00");
  const [clockOut, setClockOut] = useState("17:00");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    setSaving(true);
    try {
      const res = await fetch("/api/employee/corrections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          requestedClockIn: clockIn,
          requestedClockOut: clockOut,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gagal mengirim koreksi");
      setCorrections((prev) => [data.correction, ...prev]);
      setReason("");
      setOpenForm(false);
      setMsg("Pengajuan koreksi absen terkirim.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Gagal mengirim koreksi");
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(id: string) {
    const res = await fetch(`/api/employee/corrections?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      setCorrections((prev) => prev.filter((c) => c.id !== id));
    }
  }

  return (
    <div className="space-y-3 pt-2 border-t border-slate-200">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Koreksi Absensi
        </h3>
        <button
          type="button"
          onClick={() => setOpenForm((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white"
        >
          <Plus className="h-3 w-3" /> Koreksi Absen
        </button>
      </div>

      {msg && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">
          {msg}
        </p>
      )}
      {err && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
          {err}
        </p>
      )}

      {openForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5"
        >
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tanggal</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Jam Masuk
              </label>
              <input
                type="time"
                value={clockIn}
                onChange={(e) => setClockIn(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Jam Pulang
              </label>
              <input
                type="time"
                value={clockOut}
                onChange={(e) => setClockOut(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">Alasan</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              required
              placeholder="Contoh: Lupa clock-out / GPS error di area gudang"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {saving ? "Mengirim..." : "Kirim Pengajuan Koreksi"}
          </button>
        </form>
      )}

      {corrections.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
          Belum ada pengajuan koreksi absen.
        </div>
      ) : (
        corrections.map((c) => (
          <div
            key={c.id}
            className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-3"
          >
            <div>
              <div className="text-xs font-bold text-slate-900">
                {c.date} ({c.requestedClockIn || "--:--"} - {c.requestedClockOut || "--:--"})
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600">{c.reason}</div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                {c.status}
              </span>
              {c.status === "PENDING" && (
                <button
                  type="button"
                  onClick={() => void handleCancel(c.id)}
                  className="p-1 text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function EmployeePayslipsSection({
  payslips,
  employeeName,
  systemName,
}: {
  payslips: EmployeePayslipItem[];
  employeeName: string;
  systemName: string;
}) {
  const [selected, setSelected] = useState<EmployeePayslipItem | null>(null);

  return (
    <section className="space-y-2.5">
      <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
        <Banknote className="h-3.5 w-3.5 text-blue-600" />
        Slip Gaji Saya
      </h2>

      {payslips.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
          Belum ada slip gaji yang diterbitkan.
        </div>
      ) : (
        payslips.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5"
          >
            <div>
              <div className="text-xs font-bold text-slate-900">
                {p.periodStart} s/d {p.periodEnd}
              </div>
              <div className="mt-0.5 text-xs font-semibold text-emerald-700">
                {formatRupiah(p.netPay)}
              </div>
              <div className="text-[10px] text-slate-500">
                Hadir {p.presentDays} hari • Status: {p.status}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelected(p)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white"
            >
              <FileText className="h-3 w-3" /> Detail
            </button>
          </div>
        ))
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:bg-white print:p-0">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl print:shadow-none">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">{systemName}</div>
                <div className="text-base font-bold text-slate-900">SLIP GAJI</div>
                <div className="text-[11px] text-slate-500">
                  {employeeName} • {selected.periodStart} s/d {selected.periodEnd}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 print:hidden"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Gaji Pokok</span>
                <span className="font-medium">{formatRupiah(selected.grossPay)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Tunjangan (Makan/Transport/Shift)</span>
                <span className="font-medium text-emerald-700">
                  + {formatRupiah(selected.allowances)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Lembur ({selected.overtimeMinutesTotal}m)</span>
                <span className="font-medium text-emerald-700">
                  + {formatRupiah(selected.overtimePay)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Potongan Telat ({selected.lateMinutesTotal}m)</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(selected.deductions)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">BPJS Kesehatan &amp; TK</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(selected.bpjsDeduction)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">PPh 21</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(selected.taxDeduction)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Cicilan Kasbon</span>
                <span className="font-medium text-rose-600">
                  - {formatRupiah(selected.loanDeduction)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Take Home Pay</span>
                <span>{formatRupiah(selected.netPay)}</span>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" /> Cetak
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
