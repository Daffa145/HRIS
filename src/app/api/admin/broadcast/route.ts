import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { canAccessAllBranches, hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";
import {
  buildWaMeLink,
  normalizeWaNumber,
  resolveWaGateway,
  sendWhatsAppViaGateway,
} from "@/lib/whatsapp";

const broadcastSchema = z.object({
  title: z.string().trim().min(2, "Judul minimal 2 karakter").max(120),
  message: z.string().trim().min(3, "Pesan minimal 3 karakter").max(2000),
  branchId: z.string().trim().optional().nullable(),
});

export async function GET(req: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(actor.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const requestedBranchId = searchParams.get("branchId")?.trim() || null;

  const effectiveBranchId = canAccessAllBranches(actor.role)
    ? requestedBranchId
    : actor.branchId;

  const [users, recentLogs, gatewayCfg] = await Promise.all([
    prisma.user.findMany({
      where: {
        isActive: true,
        ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
      },
      select: { id: true, phone: true },
    }),
    prisma.auditLog.findMany({
      where: { action: "SEND_BROADCAST_WA" },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: {
        user: { select: { name: true } },
      },
    }),
    resolveWaGateway(),
  ]);

  const validWaCount = users.filter((u) => Boolean(normalizeWaNumber(u.phone))).length;

  return NextResponse.json({
    gatewayConfigured: gatewayCfg.source !== "none",
    gatewaySource: gatewayCfg.source,
    gatewayUrl: gatewayCfg.url,
    gatewayHasToken: gatewayCfg.hasToken,
    gatewayTokenPreview: gatewayCfg.tokenPreview,
    totalActive: users.length,
    validWaCount,
    recentBroadcasts: recentLogs.map((log) => {
      const nv = (log.newValues ?? {}) as Record<string, unknown>;
      return {
        id: log.id,
        createdAt: log.createdAt.toISOString(),
        senderName: log.user?.name ?? "Admin",
        title: typeof nv.title === "string" ? nv.title : "Pengumuman HR",
        message: typeof nv.message === "string" ? nv.message : "",
        branchLabel:
          typeof nv.branchLabel === "string" ? nv.branchLabel : "Semua Cabang",
        totalTargets: typeof nv.totalTargets === "number" ? nv.totalTargets : 0,
        waSentCount: typeof nv.waSentCount === "number" ? nv.waSentCount : 0,
        gatewayConfigured: Boolean(nv.gatewayConfigured),
      };
    }),
  });
}

export async function POST(req: Request) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(actor.role, "employee:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Payload tidak valid." }, { status: 400 });
  }

  const parsed = broadcastSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const { title, message, branchId } = parsed.data;
  const effectiveBranchId = canAccessAllBranches(actor.role)
    ? branchId || null
    : actor.branchId;

  const [targets, branch] = await Promise.all([
    prisma.user.findMany({
      where: {
        isActive: true,
        ...(effectiveBranchId ? { branchId: effectiveBranchId } : {}),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        branch: { select: { code: true, name: true } },
      },
      orderBy: { name: "asc" },
    }),
    effectiveBranchId
      ? prisma.branch.findUnique({
          where: { id: effectiveBranchId },
          select: { code: true, name: true },
        })
      : Promise.resolve(null),
  ]);

  if (targets.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada karyawan aktif pada cabang target." },
      { status: 400 }
    );
  }

  // 1. Always deliver in-app notification to all targeted employees
  await prisma.notification.createMany({
    data: targets.map((u) => ({
      userId: u.id,
      title,
      message,
      link: "/employee",
    })),
  });

  // 2. Deliver to WhatsApp via gateway (if configured) & build wa.me fallback links
  const gatewayCfg = await resolveWaGateway();
  const gatewayConfigured = gatewayCfg.source !== "none";
  const waText = `*${title}*\n\n${message}`;

  const waTargets = targets
    .map((u) => {
      const normalized = normalizeWaNumber(u.phone);
      const waLink = u.phone ? buildWaMeLink(u.phone, waText) : null;
      return {
        id: u.id,
        name: u.name,
        phone: normalized,
        rawPhone: u.phone,
        branchName: u.branch?.name ?? null,
        waLink,
      };
    })
    .filter((t) => Boolean(t.phone && t.waLink));

  let waSentCount = 0;
  let waFailedCount = 0;
  const waLinks: Array<{
    userId: string;
    name: string;
    phone: string;
    branchName: string | null;
    waLink: string;
    status: "SENT" | "FAILED" | "PENDING_MANUAL";
    error?: string;
  }> = [];

  if (gatewayConfigured) {
    const chunkSize = 5;
    for (let i = 0; i < waTargets.length; i += chunkSize) {
      const chunk = waTargets.slice(i, i + chunkSize);
      const results = await Promise.all(
        chunk.map(async (t) => {
          const res = await sendWhatsAppViaGateway(t.phone!, waText, {
            url: gatewayCfg.url,
            token: gatewayCfg.token,
          });
          return { t, res };
        })
      );
      for (const { t, res } of results) {
        if (res.ok) {
          waSentCount += 1;
          waLinks.push({
            userId: t.id,
            name: t.name,
            phone: t.phone!,
            branchName: t.branchName,
            waLink: t.waLink!,
            status: "SENT",
          });
        } else {
          waFailedCount += 1;
          waLinks.push({
            userId: t.id,
            name: t.name,
            phone: t.phone!,
            branchName: t.branchName,
            waLink: t.waLink!,
            status: "FAILED",
            error: res.error,
          });
        }
      }
    }
  } else {
    for (const t of waTargets) {
      waLinks.push({
        userId: t.id,
        name: t.name,
        phone: t.phone!,
        branchName: t.branchName,
        waLink: t.waLink!,
        status: "PENDING_MANUAL",
      });
    }
  }

  const branchLabel = branch
    ? `${branch.code} — ${branch.name}`
    : "Semua Cabang";

  await recordAuditLog({
    userId: actor.id,
    action: "SEND_BROADCAST_WA",
    entityType: "Broadcast",
    entityId: effectiveBranchId ?? "ALL",
    newValues: {
      title,
      message,
      branchLabel,
      totalTargets: targets.length,
      validWaCount: waTargets.length,
      waSentCount,
      waFailedCount,
      gatewayConfigured,
    },
  });

  return NextResponse.json({
    ok: true,
    totalTargets: targets.length,
    validWaCount: waTargets.length,
    waSentCount,
    waFailedCount,
    gatewayConfigured,
    waLinks,
  });
}
