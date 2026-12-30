"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Building2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from "lucide-react";
import { QR_WINDOW_SECONDS } from "@/lib/qr-totp";
import { BrandLogo } from "@/components/BrandLogo";

interface BranchInfo {
  id: string;
  code: string;
  name: string;
  address: string | null;
  geofenceRadiusMeters: number;
  timezone: string;
}

interface QrTokenPayload {
  branch: BranchInfo;
  token: string;
  scanUrl: string;
  windowIndex: number;
  expiresAt: string;
  remainingSeconds: number;
  serverTime: string;
}

interface KioskDisplayProps {
  branchCode: string;
  initialBranch: BranchInfo | null;
  initialError?: string | null;
  systemName?: string;
  logoUrl?: string | null;
}

const CIRCLE_RADIUS = 46;
const CIRCLE_CIRCUMFERENCE = 2 * Math.PI * CIRCLE_RADIUS;

export function KioskDisplay({
  branchCode,
  initialBranch,
  initialError = null,
  systemName = "KaryaSync HRIS",
  logoUrl = null,
}: KioskDisplayProps) {
  const [branch, setBranch] = useState<BranchInfo | null>(initialBranch);
  const [qrPayload, setQrPayload] = useState<QrTokenPayload | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, setIsLoading] = useState<boolean>(!initialError);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [remainingMs, setRemainingMs] = useState<number>(
    QR_WINDOW_SECONDS * 1000
  );
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [displayNow, setDisplayNow] = useState<Date>(() => new Date());

  const fetchingRef = useRef<boolean>(false);
  const expiresAtMsRef = useRef<number>(0);

  const fetchNewToken = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;

    try {
      const res = await fetch(
        `/api/qr/token?branchCode=${encodeURIComponent(branchCode)}`,
        { cache: "no-store" }
      );
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Gagal memuat token QR Kiosk.");
      }

      const payload = data as QrTokenPayload;
      const serverNowMs = new Date(payload.serverTime).getTime();
      const clientNowMs = Date.now();
      const offset = serverNowMs - clientNowMs;

      setServerOffsetMs(offset);
      expiresAtMsRef.current = new Date(payload.expiresAt).getTime();
      setBranch(payload.branch);
      setQrPayload(payload);
      setError(null);

      const dataUrl = await QRCode.toDataURL(payload.scanUrl, {
        width: 440,
        margin: 2,
        errorCorrectionLevel: "M",
        color: {
          dark: "#0F172A",
          light: "#FFFFFF",
        },
      });
      setQrImageUrl(dataUrl);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memperbarui QR Code.";
      setError(message);
    } finally {
      fetchingRef.current = false;
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [branchCode]);

  const handleManualRetry = useCallback(() => {
    setIsLoading(true);
    setError(null);
    void fetchNewToken();
  }, [fetchNewToken]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchNewToken();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchNewToken]);

  useEffect(() => {
    const interval = setInterval(() => {
      const syncedNowMs = Date.now() + serverOffsetMs;
      setDisplayNow(new Date(syncedNowMs));

      if (expiresAtMsRef.current > 0) {
        const diff = expiresAtMsRef.current - syncedNowMs;
        if (diff <= 0) {
          setRemainingMs(0);
          if (!fetchingRef.current) {
            setIsRefreshing(true);
            void fetchNewToken();
          }
        } else {
          setRemainingMs(diff);
        }
      }
    }, 100);

    return () => clearInterval(interval);
  }, [fetchNewToken, serverOffsetMs]);

  const remainingSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const progressFraction = Math.min(
    1,
    Math.max(0, remainingMs / (QR_WINDOW_SECONDS * 1000))
  );
  const strokeDashoffset = CIRCLE_CIRCUMFERENCE * (1 - progressFraction);
  const isExpiringSoon = remainingSeconds <= 5;

  const formattedTime = useMemo(() => {
    const tz = branch?.timezone || "Asia/Jakarta";
    try {
      return new Intl.DateTimeFormat("id-ID", {
        timeZone: tz,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(displayNow);
    } catch {
      return displayNow.toLocaleTimeString("id-ID", { hour12: false });
    }
  }, [branch?.timezone, displayNow]);

  const formattedDate = useMemo(() => {
    const tz = branch?.timezone || "Asia/Jakarta";
    try {
      return new Intl.DateTimeFormat("id-ID", {
        timeZone: tz,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(displayNow);
    } catch {
      return displayNow.toLocaleDateString("id-ID");
    }
  }, [branch?.timezone, displayNow]);

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F6F7F9]">
      {/* Left Architectural Info Terminal (Dark Slate) */}
      <aside className="lg:col-span-5 bg-slate-900 text-white p-6 sm:p-10 flex flex-col justify-between">
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <BrandLogo
              systemName={systemName}
              logoUrl={logoUrl}
              dark
              subtitle="Terminal Absensi"
            />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 border border-emerald-500/25">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              ONLINE
            </span>
          </div>

          <div className="pt-4 border-t border-slate-800">
            <div className="inline-flex items-center gap-2 font-mono text-xs font-semibold text-blue-300 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-md">
              <Building2 className="h-3.5 w-3.5" />
              {branch?.code ?? branchCode.toUpperCase()}
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {branch?.name ?? `Cabang ${branchCode.toUpperCase()}`}
            </h1>
            {branch?.address && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-400 leading-relaxed">
                <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span>{branch.address}</span>
              </p>
            )}
          </div>

          {/* Big Server Clock */}
          <div className="rounded-2xl bg-slate-800/70 border border-slate-700/80 p-5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Clock className="h-3.5 w-3.5 text-blue-400" />
              Waktu Server
            </div>
            <div className="mt-1 font-mono text-4xl sm:text-5xl font-bold tracking-tight text-white tabular-nums">
              {formattedTime}
            </div>
            <div className="mt-1 text-xs text-slate-400">{formattedDate}</div>
          </div>

          {/* Countdown Ring */}
          <div className="flex items-center gap-4 rounded-2xl bg-slate-800/50 border border-slate-800 p-4">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 104 104">
                <circle
                  cx="52"
                  cy="52"
                  r={CIRCLE_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-slate-700"
                />
                <circle
                  cx="52"
                  cy="52"
                  r={CIRCLE_RADIUS}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={CIRCLE_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className={`transition-colors duration-300 ${
                    isExpiringSoon ? "text-amber-400" : "text-blue-500"
                  }`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-bold text-white tabular-nums">
                  {remainingSeconds}
                </span>
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  detik
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">
                Rotasi QR 30 Detik
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Radius absensi cabang{" "}
                <strong className="text-slate-200 tabular-nums">
                  {branch?.geofenceRadiusMeters ?? 100}m
                </strong>
                . Wajib menggunakan kamera langsung.
              </p>
              {isRefreshing && (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-blue-300">
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  Memperbarui token...
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-8 pt-4 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            HMAC-SHA256 TOTP
          </span>
          <span className="inline-flex items-center gap-1 font-mono">
            <Wifi className="h-3 w-3" />
            {qrPayload ? `#${qrPayload.windowIndex}` : "..."}
          </span>
        </div>
      </aside>

      {/* Right Crisp White QR Stage */}
      <main className="lg:col-span-7 flex flex-col items-center justify-center p-6 sm:p-12">
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              Kiosk Tidak Dapat Memuat QR
            </h2>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              {error}
            </p>
            <button
              type="button"
              onClick={handleManualRetry}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-600 transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Coba Muat Ulang
            </button>
          </motion.div>
        ) : (
          <div className="w-full max-w-md flex flex-col items-center">
            <div className="w-full rounded-3xl border border-slate-200 bg-white p-7 sm:p-9 shadow-sm flex flex-col items-center">
              <div className="text-center mb-5">
                <h2 className="text-lg font-bold text-slate-900">
                  Scan QR untuk Absen
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Arahkan kamera ponsel atau menu Scan di portal karyawan
                </p>
              </div>

              {isLoading || !qrImageUrl ? (
                <div className="h-[280px] w-[280px] sm:h-[320px] sm:w-[320px] rounded-2xl bg-slate-100 animate-pulse flex flex-col items-center justify-center gap-2">
                  <RefreshCw className="h-7 w-7 text-slate-400 animate-spin" />
                  <span className="text-xs font-medium text-slate-500">
                    Menyiapkan QR Code...
                  </span>
                </div>
              ) : (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={qrPayload?.token}
                    initial={{ opacity: 0.4, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0.4, scale: 0.97 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-2xl border border-slate-100 p-2 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrImageUrl}
                      alt={`QR Absensi ${branch?.name ?? branchCode}`}
                      className="h-[280px] w-[280px] sm:h-[320px] sm:w-[320px] select-none"
                      draggable={false}
                    />
                  </motion.div>
                </AnimatePresence>
              )}

              <div className="w-full mt-6">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-colors duration-300 ${
                      isExpiringSoon ? "bg-amber-500" : "bg-blue-600"
                    }`}
                    style={{ width: `${progressFraction * 100}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-500">
                  <span>Berlaku selama</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {remainingSeconds} detik
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
