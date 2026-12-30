"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Link2,
  LogOut,
  MapPin,
  Navigation,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { NotificationBell } from "@/components/NotificationBell";
import { isWithinGeofence } from "@/lib/geo";

interface BranchGeofence {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
}

interface ScanAttendanceClientProps {
  user: {
    id: string;
    name: string;
    role: string;
    position?: string | null;
    employeeCode?: string | null;
    branchName?: string | null;
    branchCode?: string | null;
  };
  branches?: BranchGeofence[];
  systemSettings?: {
    systemName: string;
    logoUrl: string | null;
  };
  initialBranchCode?: string;
  initialToken?: string;
  todayStatus: {
    clockedIn: boolean;
    clockedOut: boolean;
    clockInTime?: string | null;
    clockOutTime?: string | null;
  };
}

interface ScanSuccessResult {
  action: "CLOCK_IN" | "CLOCK_OUT";
  status: string;
  lateMinutes: number;
  distanceMeters: number;
  radiusMeters: number;
  branchName: string;
  shiftName: string | null;
  timestamp: string;
}

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "Pemilik",
  HR_ADMIN: "Admin HRD",
  BRANCH_MANAGER: "Kepala Cabang",
  EMPLOYEE: "Karyawan",
};

function formatClock(iso?: string | null) {
  if (!iso) return "--:--";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function ScanAttendanceClient({
  user,
  branches = [],
  systemSettings = { systemName: "KaryaSync HRIS", logoUrl: null },
  initialBranchCode = "",
  initialToken = "",
  todayStatus,
}: ScanAttendanceClientProps) {
  const router = useRouter();
  const [liveStatus, setLiveStatus] = useState(todayStatus);
  const [branchCode, setBranchCode] = useState(initialBranchCode);
  const [token, setToken] = useState(initialToken);
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualInput, setManualInput] = useState("");

  const [nowClock, setNowClock] = useState<{ time: string; date: string } | null>(
    null
  );

  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isCalibrating, setIsCalibrating] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const calibrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bestReadingRef = useRef<{
    lat: number;
    lng: number;
    accuracy: number;
    timestamp: number;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);

  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrStreamRef = useRef<MediaStream | null>(null);
  const [isScanningQr, setIsScanningQr] = useState(false);
  const [qrScanError, setQrScanError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<ScanSuccessResult | null>(
    null
  );

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const stopQrScanner = useCallback(() => {
    if (qrStreamRef.current) {
      qrStreamRef.current.getTracks().forEach((track) => track.stop());
      qrStreamRef.current = null;
    }
    setIsScanningQr(false);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (
      typeof navigator !== "undefined" &&
      navigator.geolocation &&
      watchIdRef.current !== null
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (calibrationTimerRef.current) {
      clearTimeout(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
  }, []);

  const requestGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError("Perangkat Anda tidak mendukung GPS.");
      return;
    }
    stopGpsWatch();
    bestReadingRef.current = null;
    setIsLocating(true);
    setIsCalibrating(true);
    setGpsError(null);

    calibrationTimerRef.current = setTimeout(() => {
      setIsLocating(false);
      setIsCalibrating(false);
    }, 6500);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextAcc = Math.round(pos.coords.accuracy);
        const nowTs = Date.now();
        const prev = bestReadingRef.current;

        // Ambil pembacaan terbaik (akurasi terkecil) atau perbarui jika sampel lama > 15 detik
        const shouldUpdate =
          !prev ||
          nextAcc <= prev.accuracy ||
          (nowTs - prev.timestamp > 15000 && nextAcc <= prev.accuracy + 15);

        if (shouldUpdate) {
          const reading = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: nextAcc,
            timestamp: nowTs,
          };
          bestReadingRef.current = reading;
          setCoords({
            lat: reading.lat,
            lng: reading.lng,
            accuracy: reading.accuracy,
          });
          setGpsError(null);
        }

        if (nextAcc <= 25) {
          setIsLocating(false);
          setIsCalibrating(false);
          if (calibrationTimerRef.current) {
            clearTimeout(calibrationTimerRef.current);
            calibrationTimerRef.current = null;
          }
        }
      },
      (err) => {
        setIsLocating(false);
        setIsCalibrating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError("Izin lokasi ditolak. Aktifkan GPS di pengaturan browser.");
        } else if (!bestReadingRef.current) {
          setGpsError("Gagal mendeteksi lokasi. Pastikan GPS aktif.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [stopGpsWatch]);

  const startSelfieCamera = useCallback(async () => {
    stopQrScanner();
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError(
        "Tidak dapat membuka kamera depan. Berikan izin kamera pada browser."
      );
    }
  }, [stopQrScanner]);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setNowClock({
        time: new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(now),
        date: new Intl.DateTimeFormat("id-ID", {
          timeZone: "Asia/Jakarta",
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(now),
      });
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    const timer = setTimeout(() => {
      requestGps();
    }, 0);
    return () => {
      clearInterval(interval);
      clearTimeout(timer);
      stopGpsWatch();
      stopCamera();
      stopQrScanner();
    };
  }, [requestGps, stopGpsWatch, stopCamera, stopQrScanner]);

  function captureSelfie() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    setSelfieDataUrl(dataUrl);
    stopCamera();
  }

  function parseScannedQrText(raw: string) {
    try {
      const url = new URL(raw);
      const b = url.searchParams.get("branch");
      const t = url.searchParams.get("token");
      if (b && t) {
        setBranchCode(b.toUpperCase());
        setToken(t);
        setQrScanError(null);
        setShowManualInput(false);
        return true;
      }
    } catch {
      const parts = raw.split("|");
      if (parts.length === 2 && parts[0] && parts[1]) {
        setBranchCode(parts[0].trim().toUpperCase());
        setToken(parts[1].trim());
        setQrScanError(null);
        setShowManualInput(false);
        return true;
      }
    }
    return false;
  }

  async function startQrScanner() {
    stopCamera();
    setQrScanError(null);

    if (typeof window === "undefined" || !("BarcodeDetector" in window)) {
      setQrScanError(
        "Browser ini belum mendukung scan otomatis. Silakan scan lewat kamera HP atau tempel link QR."
      );
      setShowManualInput(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      qrStreamRef.current = stream;
      setIsScanningQr(true);

      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector: new (opts: { formats: string[] }) => {
            detect: (
              source: HTMLVideoElement
            ) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;
      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });

      const scanLoop = async () => {
        if (!qrStreamRef.current || !qrVideoRef.current) return;
        try {
          if (qrVideoRef.current.readyState >= 2) {
            const codes = await detector.detect(qrVideoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const ok = parseScannedQrText(codes[0].rawValue);
              if (ok) {
                stopQrScanner();
                return;
              }
            }
          }
        } catch {
          // Continue scanning
        }
        if (qrStreamRef.current) {
          requestAnimationFrame(() => void scanLoop());
        }
      };

      setTimeout(() => {
        if (qrVideoRef.current && qrStreamRef.current) {
          qrVideoRef.current.srcObject = qrStreamRef.current;
          void scanLoop();
        }
      }, 100);
    } catch {
      setQrScanError("Gagal membuka kamera belakang untuk scan QR.");
      stopQrScanner();
    }
  }

  async function handleSubmitAttendance() {
    setSubmitError(null);
    if (!branchCode || !token) {
      setSubmitError("Silakan scan QR di layar Kiosk cabang terlebih dahulu.");
      return;
    }
    if (!coords) {
      setSubmitError("Lokasi GPS belum terdeteksi. Aktifkan GPS Anda.");
      return;
    }
    if (!selfieDataUrl) {
      setSubmitError("Ambil foto selfie terlebih dahulu sebelum mengirim.");
      return;
    }

    setIsSubmitting(true);
    try {
      let deviceId = window.localStorage.getItem("hris_device_id");
      if (!deviceId) {
        deviceId =
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem("hris_device_id", deviceId);
      }

      const res = await fetch("/api/attendance/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchCode,
          token,
          latitude: coords.lat,
          longitude: coords.lng,
          selfieDataUrl,
          deviceId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error ?? "Gagal memverifikasi absensi.");
        return;
      }

      const scanData = data as ScanSuccessResult;
      setSuccessResult(scanData);
      setLiveStatus((prev) =>
        scanData.action === "CLOCK_IN"
          ? {
              ...prev,
              clockedIn: true,
              clockInTime: scanData.timestamp,
            }
          : {
              ...prev,
              clockedOut: true,
              clockOutTime: scanData.timestamp,
            }
      );
      router.refresh();
    } catch {
      setSubmitError("Koneksi gagal. Periksa jaringan Anda dan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const isDoneToday = liveStatus.clockedIn && liveStatus.clockedOut;
  const qrReady = Boolean(branchCode && token);
  const gpsReady = Boolean(coords);
  const selfieReady = Boolean(selfieDataUrl);
  const completedSteps = [qrReady, gpsReady, selfieReady].filter(Boolean).length;
  const allReady = qrReady && gpsReady && selfieReady && !isDoneToday;

  const roleLabel = ROLE_LABELS[user.role] ?? user.role;
  const statusLabel =
    liveStatus.clockedIn && !liveStatus.clockedOut
      ? "Siap Absen Pulang"
      : isDoneToday
      ? "Absensi Hari Ini Selesai"
      : "Siap Absen Masuk";

  const activeBranchCode = (branchCode || user.branchCode || "").toUpperCase();
  const targetBranch =
    branches.find((b) => b.code.toUpperCase() === activeBranchCode) ?? null;
  const liveGeofence =
    coords && targetBranch
      ? isWithinGeofence(
          coords.lat,
          coords.lng,
          targetBranch.latitude,
          targetBranch.longitude,
          targetBranch.geofenceRadiusMeters
        )
      : null;

  const gpsAccuracyTone = coords
    ? coords.accuracy <= 30
      ? {
          text: "Sinyal Akurat",
          cls: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
        }
      : coords.accuracy <= 100
      ? {
          text: "Akurasi Cukup",
          cls: "bg-amber-50 text-amber-700 border-amber-200/80",
        }
      : {
          text: "Sinyal Lemah",
          cls: "bg-rose-50 text-rose-700 border-rose-200/80",
        }
    : null;

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-slate-900 pb-28">
      {/* Frosted Top Navigation Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-md px-4 h-14 flex items-center justify-between gap-3">
          <BrandLogo
            systemName={systemSettings.systemName}
            logoUrl={systemSettings.logoUrl}
            subtitle="Presensi Karyawan"
          />
          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
              {roleLabel}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pt-4 space-y-4">
        {/* Executive Obsidian Hero Status Card */}
        <section className="relative overflow-hidden rounded-2xl bg-[#0B1120] p-5 text-white shadow-lg shadow-slate-900/10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/[0.04]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-emerald-400/[0.06]"
          />

          <div className="relative space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-400">
                  {nowClock?.date ?? "Presensi Harian"}
                </p>
                <h1 className="mt-0.5 text-base font-bold tracking-tight text-white truncate">
                  {user.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
                  {user.position && (
                    <span className="inline-flex items-center rounded-md bg-white/[0.07] px-2 py-0.5 text-slate-200">
                      {user.position}
                    </span>
                  )}
                  {user.branchName && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-white/[0.07] px-2 py-0.5 text-slate-300">
                      <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                      <span className="truncate">{user.branchName}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-white backdrop-blur-xs">
                  <Clock className="h-3.5 w-3.5 text-amber-300" />
                  <span>{nowClock ? `${nowClock.time} WIB` : "--:--:--"}</span>
                </div>
              </div>
            </div>

            {/* Status Pill & Clock-in/out chips */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  isDoneToday
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                    : liveStatus.clockedIn
                    ? "bg-amber-500/20 text-amber-200 border border-amber-400/30"
                    : "bg-sky-500/20 text-sky-200 border border-sky-400/30"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isDoneToday
                      ? "bg-emerald-400"
                      : liveStatus.clockedIn
                      ? "bg-amber-400"
                      : "bg-sky-400"
                  }`}
                />
                {statusLabel}
              </span>

              <div className="flex items-center gap-3 text-[11px] text-slate-300 tabular-nums">
                <span>
                  Masuk:{" "}
                  <strong className="text-white font-semibold">
                    {formatClock(liveStatus.clockInTime)}
                  </strong>
                </span>
                <span className="text-slate-600">|</span>
                <span>
                  Pulang:{" "}
                  <strong className="text-white font-semibold">
                    {formatClock(liveStatus.clockOutTime)}
                  </strong>
                </span>
              </div>
            </div>

            {/* 3-Step Verification Progress Bar */}
            {!successResult && !isDoneToday && (
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400 font-medium">
                    Kelengkapan Verifikasi
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      allReady ? "text-emerald-300" : "text-slate-200"
                    }`}
                  >
                    {completedSteps}/3 Siap
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      qrReady ? "bg-emerald-400" : "bg-white/15"
                    }`}
                  />
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      gpsReady ? "bg-emerald-400" : "bg-white/15"
                    }`}
                  />
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      selfieReady ? "bg-emerald-400" : "bg-white/15"
                    }`}
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {successResult ? (
          /* Digital Attendance Receipt Card */
          <section className="rounded-2xl border border-emerald-200/80 bg-white p-6 shadow-xs space-y-5">
            <div className="text-center space-y-2.5">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="h-3 w-3" />
                  Terverifikasi Sistem
                </span>
                <h2 className="mt-2 text-lg font-bold text-slate-950">
                  {successResult.action === "CLOCK_IN"
                    ? "Absen Masuk Berhasil"
                    : "Absen Pulang Berhasil"}
                </h2>
                <p className="text-xs text-slate-500">
                  {successResult.branchName}
                  {successResult.shiftName
                    ? ` • ${successResult.shiftName}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200/70">
                <div className="text-[11px] font-medium text-slate-500">
                  Ketepatan Waktu
                </div>
                <div
                  className={`mt-1 text-xs font-bold ${
                    successResult.lateMinutes > 0
                      ? "text-amber-600"
                      : "text-emerald-600"
                  }`}
                >
                  {successResult.lateMinutes > 0
                    ? `Terlambat ${successResult.lateMinutes} menit`
                    : "Tepat Waktu"}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200/70">
                <div className="text-[11px] font-medium text-slate-500">
                  Jarak Geofence
                </div>
                <div className="mt-1 text-xs font-bold text-slate-900 tabular-nums">
                  {Math.round(successResult.distanceMeters)}m /{" "}
                  {successResult.radiusMeters}m
                </div>
              </div>
            </div>

            <Link
              href="/employee"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B1120] py-3 text-xs font-semibold text-white hover:bg-slate-800 transition shadow-xs"
            >
              <span>Lihat Riwayat Kehadiran</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </section>
        ) : (
          <div className="space-y-3">
            {/* STEP 1: QR KIOSK */}
            <section
              className={`rounded-2xl border bg-white p-4 shadow-xs transition-all space-y-3.5 ${
                qrReady
                  ? "border-emerald-200/90 ring-1 ring-emerald-500/10"
                  : "border-slate-200/80"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
                      qrReady
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    {qrReady ? <Check className="h-4 w-4" /> : "1"}
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-950">
                      Scan QR Kiosk
                    </h2>
                    <p className="text-xs text-slate-500">
                      {qrReady
                        ? `QR cabang ${branchCode} siap diverifikasi`
                        : "Pindai kode QR pada layar Kiosk cabang"}
                    </p>
                  </div>
                </div>
                {qrReady ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {branchCode}
                  </span>
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-50 text-slate-400 border border-slate-200/60">
                    <QrCode className="h-4 w-4" />
                  </span>
                )}
              </div>

              {isScanningQr ? (
                <div className="space-y-2.5">
                  <div className="relative overflow-hidden rounded-xl bg-slate-950">
                    <video
                      ref={qrVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-52 object-cover"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="h-36 w-36 rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(11,17,32,0.45)]" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={stopQrScanner}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    Tutup Kamera QR
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => void startQrScanner()}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      qrReady
                        ? "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                        : "border border-slate-300/90 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50 shadow-2xs"
                    }`}
                  >
                    <ScanLine className="h-4 w-4 text-blue-600" />
                    <span>
                      {qrReady ? "Pindai Ulang QR Kiosk" : "Buka Kamera Scan QR"}
                    </span>
                  </button>

                  {!qrReady && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setShowManualInput((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition cursor-pointer"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>
                          {showManualInput
                            ? "Sembunyikan input manual"
                            : "Atau tempel link QR manual"}
                        </span>
                      </button>
                    </div>
                  )}

                  {showManualInput && !qrReady && (
                    <div className="flex gap-2 rounded-xl bg-slate-50 p-2 border border-slate-200/80">
                      <input
                        type="text"
                        value={manualInput}
                        onChange={(e) => setManualInput(e.target.value)}
                        placeholder="Tempel URL atau kode QR di sini..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!parseScannedQrText(manualInput.trim())) {
                            setQrScanError("Link QR tidak valid.");
                          }
                        }}
                        className="rounded-lg bg-[#0B1120] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                      >
                        Pakai
                      </button>
                    </div>
                  )}
                </div>
              )}

              {qrScanError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200/80 rounded-xl p-2.5">
                  {qrScanError}
                </p>
              )}
            </section>

            {/* STEP 2: LOKASI GPS */}
            <section
              className={`rounded-2xl border bg-white p-4 shadow-xs transition-all space-y-3 ${
                gpsReady
                  ? "border-emerald-200/90 ring-1 ring-emerald-500/10"
                  : "border-slate-200/80"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
                      gpsReady
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    {gpsReady ? <Check className="h-4 w-4" /> : "2"}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-slate-950">
                        Lokasi GPS
                      </h2>
                      {gpsAccuracyTone && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${gpsAccuracyTone.cls}`}
                        >
                          <Navigation className="h-2.5 w-2.5" />
                          {gpsAccuracyTone.text}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 truncate">
                      {coords
                        ? isCalibrating
                          ? `Mengkalibrasi presisi... (±${coords.accuracy}m)`
                          : `Terdeteksi • Akurasi ±${coords.accuracy}m`
                        : gpsError
                        ? gpsError
                        : "Mendeteksi koordinat perangkat..."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={requestGps}
                  disabled={isLocating}
                  title="Kalibrasi ulang GPS"
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 transition cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLocating ? "animate-spin" : ""}`}
                  />
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                </button>
              </div>

              {coords && (
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5 space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>Koordinat Perangkat</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
                    </span>
                  </div>

                  {liveGeofence && targetBranch && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70">
                      <span className="text-slate-600 truncate">
                        Jarak ke {targetBranch.code}
                      </span>
                      <span
                        className={`font-semibold tabular-nums shrink-0 ${
                          liveGeofence.withinRadius
                            ? "text-emerald-700"
                            : "text-rose-600"
                        }`}
                      >
                        {Math.round(liveGeofence.distanceMeters)}m /{" "}
                        {liveGeofence.radiusMeters}m{" "}
                        {liveGeofence.withinRadius
                          ? "(Dalam Radius)"
                          : "(Di Luar Radius)"}
                      </span>
                    </div>
                  )}

                  {coords.accuracy > 50 && (
                    <p className="pt-1.5 border-t border-slate-200/70 text-[10px] leading-relaxed text-amber-700">
                      Akurasi ±{coords.accuracy}m biasanya berasal dari lokasi
                      Wi-Fi/IP browser laptop atau sinyal dalam ruangan. Gunakan
                      HP dengan GPS aktif di area terbuka untuk akurasi ±5–20m.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* STEP 3: SELFIE */}
            <section
              className={`rounded-2xl border bg-white p-4 shadow-xs transition-all space-y-3.5 ${
                selfieReady
                  ? "border-emerald-200/90 ring-1 ring-emerald-500/10"
                  : "border-slate-200/80"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors ${
                      selfieReady
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white"
                    }`}
                  >
                    {selfieReady ? <Check className="h-4 w-4" /> : "3"}
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-slate-950">
                      Foto Wajah (Selfie)
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selfieReady
                        ? "Foto wajah siap dilampirkan"
                        : "Ambil foto langsung dari kamera depan"}
                    </p>
                  </div>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-50 text-slate-400 border border-slate-200/60">
                  <Camera className="h-4 w-4" />
                </span>
              </div>

              {selfieDataUrl ? (
                <div className="space-y-2.5">
                  <div className="relative overflow-hidden rounded-xl border border-slate-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selfieDataUrl}
                      alt="Preview Selfie"
                      className="w-full h-56 object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-emerald-600/90 backdrop-blur-xs px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs">
                      <Check className="h-3 w-3" />
                      Foto Tersimpan
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelfieDataUrl(null);
                      void startSelfieCamera();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Ambil Ulang Foto</span>
                  </button>
                </div>
              ) : cameraActive ? (
                <div className="space-y-2.5">
                  <div className="relative overflow-hidden rounded-xl bg-slate-950">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-56 object-cover -scale-x-100"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="h-40 w-32 rounded-full border-2 border-dashed border-white/60" />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={captureSelfie}
                      className="col-span-2 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1120] py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer shadow-xs"
                    >
                      <Camera className="h-4 w-4 text-amber-300" />
                      <span>Ambil Foto Sekarang</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void startSelfieCamera()}
                  className="group w-full py-7 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 flex flex-col items-center justify-center gap-2 text-slate-600 hover:border-slate-400 hover:bg-slate-100/80 transition cursor-pointer"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-slate-200 shadow-2xs group-hover:scale-105 transition-transform">
                    <Camera className="h-5 w-5 text-slate-700" />
                  </span>
                  <div className="text-center">
                    <span className="block text-xs font-semibold text-slate-800">
                      Buka Kamera Selfie
                    </span>
                    <span className="block text-[11px] text-slate-400 mt-0.5">
                      Pastikan wajah terlihat jelas dan cukup cahaya
                    </span>
                  </div>
                </button>
              )}

              {cameraError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                  {cameraError}
                </p>
              )}
            </section>
          </div>
        )}

        {!successResult && submitError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{submitError}</span>
          </div>
        )}

        {!successResult && (
          <button
            type="button"
            disabled={isSubmitting || isDoneToday}
            onClick={() => void handleSubmitAttendance()}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold transition cursor-pointer ${
              allReady
                ? "bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-600/20"
                : "bg-[#0B1120] text-white hover:bg-slate-800 shadow-sm"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {isDoneToday ? (
              "Absensi Hari Ini Sudah Lengkap"
            ) : isSubmitting ? (
              "Memverifikasi Kehadiran..."
            ) : liveStatus.clockedIn ? (
              <>
                <span>Kirim Absen Pulang</span>
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                <span>Kirim Absen Masuk</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        )}
      </main>

      {/* Sleek Docked Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto max-w-md grid grid-cols-3 h-16 px-3 py-1.5 gap-1.5">
          <Link
            href="/employee"
            className="flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-900 transition"
          >
            <ClipboardList className="h-4 w-4" />
            <span>Riwayat</span>
          </Link>

          <Link
            href="/employee/scan"
            className="flex flex-col items-center justify-center gap-1 rounded-xl bg-[#0B1120] text-[11px] font-semibold text-white shadow-xs"
          >
            <QrCode className="h-4 w-4 text-amber-300" />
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
