import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Building2, CheckCircle2 } from "lucide-react";
import { getSessionUser } from "@/lib/auth";
import { getSystemSettings } from "@/lib/settings";
import { LoginForm } from "@/components/auth/LoginForm";
import { BrandLogo } from "@/components/BrandLogo";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const user = await getSessionUser();
  const { next } = await searchParams;

  if (user) {
    if (next && next.startsWith("/") && !next.startsWith("//")) {
      redirect(next);
    }
    redirect(user.role === "EMPLOYEE" ? "/employee/scan" : "/admin");
  }

  return (
    <LoginForm
      nextPath={next ?? null}
      showDemoAccounts={process.env.NODE_ENV !== "production"}
    />
  );
}

async function LoginBrand() {
  const settings = await getSystemSettings();
  return (
    <Link href="/" className="inline-flex hover:opacity-90 transition">
      <BrandLogo
        systemName={settings.systemName}
        logoUrl={settings.logoUrl}
        dark
      />
    </Link>
  );
}

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F4F5F7]">
      {/* Left Editorial Brand Panel */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0B1120] border-r border-slate-800 text-white p-10">
        <div>
          <Suspense
            fallback={
              <Link href="/" className="inline-flex">
                <BrandLogo systemName="KaryaSync HRIS" dark />
              </Link>
            }
          >
            <LoginBrand />
          </Suspense>
        </div>

        <div className="space-y-6 max-w-md">
          <h2 className="text-3xl font-bold tracking-tight leading-snug">
            Satu sistem untuk seluruh operasional cabang &amp; shift kerja.
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Kelola absensi karyawan lapangan, jadwal shift produksi, hingga
            pengawasan multi-lokasi dengan kontrol akses berbasis peran.
          </p>

          <ul className="space-y-3 pt-2 text-xs text-slate-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              Dynamic QR Code Kiosk dengan rotasi otomatis 30 detik
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              Validasi GPS Geofencing &amp; Live Camera Selfie
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              Audit Log tercatat untuk setiap perubahan sensitif
            </li>
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Building2 className="h-4 w-4" />
          <span>Multi-Branch Operational Platform</span>
        </div>
      </aside>

      {/* Right Form Panel */}
      <main className="lg:col-span-7 flex flex-col justify-center items-center px-6 py-12 bg-white">
        <div className="w-full max-w-sm mb-8">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Beranda
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="w-full max-w-sm h-80 rounded-2xl bg-slate-100 animate-pulse" />
          }
        >
          <LoginContent searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
