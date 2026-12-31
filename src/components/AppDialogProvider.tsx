"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, Trash2, X } from "lucide-react";

type DialogTone = "danger" | "warning" | "info" | "success" | "error";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface AlertOptions {
  title: string;
  message: string;
  okLabel?: string;
  tone?: DialogTone;
}

interface ActiveDialog {
  kind: "confirm" | "alert";
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: DialogTone;
  resolve: (value: boolean) => void;
}

interface AppDialogContextValue {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  alert: (opts: AlertOptions) => Promise<void>;
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null);

const TONE_META: Record<
  DialogTone,
  {
    icon: typeof Trash2;
    iconWrap: string;
    confirmBtn: string;
  }
> = {
  danger: {
    icon: Trash2,
    iconWrap: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
    confirmBtn: "bg-rose-600 text-white hover:bg-rose-700 shadow-xs",
  },
  error: {
    icon: AlertTriangle,
    iconWrap: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
    confirmBtn: "bg-[#0B1120] text-white hover:bg-slate-800 shadow-xs",
  },
  warning: {
    icon: AlertTriangle,
    iconWrap: "bg-amber-50 text-amber-600 ring-1 ring-amber-200/80",
    confirmBtn: "bg-amber-600 text-white hover:bg-amber-700 shadow-xs",
  },
  success: {
    icon: CheckCircle2,
    iconWrap: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80",
    confirmBtn: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs",
  },
  info: {
    icon: Info,
    iconWrap: "bg-slate-100 text-slate-800 ring-1 ring-slate-200/80",
    confirmBtn: "bg-[#0B1120] text-white hover:bg-slate-800 shadow-xs",
  },
};

export function AppDialogProvider({ children }: { children: React.ReactNode }) {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const activeResolveRef = useRef<((value: boolean) => void) | null>(null);

  const closeDialog = useCallback((result: boolean) => {
    const res = activeResolveRef.current;
    activeResolveRef.current = null;
    setDialog(null);
    res?.(result);
  }, []);

  const confirm = useCallback((opts: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      if (activeResolveRef.current) {
        activeResolveRef.current(false);
      }
      activeResolveRef.current = resolve;
      setDialog({
        kind: "confirm",
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.confirmLabel ?? "Ya, Lanjutkan",
        cancelLabel: opts.cancelLabel ?? "Batal",
        tone: opts.tone ?? "danger",
        resolve,
      });
    });
  }, []);

  const alert = useCallback((opts: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      if (activeResolveRef.current) {
        activeResolveRef.current(false);
      }
      activeResolveRef.current = () => resolve();
      setDialog({
        kind: "alert",
        title: opts.title,
        message: opts.message,
        confirmLabel: opts.okLabel ?? "Mengerti",
        cancelLabel: "Tutup",
        tone: opts.tone ?? "error",
        resolve: () => resolve(),
      });
    });
  }, []);

  useEffect(() => {
    if (!dialog) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        closeDialog(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, closeDialog]);

  const meta = dialog ? TONE_META[dialog.tone] : null;
  const Icon = meta?.icon;

  return (
    <AppDialogContext.Provider value={{ confirm, alert }}>
      {children}
      <AnimatePresence>
        {dialog && meta && Icon && (
          <motion.div
            key="app-dialog-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => closeDialog(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
          >
            <motion.div
              key="app-dialog-card"
              role="dialog"
              aria-modal="true"
              aria-labelledby="app-dialog-title"
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconWrap}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <h3
                      id="app-dialog-title"
                      className="text-sm font-bold text-slate-900"
                    >
                      {dialog.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {dialog.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => closeDialog(false)}
                  aria-label="Tutup dialog"
                  className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5">
                {dialog.kind === "confirm" && (
                  <button
                    type="button"
                    onClick={() => closeDialog(false)}
                    className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    {dialog.cancelLabel}
                  </button>
                )}
                <button
                  type="button"
                  autoFocus
                  onClick={() => closeDialog(true)}
                  className={`h-9 rounded-lg px-4 text-xs font-semibold transition cursor-pointer ${meta.confirmBtn}`}
                >
                  {dialog.confirmLabel}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppDialogContext.Provider>
  );
}

export function useAppDialog(): AppDialogContextValue {
  const ctx = useContext(AppDialogContext);
  if (!ctx) {
    throw new Error("useAppDialog must be used inside AppDialogProvider.");
  }
  return ctx;
}
