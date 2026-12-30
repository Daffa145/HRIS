import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readStorageObject } from "@/lib/storage";

function buildFallbackSvg(systemName: string): string {
  const rawChar = systemName.trim().charAt(0).toUpperCase();
  const initial = /^[A-Z0-9]$/.test(rawChar) ? rawChar : "H";

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
    '  <rect width="64" height="64" rx="16" fill="#0B1120"/>',
    `  <text x="32" y="42" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="32" font-weight="700" fill="#FFFFFF">${initial}</text>`,
    "</svg>",
  ].join("\n");
}

export async function GET() {
  let systemName = "KaryaSync HRIS";

  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { id: "default" },
      select: { logoPath: true, systemName: true },
    });

    if (setting?.systemName) {
      systemName = setting.systemName;
    }

    if (setting?.logoPath) {
      const file = await readStorageObject(setting.logoPath);
      if (file) {
        return new NextResponse(new Uint8Array(file.buffer), {
          status: 200,
          headers: {
            "Content-Type": file.contentType,
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy":
              "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
            "Cache-Control": "no-cache, no-store, must-revalidate",
          },
        });
      }
    }
  } catch {
    // Fallback ke SVG inisial jika DB/storage belum tersedia
  }

  return new NextResponse(buildFallbackSvg(systemName), {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
