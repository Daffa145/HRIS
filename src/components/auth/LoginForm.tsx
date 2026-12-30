"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";

interface LoginFormProps {
  nextPath?: string | null;
  showDemoAccounts?: boolean;
}

const DEMO_ACCOUNTS = [
  { label: "Owner", role: "SUPER_ADMIN", email: "owner@hris.local" },
  { label: "HR Admin", role: "HR_ADMIN", email: "hr@hris.local" },
  { label: "SPV Jakarta", role: "BRANCH_MANAGER", email: "spv.jkt@hris.local" },
  { label: "Karyawan", role: "EMPLOYEE", email: "karyawan@hris.local" },
];

export function LoginForm({
  nextPath,
  showDemoAccounts = false,
}: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [requires2fa, setRequires2fa] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(requires2fa ? { totpCode } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal login. Periksa kembali kredensial Anda.");
        return;
      }

      if (data.requires2fa) {
        setRequires2fa(true);
        return;
      }

      const target =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : (data.redirectTo as string) || "/employee/scan";

      router.push(target);
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Masuk ke Akun Anda
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Gunakan email perusahaan untuk mengakses portal karyawan atau
          dashboard cabang.
        </p>
      </div>

      {error && (
        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              disabled={requires2fa}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@perusahaan.com"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/15 disabled:bg-slate-50 transition"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              disabled={requires2fa}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/15 disabled:bg-slate-50 transition"
            />
          </div>
        </div>

        {requires2fa && (
          <div>
            <label
              htmlFor="totpCode"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Kode 2FA Authenticator (6 digit)
            </label>
            <div className="relative">
              <ShieldCheck className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-600" />
              <input
                id="totpCode"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                autoFocus
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-blue-500 bg-white py-2.5 pl-10 pr-4 font-mono text-sm tracking-widest text-slate-900 focus:outline-none focus:ring-3 focus:ring-blue-600/20"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-600 disabled:opacity-60 disabled:cursor-not-allowed transition cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
              Memverifikasi...
            </>
          ) : requires2fa ? (
            <>
              Verifikasi 2FA &amp; Masuk
              <ArrowRight className="h-4 w-4" />
            </>
          ) : (
            <>
              Masuk
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      {showDemoAccounts && (
        <div className="mt-8 pt-6 border-t border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">
              Akun Uji Coba (Dev Only)
            </span>
            <span className="font-mono">HrisDemo#2026</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword("HrisDemo#2026");
                  setRequires2fa(false);
                  setTotpCode("");
                  setError(null);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-blue-300 hover:bg-blue-50/50 transition cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-800">
                  {acc.label}
                </div>
                <div className="truncate font-mono text-[10px] text-slate-500">
                  {acc.email}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
