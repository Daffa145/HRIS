import { getWaGatewayConfig, type WaGatewayConfig } from "@/lib/wa-settings";

/**
 * WhatsApp normalization & delivery utilities.
 *
 * Supports:
 * 1. Automatic gateway delivery from database UI settings OR `.env` (`WA_GATEWAY_URL` + `WA_GATEWAY_TOKEN`)
 *    (compatible with Fonnte `/send`, Wablas `/api/send-message`, or generic Bearer JSON gateways).
 * 2. Direct `https://wa.me/62...` link generation for 1-click manual sending fallback.
 */

export function normalizeWaNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("0")) {
    digits = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    digits = "62" + digits;
  }

  if (digits.length < 10 || digits.length > 15) {
    return null;
  }
  return digits;
}

export function buildWaMeLink(phone: string, text: string): string | null {
  const normalized = normalizeWaNumber(phone);
  if (!normalized) return null;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export async function resolveWaGateway(): Promise<WaGatewayConfig> {
  return getWaGatewayConfig();
}

export interface WaSendResult {
  ok: boolean;
  error?: string;
}

/**
 * Send a WhatsApp text message via configured gateway (DB config or `.env`).
 * Works out-of-the-box with Fonnte (`https://api.fonnte.com/send`),
 * Wablas (`https://<domain>.wablas.com/api/send-message`), or any JSON REST gateway.
 */
export async function sendWhatsAppViaGateway(
  phone: string,
  message: string,
  overrideConfig?: { url: string; token: string }
): Promise<WaSendResult> {
  const resolved = overrideConfig ?? (await getWaGatewayConfig());
  const gatewayUrl = resolved.url?.trim();
  const gatewayToken = resolved.token?.trim();

  if (!gatewayUrl || !gatewayToken) {
    return { ok: false, error: "WA Gateway belum dikonfigurasi." };
  }

  const normalized = normalizeWaNumber(phone);
  if (!normalized) {
    return { ok: false, error: "Nomor WhatsApp tidak valid." };
  }

  try {
    const lowerUrl = gatewayUrl.toLowerCase();
    const usesRawAuth = lowerUrl.includes("fonnte") || lowerUrl.includes("wablas");
    const res = await fetch(gatewayUrl, {
      method: "POST",
      headers: {
        Authorization: usesRawAuth ? gatewayToken : `Bearer ${gatewayToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        target: normalized,
        phone: normalized,
        message,
        countryCode: "62",
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Gateway HTTP ${res.status}${txt ? `: ${txt.slice(0, 120)}` : ""}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Gagal menghubungi WA Gateway.",
    };
  }
}
