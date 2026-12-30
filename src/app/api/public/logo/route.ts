import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { readStorageObject } from "@/lib/storage";

export async function GET() {
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { id: "default" },
      select: { logoPath: true },
    });

    if (!setting?.logoPath) {
      return NextResponse.json({ error: "Logo belum diatur." }, { status: 404 });
    }

    const file = await readStorageObject(setting.logoPath);
    if (!file) {
      return NextResponse.json(
        { error: "File logo tidak ditemukan di storage." },
        { status: 404 }
      );
    }

    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat logo." },
      { status: 500 }
    );
  }
}
