import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowUpRight,
  Camera,
  Clock,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { BrandLogo } from "@/components/BrandLogo";

interface PublicBranch {
  id: string;
  code: string;
  name: string;
  address: string | null;
  geofenceRadiusMeters: number;
  _count: { shifts: number };
}

async function BranchDirectory() {
  await connection();
  let branches: PublicBranch[] = [];
  let dbOnline = true;

  try {
    branches = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        geofenceRadiusMeters: true,
        _count: { select: { shifts: true } },
      },
    });
  } catch {
    dbOnline = false;
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-950">
            Terminal Kiosk Cabang
          </h2>
          <p className="text-xs text-slate-500">
            Pilih lokasi cabang untuk membuka layar QR Code absensi real-time.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-2xs">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              dbOnline ? "bg-emerald-500" : "bg-rose-500"
            }`}
          />
          {dbOnline ? `${branches.length} lokasi aktif` : "Database offline"}
        </span>
      </div>

      {branches.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center text-xs text-slate-500 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          Belum ada cabang terdaftar. Silakan hubungi pengelola sistem.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {branches.map((branch) => (
            <div
              key={branch.id}
              className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-6px_rgba(15,23,42,0.04)] hover:border-slate-300 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B1120] px-2.5 py-1 font-mono text-[11px] font-semibold text-white">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {branch.code}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {branch._count.shifts} Shift
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-950">
                    {branch.name}
                  </h3>
                  {branch.address && (
                    <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">
                      {branch.address}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  Geofence {branch.geofenceRadiusMeters}m
                </span>

                <Link
                  href={`/kiosk/${branch.code}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition shrink-0"
                >
                  <QrCode className="h-3.5 w-3.5 text-amber-300" />
                  Buka Kiosk
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

async function HomeHeaderBrand() {
  await connection();
  const settings = await getSystemSettings();
  return (
    <Link href="/">
      <BrandLogo systemName={settings.systemName} logoUrl={settings.logoUrl} />
    </Link>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F4F5F7] text-slate-900 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 h-16 flex items-center justify-between">
          <Suspense
            fallback={
              <Link href="/">
                <BrandLogo systemName="KaryaSync HRIS" />
              </Link>
            }
          >
            <HomeHeaderBrand />
          </Suspense>

          <div className="flex items-center gap-2.5">
            <Link
              href="/employee/scan"
              className="rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              Absen Mobile
            </Link>
            <Link
              href="/login"
              className="rounded-xl bg-[#0B1120] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition shadow-xs"
            >
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10 space-y-10">
        {/* Hero Card */}
        <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-10 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_12px_32px_-8px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div className="space-y-3 max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Sistem Operasional &amp; Kehadiran Multi-Cabang
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 leading-tight">
                Presensi Akurat untuk Kantor, Pabrik &amp; Outlet.
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Kelola jadwal shift kerja, catat kehadiran harian dengan verifikasi
                QR Dinamis 30 detik, GPS geofencing, dan kamera selfie langsung.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/employee/scan"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0B1120] px-5 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition shadow-sm"
              >
                <Smartphone className="h-4 w-4 text-amber-300" />
                Absen Sekarang
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Portal Karyawan
              </Link>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-6">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">QR Dinamis 30 Detik</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Token TOTP HMAC-SHA256 berganti otomatis mencegah titip absen.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <MapPin className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">GPS Geofencing</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Validasi radius lokasi cabang &amp; deteksi anomali fake GPS.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Camera className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">Live Camera Selfie</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Verifikasi wajah langsung dari kamera perangkat di lokasi kerja.
                </p>
              </div>
            </div>
          </div>
        </section>

        <Suspense
          fallback={
            <div className="h-56 rounded-2xl border border-slate-200 bg-white animate-pulse" />
          }
        >
          <BranchDirectory />
        </Suspense>
      </main>
    </div>
  );
}
