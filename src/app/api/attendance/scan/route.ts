import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { AuthorizationError, assertPermission } from "@/lib/rbac";
import { verifyQrToken } from "@/lib/qr-totp";
import { isWithinGeofence } from "@/lib/geo";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadStorageObject } from "@/lib/storage";

const MAX_SELFIE_BYTES = 2 * 1024 * 1024; // 2 MB

const scanSchema = z.object({
  branchCode: z
    .string()
    .trim()
    .min(2, "Kode cabang wajib diisi.")
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, "Format kode cabang tidak valid."),
  token: z.string().trim().min(10, "Token QR tidak valid.").max(256),
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  selfieDataUrl: z
    .string()
    .regex(
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/,
      "Selfie harus berupa foto kamera langsung (JPEG/PNG/WEBP)."
    ),
  deviceId: z.string().trim().min(8).max(128).optional(),
});

function getLocalDateString(date: Date, timeZone: string): string {
  try {
    // en-CA yields YYYY-MM-DD
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function getLocalMinutesOfDay(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
    return hour * 60 + minute;
  } catch {
    return date.getUTCHours() * 60 + date.getUTCMinutes();
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export async function POST(request: NextRequest) {
  let user;
  try {
    user = await getSessionUser();
    assertPermission(user, "attendance:scan");
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const rl = checkRateLimit(`scan:${user.id}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan absen. Coba lagi dalam ${rl.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = scanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data absensi tidak valid." },
      { status: 400 }
    );
  }

  const { branchCode, token, latitude, longitude, selfieDataUrl, deviceId } = parsed.data;
  const normalizedCode = branchCode.toUpperCase();

  // Validasi ukuran selfie base64
  const match = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(selfieDataUrl);
  if (!match) {
    return NextResponse.json(
      { error: "Format foto selfie tidak valid." },
      { status: 400 }
    );
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const imageBuffer = Buffer.from(match[2], "base64");
  if (imageBuffer.byteLength === 0 || imageBuffer.byteLength > MAX_SELFIE_BYTES) {
    return NextResponse.json(
      { error: "Ukuran foto selfie maksimal 2 MB." },
      { status: 400 }
    );
  }

  try {
    const branch = await prisma.branch.findFirst({
      where: { code: normalizedCode, isActive: true },
    });

    if (!branch) {
      return NextResponse.json(
        { error: `Cabang '${normalizedCode}' tidak ditemukan atau nonaktif.` },
        { status: 404 }
      );
    }

    const now = new Date();
    const nowMs = now.getTime();

    // 0. Device Binding & Anti-Fake GPS (Impossible Travel)
    const userSecurity = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        boundDeviceId: true,
        lastScanLat: true,
        lastScanLng: true,
        lastScanAt: true,
      },
    });

    if (deviceId && userSecurity?.boundDeviceId && userSecurity.boundDeviceId !== deviceId) {
      await prisma.auditLog.create({
        data: {
          userId: user.id,
          action: "DEVICE_MISMATCH_BLOCKED",
          entityType: "User",
          entityId: user.id,
          newValues: { expected: userSecurity.boundDeviceId, received: deviceId },
        },
      });
      return NextResponse.json(
        {
          error:
            "Perangkat tidak dikenali. Akun Anda terikat ke perangkat lain — hubungi HR/Admin untuk reset device.",
        },
        { status: 403 }
      );
    }

    if (
      userSecurity?.lastScanLat != null &&
      userSecurity?.lastScanLng != null &&
      userSecurity?.lastScanAt != null
    ) {
      const travelCheck = isWithinGeofence(
        latitude,
        longitude,
        userSecurity.lastScanLat,
        userSecurity.lastScanLng,
        1000
      );
      const distanceKm = travelCheck.distanceMeters / 1000;
      const hoursElapsed = Math.max(
        (nowMs - userSecurity.lastScanAt.getTime()) / 3600000,
        0.001
      );
      if (hoursElapsed < 2 && distanceKm > 5 && distanceKm / hoursElapsed > 150) {
        await prisma.auditLog.create({
          data: {
            userId: user.id,
            action: "FAKE_GPS_ANOMALY",
            entityType: "User",
            entityId: user.id,
            newValues: { distanceKm: Math.round(distanceKm), hoursElapsed },
          },
        });
        return NextResponse.json(
          {
            error:
              "Terdeteksi anomali perpindahan lokasi GPS terlalu cepat (anti-fake GPS).",
          },
          { status: 403 }
        );
      }
    }

    const secret =
      branch.qrSecretKey ||
      process.env.QR_FALLBACK_SECRET ||
      "dev-hris-qr-fallback-secret";

    // 1. Validasi Dynamic QR TOTP (30 detik + toleransi 1 jendela sebelumnya)
    const qrResult = verifyQrToken(branch.code, token, secret, nowMs);
    if (!qrResult.valid) {
      return NextResponse.json(
        { error: qrResult.reason ?? "Token QR tidak valid." },
        { status: 400 }
      );
    }

    // 2. Validasi GPS Geofencing (Haversine)
    const geo = isWithinGeofence(
      latitude,
      longitude,
      branch.latitude,
      branch.longitude,
      branch.geofenceRadiusMeters
    );

    if (!geo.withinRadius) {
      return NextResponse.json(
        {
          error: `Anda berada di luar radius cabang (${Math.round(
            geo.distanceMeters
          )}m dari titik cabang, maksimal ${geo.radiusMeters}m).`,
          distanceMeters: geo.distanceMeters,
          radiusMeters: geo.radiusMeters,
        },
        { status: 403 }
      );
    }

    const localDateStr = getLocalDateString(now, branch.timezone);
    const attendanceDate = new Date(`${localDateStr}T00:00:00.000Z`);

    const existingAttendance = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: user.id,
          date: attendanceDate,
        },
      },
    });

    if (existingAttendance?.clockInAt && existingAttendance?.clockOutAt) {
      return NextResponse.json(
        {
          error:
            "Anda sudah menyelesaikan Clock In dan Clock Out untuk hari ini.",
        },
        { status: 409 }
      );
    }

    const actionType = existingAttendance?.clockInAt ? "CLOCK_OUT" : "CLOCK_IN";

    // 3. Simpan selfie di MinIO (private bucket) atau fallback folder lokal storage/
    const objectKey = `selfies/${localDateStr}/${user.id}-${actionType.toLowerCase()}-${nowMs}.${ext}`;
    const mimeType = `image/${match[1]}`;
    const uploaded = await uploadStorageObject(objectKey, imageBuffer, mimeType);
    const relativeSelfiePath = uploaded.storedPath;

    if (actionType === "CLOCK_IN") {
      // Cari jadwal shift karyawan hari ini, atau fallback ke shift pertama cabang
      const schedule = await prisma.employeeSchedule.findUnique({
        where: {
          userId_date: {
            userId: user.id,
            date: attendanceDate,
          },
        },
        include: { shift: true },
      });

      const activeShift =
        schedule?.shift ??
        (await prisma.shift.findFirst({
          where: { branchId: branch.id, isActive: true },
          orderBy: { startTime: "asc" },
        }));

      let lateMinutes = 0;
      if (activeShift) {
        const shiftStartMin = parseTimeToMinutes(activeShift.startTime);
        const nowMin = getLocalMinutesOfDay(now, branch.timezone);
        const diff = nowMin - shiftStartMin;
        if (diff > activeShift.graceMinutes) {
          lateMinutes = diff;
        }
      }

      const status = lateMinutes > 0 ? "LATE" : "PRESENT";

      await prisma.attendance.create({
        data: {
          userId: user.id,
          branchId: branch.id,
          shiftId: activeShift?.id ?? null,
          date: attendanceDate,
          clockInAt: now,
          clockInLat: latitude,
          clockInLng: longitude,
          clockInDistanceMeters: geo.distanceMeters,
          clockInSelfiePath: relativeSelfiePath,
          deviceId: deviceId ?? null,
          verificationMethod: "QR_DYNAMIC",
          status,
          lateMinutes,
        },
      });

      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...(deviceId && !userSecurity?.boundDeviceId ? { boundDeviceId: deviceId } : {}),
          lastScanLat: latitude,
          lastScanLng: longitude,
          lastScanAt: now,
        },
      });

      return NextResponse.json({
        action: "CLOCK_IN",
        status,
        lateMinutes,
        distanceMeters: geo.distanceMeters,
        radiusMeters: geo.radiusMeters,
        branchName: branch.name,
        shiftName: activeShift?.name ?? null,
        timestamp: now.toISOString(),
      });
    }

    // CLOCK_OUT
    await prisma.attendance.update({
      where: { id: existingAttendance!.id },
      data: {
        clockOutAt: now,
        clockOutLat: latitude,
        clockOutLng: longitude,
        clockOutDistanceMeters: geo.distanceMeters,
        clockOutSelfiePath: relativeSelfiePath,
        ...(deviceId ? { deviceId } : {}),
      },
    });

    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(deviceId && !userSecurity?.boundDeviceId ? { boundDeviceId: deviceId } : {}),
        lastScanLat: latitude,
        lastScanLng: longitude,
        lastScanAt: now,
      },
    });

    return NextResponse.json({
      action: "CLOCK_OUT",
      status: existingAttendance!.status,
      lateMinutes: existingAttendance!.lateMinutes,
      distanceMeters: geo.distanceMeters,
      radiusMeters: geo.radiusMeters,
      branchName: branch.name,
      shiftName: null,
      timestamp: now.toISOString(),
    });
  } catch (error) {
    console.error("[POST /api/attendance/scan] Error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan data absensi." },
      { status: 500 }
    );
  }
}
