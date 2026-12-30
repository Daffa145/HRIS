"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Database,
  Globe,
  ImagePlus,
  KeyRound,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { CurrentAdminUser, StorageStatus, SystemSettingsState } from "../types";

interface SettingsTabProps {
  currentUser: CurrentAdminUser;
  systemSettings: SystemSettingsState;
  storageStatus: StorageStatus;
  onSystemSettingsChange: (next: SystemSettingsState) => void;
  onTwoFactorChange: (enabled: boolean) => void;
  onFeedback: (type: "success" | "error", text: string) => void;
}

export function SettingsTab({
  currentUser,
  systemSettings,
  storageStatus,
  onSystemSettingsChange,
  onTwoFactorChange,
  onFeedback,
}: SettingsTabProps) {
  const router = useRouter();
  const [systemName, setSystemName] = useState(systemSettings.systemName);
  const [appUrl, setAppUrl] = useState(systemSettings.appUrl);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [tfaQrUrl, setTfaQrUrl] = useState<string | null>(null);
  const [tfaSecret, setTfaSecret] = useState<string | null>(null);
  const [tfaCode, setTfaCode] = useState("");
  const [tfaLoading, setTfaLoading] = useState(false);

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setSavingIdentity(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ systemName, appUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan pengaturan");
      onSystemSettingsChange({
        ...systemSettings,
        systemName: json.settings?.systemName ?? systemName,
        appUrl: json.settings?.appUrl ?? appUrl,
      });
      router.refresh();
      onFeedback("success", "Identitas sistem berhasil diperbarui.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menyimpan pengaturan");
    } finally {
      setSavingIdentity(false);
    }
  }

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("logo", file);
      const res = await fetch("/api/admin/settings/logo", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal mengunggah logo");

      onSystemSettingsChange({ ...systemSettings, logoUrl: json.logoUrl });
      const href = `/api/public/favicon?v=${Date.now()}`;
      document.querySelectorAll<HTMLLinkElement>('link[rel*="icon"]').forEach((el) => {
        el.href = href;
      });
      router.refresh();
      onFeedback("success", "Logo sistem berhasil diperbarui.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal mengunggah logo");
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  }

  async function handleDeleteLogo() {
    setUploadingLogo(true);
    try {
      const res = await fetch("/api/admin/settings/logo", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menghapus logo");

      onSystemSettingsChange({ ...systemSettings, logoUrl: null });
      const href = `/api/public/favicon?v=${Date.now()}`;
      document.querySelectorAll<HTMLLinkElement>('link[rel*="icon"]').forEach((el) => {
        el.href = href;
      });
      router.refresh();
      onFeedback("success", "Logo sistem berhasil dihapus.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menghapus logo");
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleSetup2FA() {
    setTfaLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SETUP" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memulai setup 2FA");
      setTfaQrUrl(json.qrDataUrl);
      setTfaSecret(json.secret);
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal setup 2FA");
    } finally {
      setTfaLoading(false);
    }
  }

  async function handleEnable2FA(e: React.FormEvent) {
    e.preventDefault();
    setTfaLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ENABLE", code: tfaCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Kode OTP tidak valid");
      onTwoFactorChange(true);
      setTfaQrUrl(null);
      setTfaSecret(null);
      setTfaCode("");
      onFeedback("success", "Autentikasi 2FA berhasil diaktifkan.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal mengaktifkan 2FA");
    } finally {
      setTfaLoading(false);
    }
  }

  async function handleDisable2FA() {
    setTfaLoading(true);
    try {
      const res = await fetch("/api/auth/2fa", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menonaktifkan 2FA");
      onTwoFactorChange(false);
      onFeedback("success", "Autentikasi 2FA dinonaktifkan.");
    } catch (err) {
      onFeedback("error", err instanceof Error ? err.message : "Gagal menonaktifkan 2FA");
    } finally {
      setTfaLoading(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Globe className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Identitas &amp; Branding</h3>
              <p className="text-xs text-slate-500">
                Ubah nama aplikasi, URL utama, dan logo perusahaan.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveIdentity} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Nama Sistem</label>
              <input
                type="text"
                value={systemName}
                onChange={(e) => setSystemName(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">URL Aplikasi</label>
              <input
                type="url"
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingIdentity}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingIdentity ? "Menyimpan..." : "Simpan Identitas"}
              </button>
            </div>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <label className="mb-2 block text-xs font-medium text-slate-600">Logo Perusahaan</label>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                {systemSettings.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={systemSettings.logoUrl}
                    alt="Logo Sistem"
                    className="h-full w-full object-contain p-1"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-slate-400" />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  {uploadingLogo ? "Mengunggah..." : "Upload Logo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleUploadLogo}
                    disabled={uploadingLogo}
                    className="hidden"
                  />
                </label>
                {systemSettings.logoUrl && (
                  <button
                    type="button"
                    onClick={handleDeleteLogo}
                    disabled={uploadingLogo}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Hapus Logo
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Database className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Penyimpanan Objek (Supabase / S3 Storage)
              </h3>
              <p className="text-xs text-slate-500">
                Status koneksi bucket untuk penyimpanan foto selfie &amp; logo.
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-500">Status Koneksi</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${
                  storageStatus.connected
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {storageStatus.connected ? "Terhubung" : "Terputus"}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-500">Bucket</span>
              <span className="font-mono font-semibold text-slate-800">{storageStatus.bucket}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <span className="text-slate-500">Endpoint</span>
              <span className="max-w-[220px] truncate font-mono text-slate-700">
                {storageStatus.endpoint || "-"}
              </span>
            </div>
            {storageStatus.error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-rose-700">
                {storageStatus.error}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Keamanan Akun (2FA Authenticator)
              </h3>
              <p className="text-xs text-slate-500">
                Lindungi akun admin Anda dengan verifikasi TOTP dua langkah.
              </p>
            </div>
          </div>

          <div className="mt-4">
            {currentUser.twoFactorEnabled ? (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-4">
                <div className="flex items-center gap-2.5 text-emerald-800">
                  <ShieldCheck className="h-5 w-5" />
                  <div>
                    <div className="text-xs font-semibold">2FA Aktif</div>
                    <div className="text-[11px] text-emerald-700">
                      Akun Anda terlindungi oleh Google/Microsoft Authenticator.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDisable2FA}
                  disabled={tfaLoading}
                  className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 ring-1 ring-rose-200 hover:bg-rose-50"
                >
                  Nonaktifkan
                </button>
              </div>
            ) : tfaQrUrl ? (
              <form onSubmit={handleEnable2FA} className="space-y-4">
                <div className="flex flex-col items-center gap-2 rounded-xl bg-slate-50 p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={tfaQrUrl} alt="QR 2FA" className="h-40 w-40 rounded-lg bg-white p-2" />
                  {tfaSecret && (
                    <code className="rounded bg-white px-2 py-1 text-[11px] text-slate-700">
                      {tfaSecret}
                    </code>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tfaCode}
                    onChange={(e) => setTfaCode(e.target.value)}
                    placeholder="Masukkan 6 digit kode OTP"
                    maxLength={6}
                    required
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={tfaLoading}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Verifikasi
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4">
                <div className="text-xs text-slate-600">
                  2FA belum diaktifkan untuk akun <strong>{currentUser.name}</strong>.
                </div>
                <button
                  type="button"
                  onClick={handleSetup2FA}
                  disabled={tfaLoading}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {tfaLoading ? "Memuat..." : "Aktifkan 2FA"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
