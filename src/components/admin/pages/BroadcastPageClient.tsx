"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Megaphone,
  MessageSquare,
  PlugZap,
  RotateCcw,
  Save,
  Send,
  Users,
} from "lucide-react";
import type { BranchRow, CurrentAdminUser } from "../types";

interface RecentBroadcast {
  id: string;
  createdAt: string;
  senderName: string;
  title: string;
  message: string;
  branchLabel: string;
  totalTargets: number;
  waSentCount: number;
  gatewayConfigured: boolean;
}

interface WaLinkItem {
  userId: string;
  name: string;
  phone: string;
  branchName: string | null;
  waLink: string;
  status: "SENT" | "FAILED" | "PENDING_MANUAL";
  error?: string;
}

interface BroadcastPageClientProps {
  branches: BranchRow[];
  currentUser: CurrentAdminUser;
  canAccessAllBranches: boolean;
  canConfigureGateway: boolean;
}

const TEMPLATES = [
  {
    label: "Pengingat Absen",
    title: "Pengingat Absensi Harian",
    message:
      "Halo rekan-rekan, mohon pastikan melakukan absensi masuk dan pulang tepat waktu melalui portal HRIS sesuai shift masing-masing. Terima kasih.",
  },
  {
    label: "Info Slip Gaji",
    title: "Slip Gaji Periode Ini Sudah Tersedia",
    message:
      "Halo rekan-rekan, slip gaji periode terbaru sudah dapat dilihat di menu Slip Gaji pada portal karyawan HRIS. Jika ada pertanyaan silakan hubungi HRD.",
  },
];

const GATEWAY_PRESETS = [
  {
    id: "fonnte",
    name: "Fonnte",
    badge: "Populer",
    url: "https://api.fonnte.com/send",
    desc: "Cukup salin Token device dari dashboard Fonnte.",
  },
  {
    id: "wablas",
    name: "Wablas",
    badge: "Alternatif",
    url: "https://pati.wablas.com/api/send-message",
    desc: "Sesuaikan subdomain server Wablas Anda.",
  },
  {
    id: "custom",
    name: "Custom Gateway",
    badge: "Self-Host / API",
    url: "",
    desc: "Untuk Baileys, WAHA, atau REST gateway lainnya.",
  },
] as const;

function detectPresetId(url: string): "fonnte" | "wablas" | "custom" {
  const lower = url.toLowerCase();
  if (lower.includes("fonnte")) return "fonnte";
  if (lower.includes("wablas")) return "wablas";
  return "custom";
}

export function BroadcastPageClient({
  branches,
  canAccessAllBranches,
  canConfigureGateway,
}: BroadcastPageClientProps) {
  const [branchId, setBranchId] = useState<string>(
    canAccessAllBranches ? "" : (branches[0]?.id ?? "")
  );
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

  // Gateway configuration state
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [gatewaySource, setGatewaySource] = useState<"database" | "env" | "none">(
    "none"
  );
  const [gatewayUrlInput, setGatewayUrlInput] = useState("");
  const [gatewayTokenInput, setGatewayTokenInput] = useState("");
  const [gatewayHasToken, setGatewayHasToken] = useState(false);
  const [gatewayTokenPreview, setGatewayTokenPreview] = useState<string | null>(
    null
  );
  const [selectedPreset, setSelectedPreset] = useState<
    "fonnte" | "wablas" | "custom"
  >("fonnte");
  const [showGatewayPanel, setShowGatewayPanel] = useState(false);
  const [showTokenText, setShowTokenText] = useState(false);
  const [savingGateway, setSavingGateway] = useState(false);
  const [gatewayFeedback, setGatewayFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  // Broadcast stats & history
  const [totalActive, setTotalActive] = useState(0);
  const [validWaCount, setValidWaCount] = useState(0);
  const [recentBroadcasts, setRecentBroadcasts] = useState<RecentBroadcast[]>(
    []
  );
  const [loadingStats, setLoadingStats] = useState(true);

  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<{
    totalTargets: number;
    validWaCount: number;
    waSentCount: number;
    waFailedCount: number;
    gatewayConfigured: boolean;
    waLinks: WaLinkItem[];
  } | null>(null);

  function applyGatewaySnapshot(data: {
    gatewayConfigured?: boolean;
    gatewaySource?: "database" | "env" | "none";
    gatewayUrl?: string;
    gatewayHasToken?: boolean;
    gatewayTokenPreview?: string | null;
  }) {
    setGatewayConfigured(Boolean(data.gatewayConfigured));
    const src = data.gatewaySource ?? "none";
    setGatewaySource(src);
    const url = typeof data.gatewayUrl === "string" ? data.gatewayUrl : "";
    setGatewayUrlInput(url || GATEWAY_PRESETS[0].url);
    setSelectedPreset(url ? detectPresetId(url) : "fonnte");
    setGatewayHasToken(Boolean(data.gatewayHasToken));
    setGatewayTokenPreview(data.gatewayTokenPreview ?? null);
  }

  async function refreshPreview(targetBranchId: string) {
    try {
      const qs = targetBranchId
        ? `?branchId=${encodeURIComponent(targetBranchId)}`
        : "";
      const res = await fetch(`/api/admin/broadcast${qs}`);
      if (!res.ok) return;
      const data = await res.json();
      applyGatewaySnapshot(data);
      setTotalActive(Number(data.totalActive ?? 0));
      setValidWaCount(Number(data.validWaCount ?? 0));
      setRecentBroadcasts(
        Array.isArray(data.recentBroadcasts) ? data.recentBroadcasts : []
      );
    } finally {
      setLoadingStats(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : "";
    fetch(`/api/admin/broadcast${qs}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        applyGatewaySnapshot(data);
        setTotalActive(Number(data.totalActive ?? 0));
        setValidWaCount(Number(data.validWaCount ?? 0));
        setRecentBroadcasts(
          Array.isArray(data.recentBroadcasts) ? data.recentBroadcasts : []
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingStats(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  async function handleSaveGateway(e: React.FormEvent) {
    e.preventDefault();
    setGatewayFeedback(null);
    setSavingGateway(true);
    try {
      const res = await fetch("/api/admin/broadcast/gateway", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: gatewayUrlInput,
          token: gatewayTokenInput || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayFeedback({
          tone: "err",
          text: data.error ?? "Gagal menyimpan pengaturan WA Gateway.",
        });
        return;
      }
      const g = data.gateway;
      applyGatewaySnapshot({
        gatewayConfigured: g?.configured,
        gatewaySource: g?.source,
        gatewayUrl: g?.url,
        gatewayHasToken: g?.hasToken,
        gatewayTokenPreview: g?.tokenPreview,
      });
      setGatewayTokenInput("");
      setGatewayFeedback({
        tone: "ok",
        text: "Konfigurasi WA Gateway tersimpan. Broadcast kini siap mengirim otomatis!",
      });
    } catch {
      setGatewayFeedback({
        tone: "err",
        text: "Koneksi gagal saat menyimpan pengaturan gateway.",
      });
    } finally {
      setSavingGateway(false);
    }
  }

  async function handleClearGateway() {
    setGatewayFeedback(null);
    setSavingGateway(true);
    try {
      const res = await fetch("/api/admin/broadcast/gateway", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clear: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGatewayFeedback({
          tone: "err",
          text: data.error ?? "Gagal mereset pengaturan WA Gateway.",
        });
        return;
      }
      const g = data.gateway;
      applyGatewaySnapshot({
        gatewayConfigured: g?.configured,
        gatewaySource: g?.source,
        gatewayUrl: g?.url,
        gatewayHasToken: g?.hasToken,
        gatewayTokenPreview: g?.tokenPreview,
      });
      setGatewayTokenInput("");
      setGatewayFeedback({
        tone: "ok",
        text:
          g?.source === "env"
            ? "Pengaturan UI dihapus; sistem kembali memakai konfigurasi .env."
            : "Pengaturan WA Gateway dinonaktifkan. Mode tautan wa.me aktif.",
      });
    } catch {
      setGatewayFeedback({
        tone: "err",
        text: "Koneksi gagal saat mereset pengaturan gateway.",
      });
    } finally {
      setSavingGateway(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setResult(null);
    setSending(true);
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          message,
          branchId: branchId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Gagal mengirim broadcast.");
        return;
      }
      setResult({
        totalTargets: data.totalTargets,
        validWaCount: data.validWaCount,
        waSentCount: data.waSentCount,
        waFailedCount: data.waFailedCount,
        gatewayConfigured: data.gatewayConfigured,
        waLinks: Array.isArray(data.waLinks) ? data.waLinks : [],
      });
      setTitle("");
      setMessage("");
      void refreshPreview(branchId);
    } catch {
      setErrorMsg("Koneksi gagal saat mengirim broadcast.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Banner Status + Quick Toggle WA Gateway */}
      <div
        className={`rounded-2xl border px-4 py-3.5 shadow-xs transition-colors ${
          gatewayConfigured
            ? "border-emerald-200/90 bg-gradient-to-r from-emerald-50/90 via-teal-50/60 to-white text-emerald-950"
            : "border-amber-200/90 bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-white text-amber-950"
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                gatewayConfigured
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {gatewayConfigured ? (
                <CheckCircle2 className="w-4.5 h-4.5" />
              ) : (
                <AlertTriangle className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">
                  {gatewayConfigured
                    ? "Pengiriman Otomatis WhatsApp Gateway Aktif"
                    : "Mode Tautan Langsung WhatsApp (wa.me)"}
                </p>
                {gatewayConfigured && (
                  <span className="rounded-full bg-emerald-600/10 border border-emerald-300/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                    {gatewaySource === "database"
                      ? "Tersimpan dari Tampilan"
                      : "Aktif dari .env"}
                  </span>
                )}
              </div>
              <p className="text-[11px] opacity-85">
                {gatewayConfigured
                  ? "Notifikasi aplikasi & pesan WhatsApp otomatis terkirim saat Anda menekan tombol kirim."
                  : "Notifikasi aplikasi langsung terkirim, dan tersedia tombol kirim wa.me. Hubungkan WA Gateway (Fonnte/Wablas) untuk kirim otomatis."}
              </p>
            </div>
          </div>

          {canConfigureGateway && (
            <button
              type="button"
              onClick={() => setShowGatewayPanel((prev) => !prev)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold border transition cursor-pointer ${
                showGatewayPanel
                  ? "bg-slate-900 text-white border-slate-900"
                  : gatewayConfigured
                  ? "bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-50"
                  : "bg-white text-amber-900 border-amber-300 hover:bg-amber-50"
              }`}
            >
              <PlugZap className="w-3.5 h-3.5" />
              <span>
                {showGatewayPanel ? "Tutup Pengaturan" : "Atur WA Gateway"}
              </span>
              {showGatewayPanel ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable WA Gateway Settings Card */}
      {canConfigureGateway && showGatewayPanel && (
        <form
          onSubmit={handleSaveGateway}
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
                <PlugZap className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Pengaturan WA Gateway Pihak Ketiga
                </h2>
                <p className="text-[11px] text-slate-500">
                  Ubah URL dan API Token kapan saja langsung dari sini tanpa
                  mengedit file .env atau redeploy.
                </p>
              </div>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                gatewaySource === "database"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : gatewaySource === "env"
                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                  : "bg-slate-100 text-slate-600"
              }`}
            >
              {gatewaySource === "database"
                ? "Sumber: Pengaturan Database"
                : gatewaySource === "env"
                ? "Sumber: Variabel .env"
                : "Belum Terhubung"}
            </span>
          </div>

          {gatewayFeedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                gatewayFeedback.tone === "ok"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {gatewayFeedback.text}
            </div>
          )}

          {/* Quick Provider Selector */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Pilih Preset Provider
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {GATEWAY_PRESETS.map((preset) => {
                const active = selectedPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(preset.id);
                      if (preset.url) {
                        setGatewayUrlInput(preset.url);
                      } else if (
                        gatewayUrlInput === GATEWAY_PRESETS[0].url ||
                        gatewayUrlInput === GATEWAY_PRESETS[1].url
                      ) {
                        setGatewayUrlInput("");
                      }
                    }}
                    className={`text-left rounded-xl border p-3 transition cursor-pointer ${
                      active
                        ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500/30"
                        : "border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {preset.name}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          active
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200/80 text-slate-600"
                        }`}
                      >
                        {preset.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                      {preset.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* URL & Token Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Globe className="w-3.5 h-3.5 text-slate-400" />
                URL Endpoint Gateway (`WA_GATEWAY_URL`)
              </label>
              <input
                type="url"
                required
                value={gatewayUrlInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setGatewayUrlInput(val);
                  setSelectedPreset(detectPresetId(val));
                }}
                placeholder="https://api.fonnte.com/send"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono focus:border-emerald-500 focus:outline-none"
              />
              <p className="mt-1 text-[10px] text-slate-400">
                Contoh Fonnte: https://api.fonnte.com/send
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                  API Token (`WA_GATEWAY_TOKEN`)
                </label>
                {gatewayHasToken && gatewayTokenPreview && (
                  <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-mono text-emerald-700">
                    Tersimpan ({gatewayTokenPreview})
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showTokenText ? "text" : "password"}
                  value={gatewayTokenInput}
                  onChange={(e) => setGatewayTokenInput(e.target.value)}
                  placeholder={
                    gatewayHasToken
                      ? "Kosongkan jika tetap memakai token tersimpan"
                      : "Tempel Token / API Key dari Fonnte atau Wablas"
                  }
                  className="w-full rounded-xl border border-slate-300 pl-3 pr-9 py-2 text-xs font-mono focus:border-emerald-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowTokenText((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  aria-label={showTokenText ? "Sembunyikan token" : "Lihat token"}
                >
                  {showTokenText ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                Token disimpan aman di server dan tidak ditampilkan utuh kembali.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            {gatewaySource === "database" && (
              <button
                type="button"
                disabled={savingGateway}
                onClick={handleClearGateway}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Putuskan Gateway UI
              </button>
            )}
            <button
              type="submit"
              disabled={savingGateway}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingGateway ? "Menyimpan..." : "Simpan Pengaturan Gateway"}
            </button>
          </div>
        </form>
      )}

      {/* Main Broadcast Form & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          <form
            onSubmit={handleSend}
            className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Megaphone className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Buat Pengumuman WhatsApp
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Kirim pesan ke karyawan aktif berdasarkan cabang.
                  </p>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-700">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                {loadingStats
                  ? "Menghitung..."
                  : `${totalActive} aktif • ${validWaCount} punya No. WA`}
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Cabang
              </label>
              <select
                value={branchId}
                onChange={(e) => {
                  setLoadingStats(true);
                  setBranchId(e.target.value);
                }}
                disabled={!canAccessAllBranches}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-50"
              >
                {canAccessAllBranches && (
                  <option value="">Semua Cabang</option>
                )}
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Judul Pengumuman
                </label>
                <div className="flex gap-1.5">
                  {TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        setMessage(tpl.message);
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      + {tpl.label}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pengumuman Jadwal Libur Nasional"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-slate-700">
                  Isi Pesan WhatsApp
                </label>
                <span className="text-[11px] text-slate-400">
                  {message.length}/2000
                </span>
              </div>
              <textarea
                required
                minLength={3}
                maxLength={2000}
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tulis isi pengumuman yang akan dikirim ke WhatsApp & notifikasi karyawan..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={sending || totalActive === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sending
                ? "Mengirim Broadcast..."
                : "Kirim Broadcast WhatsApp & Notifikasi"}
            </button>
          </form>

          {result && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Hasil Pengiriman Broadcast
                </h3>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Notif App: {result.totalTargets} • WA Valid:{" "}
                  {result.validWaCount}
                  {result.gatewayConfigured
                    ? ` • Terkirim: ${result.waSentCount}`
                    : ""}
                </span>
              </div>

              {result.waLinks.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Belum ada karyawan di target cabang ini yang memiliki nomor
                  WhatsApp valid. Lengkapi nomor WA di Data Karyawan atau Profil
                  Karyawan.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {result.waLinks.map((item) => (
                    <div
                      key={item.userId}
                      className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          +{item.phone}
                          {item.branchName ? ` • ${item.branchName}` : ""}
                        </p>
                        {item.error && (
                          <p className="text-[10px] text-rose-600">
                            {item.error}
                          </p>
                        )}
                      </div>
                      {item.status === "SENT" ? (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                          Terkirim
                        </span>
                      ) : (
                        <a
                          href={item.waLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          <MessageSquare className="w-3 h-3" />
                          Kirim WA
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Riwayat Broadcast Terbaru
            </h2>
            {recentBroadcasts.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">
                Belum ada riwayat broadcast WhatsApp.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                {recentBroadcasts.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        {item.title}
                      </p>
                      <span className="shrink-0 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                        {item.branchLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 whitespace-pre-line line-clamp-3">
                      {item.message}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                      <span>Oleh {item.senderName}</span>
                      <span>
                        {item.totalTargets} target •{" "}
                        {new Date(item.createdAt).toLocaleString("id-ID", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
