import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { generateQrToken } from "@/lib/qr-totp";
import { getSystemSettings } from "@/lib/settings";

const querySchema = z.object({
  branchCode: z
    .string()
    .trim()
    .min(2, "Kode cabang minimal 2 karakter.")
    .max(32, "Kode cabang maksimal 32 karakter.")
    .regex(/^[A-Za-z0-9_-]+$/, "Format kode cabang tidak valid."),
});

export async function GET(request: NextRequest) {
  const rawBranchCode = request.nextUrl.searchParams.get("branchCode") ?? "";
  const parsed = querySchema.safeParse({ branchCode: rawBranchCode });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Parameter branchCode tidak valid.",
      },
      { status: 400 }
    );
  }

  const normalizedCode = parsed.data.branchCode.toUpperCase();

  try {
    const branch = await prisma.branch.findFirst({
      where: {
        code: normalizedCode,
        isActive: true,
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        geofenceRadiusMeters: true,
        timezone: true,
        qrSecretKey: true,
      },
    });

    if (!branch) {
      return NextResponse.json(
        {
          error: `Cabang '${normalizedCode}' tidak ditemukan atau sedang nonaktif.`,
        },
        { status: 404 }
      );
    }

    const nowMs = Date.now();
    const secret =
      branch.qrSecretKey ||
      process.env.QR_FALLBACK_SECRET ||
      "dev-hris-qr-fallback-secret";

    const qr = generateQrToken(branch.code, secret, nowMs);
    const settings = await getSystemSettings();
    const baseUrl =
      settings.appUrl && settings.appUrl !== "http://localhost:3000"
        ? settings.appUrl
        : request.nextUrl.origin;
    const scanUrl = `${baseUrl}/employee/scan?branch=${encodeURIComponent(
      branch.code
    )}&token=${encodeURIComponent(qr.token)}`;

    return NextResponse.json(
      {
        branch: {
          id: branch.id,
          code: branch.code,
          name: branch.name,
          address: branch.address,
          geofenceRadiusMeters: branch.geofenceRadiusMeters,
          timezone: branch.timezone,
        },
        token: qr.token,
        scanUrl,
        windowIndex: qr.windowIndex,
        expiresAt: qr.expiresAt,
        remainingSeconds: qr.remainingSeconds,
        serverTime: new Date(nowMs).toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control":
            "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
        },
      }
    );
  } catch {
    console.warn("[GET /api/qr/token] Database PostgreSQL belum dapat dijangkau.");
    return NextResponse.json(
      {
        error:
          "Gagal terhubung ke database PostgreSQL untuk membuat token QR. Pastikan PostgreSQL aktif dan migrasi sudah dijalankan.",
      },
      { status: 503 }
    );
  }
}
