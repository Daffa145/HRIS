import { createHmac, timingSafeEqual } from "crypto";

export const QR_WINDOW_SECONDS = 30;
/**
 * Toleransi 1 jendela sebelumnya (30 detik) agar scan di detik ke-29
 * tidak gagal akibat jeda jaringan atau pergantian rotasi di layar Kiosk.
 */
export const QR_ALLOWED_PAST_WINDOWS = 1;

export interface QrWindowInfo {
  windowIndex: number;
  windowStartMs: number;
  expiresAtMs: number;
  remainingSeconds: number;
}

export interface GeneratedQrToken {
  token: string;
  branchCode: string;
  windowIndex: number;
  expiresAt: string;
  remainingSeconds: number;
}

export interface VerifyQrResult {
  valid: boolean;
  reason?: string;
  windowOffset?: number;
}

export function getQrWindowInfo(nowMs: number = Date.now()): QrWindowInfo {
  const windowMs = QR_WINDOW_SECONDS * 1000;
  const windowIndex = Math.floor(nowMs / windowMs);
  const windowStartMs = windowIndex * windowMs;
  const expiresAtMs = (windowIndex + 1) * windowMs;
  const remainingSeconds = Math.max(
    1,
    Math.ceil((expiresAtMs - nowMs) / 1000)
  );

  return {
    windowIndex,
    windowStartMs,
    expiresAtMs,
    remainingSeconds,
  };
}

function computeSignature(
  branchCode: string,
  windowIndex: number,
  secretKey: string
): string {
  const payload = `${branchCode.toUpperCase()}:${windowIndex}`;
  return createHmac("sha256", secretKey).update(payload).digest("hex");
}

export function generateQrToken(
  branchCode: string,
  secretKey: string,
  nowMs: number = Date.now()
): GeneratedQrToken {
  const normalizedCode = branchCode.trim().toUpperCase();
  const { windowIndex, expiresAtMs, remainingSeconds } =
    getQrWindowInfo(nowMs);
  const signature = computeSignature(normalizedCode, windowIndex, secretKey);

  return {
    token: `${windowIndex}.${signature}`,
    branchCode: normalizedCode,
    windowIndex,
    expiresAt: new Date(expiresAtMs).toISOString(),
    remainingSeconds,
  };
}

export function verifyQrToken(
  branchCode: string,
  token: string,
  secretKey: string,
  nowMs: number = Date.now()
): VerifyQrResult {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "Token QR tidak ditemukan." };
  }

  const parts = token.trim().split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "Format token QR tidak valid." };
  }

  const [windowIndexRaw, providedSignature] = parts;
  const tokenWindow = Number(windowIndexRaw);

  if (
    !Number.isInteger(tokenWindow) ||
    tokenWindow <= 0 ||
    !/^[a-f0-9]{64}$/i.test(providedSignature)
  ) {
    return { valid: false, reason: "Struktur token QR tidak valid." };
  }

  const { windowIndex: currentWindow } = getQrWindowInfo(nowMs);
  const windowOffset = currentWindow - tokenWindow;

  if (windowOffset < 0 || windowOffset > QR_ALLOWED_PAST_WINDOWS) {
    return {
      valid: false,
      reason: "Token QR sudah kedaluwarsa. Silakan scan ulang QR terbaru.",
    };
  }

  const expectedSignature = computeSignature(
    branchCode.trim().toUpperCase(),
    tokenWindow,
    secretKey
  );

  const providedBuffer = Buffer.from(providedSignature.toLowerCase(), "hex");
  const expectedBuffer = Buffer.from(expectedSignature.toLowerCase(), "hex");

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return { valid: false, reason: "Signature token QR tidak cocok." };
  }

  return {
    valid: true,
    windowOffset,
  };
}
