"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { SettingsTab } from "../tabs/SettingsTab";
import type { CurrentAdminUser, StorageStatus, SystemSettingsState } from "../types";

interface SettingsPageClientProps {
  currentUser: CurrentAdminUser;
  initialSettings: SystemSettingsState;
  storageStatus: StorageStatus;
}

export function SettingsPageClient({
  currentUser,
  initialSettings,
  storageStatus,
}: SettingsPageClientProps) {
  const router = useRouter();
  const [settings, setSettings] = useState(initialSettings);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(Boolean(currentUser.twoFactorEnabled));
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  function showFeedback(type: "success" | "error", text: string) {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl px-4 py-3 text-xs font-medium ${
            feedback.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <XCircle className="h-4 w-4" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      <SettingsTab
        currentUser={{ ...currentUser, twoFactorEnabled }}
        systemSettings={settings}
        storageStatus={storageStatus}
        onSystemSettingsChange={(next) => {
          setSettings(next);
          router.refresh();
        }}
        onTwoFactorChange={(enabled) => {
          setTwoFactorEnabled(enabled);
          router.refresh();
        }}
        onFeedback={showFeedback}
      />
    </div>
  );
}
