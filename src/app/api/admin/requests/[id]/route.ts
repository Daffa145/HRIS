import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import {
  AuthorizationError,
  assertBranchAccess,
  hasPermission,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { notifyUser } from "@/lib/notifications";
import { countInclusiveDays, getAnnualLeaveSummary } from "@/lib/leave-balance";

const patchSchema = z.object({
  kind: z.enum(["LEAVE", "OVERTIME"]),
  status: z.enum(["PENDING", "APPROVED_SPV", "APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(300).optional().nullable(),
});

const deleteSchema = z.object({
  kind: z.enum(["LEAVE", "OVERTIME"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const canApproveBranch =
    hasPermission(actor.role, "leave:approve_branch") ||
    hasPermission(actor.role, "overtime:approve_branch");
  const canApproveFinal =
    hasPermission(actor.role, "leave:approve_final") ||
    hasPermission(actor.role, "overtime:approve_final");

  if (!canApproveBranch && !canApproveFinal) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin untuk memproses persetujuan." },
      { status: 403 }
    );
  }

  if (parsed.data.status === "APPROVED" && !canApproveFinal) {
    return NextResponse.json(
      {
        error:
          "Hanya HR Admin atau Super Admin yang dapat memberikan persetujuan final (APPROVED).",
      },
      { status: 403 }
    );
  }

  try {
    if (parsed.data.kind === "LEAVE") {
      const existing = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Pengajuan cuti tidak ditemukan." },
          { status: 404 }
        );
      }

      assertBranchAccess(actor, existing.branchId);

      if (
        parsed.data.status === "APPROVED" &&
        existing.type === "ANNUAL" &&
        existing.status !== "APPROVED"
      ) {
        const requestedDays = countInclusiveDays(existing.startDate, existing.endDate);
        const balance = await getAnnualLeaveSummary(
          existing.userId,
          existing.startDate.getUTCFullYear()
        );
        if (requestedDays > balance.remainingDays) {
          return NextResponse.json(
            {
              error: `Tidak dapat menyetujui: sisa kuota cuti tahunan karyawan (${balance.remainingDays} hari) kurang dari pengajuan (${requestedDays} hari).`,
            },
            { status: 400 }
          );
        }
      }

      const updated = await prisma.leaveRequest.update({
        where: { id },
        data: {
          status: parsed.data.status,
          rejectionReason:
            parsed.data.status === "REJECTED"
              ? parsed.data.rejectionReason ?? "Ditolak oleh approver"
              : null,
          ...(parsed.data.status === "APPROVED_SPV"
            ? { spvApprovedById: actor.id, spvApprovedAt: new Date() }
            : {}),
          ...(parsed.data.status === "APPROVED"
            ? { hrApprovedById: actor.id, hrApprovedAt: new Date() }
            : {}),
        },
      });

      await recordAuditLog({
        userId: actor.id,
        action: "UPDATE_LEAVE_STATUS",
        entityType: "LeaveRequest",
        entityId: id,
        oldValues: { status: existing.status },
        newValues: { status: updated.status },
      });

      await notifyUser({
        userId: existing.userId,
        title: "Status Pengajuan Cuti/Izin",
        message: `Pengajuan cuti Anda diperbarui menjadi ${updated.status}.`,
        link: "/employee",
      });

      return NextResponse.json({ leave: updated });
    }

    const existing = await prisma.overtimeRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Pengajuan lembur tidak ditemukan." },
        { status: 404 }
      );
    }

    assertBranchAccess(actor, existing.branchId);

    const updated = await prisma.overtimeRequest.update({
      where: { id },
      data: {
        status: parsed.data.status,
        rejectionReason:
          parsed.data.status === "REJECTED"
            ? parsed.data.rejectionReason ?? "Ditolak oleh approver"
            : null,
        ...(parsed.data.status === "APPROVED_SPV"
          ? { spvApprovedById: actor.id, spvApprovedAt: new Date() }
          : {}),
        ...(parsed.data.status === "APPROVED"
          ? { hrApprovedById: actor.id, hrApprovedAt: new Date() }
          : {}),
      },
    });

    await recordAuditLog({
      userId: actor.id,
      action: "UPDATE_OVERTIME_STATUS",
      entityType: "OvertimeRequest",
      entityId: id,
      oldValues: { status: existing.status },
      newValues: { status: updated.status },
    });

    await notifyUser({
      userId: existing.userId,
      title: "Status Pengajuan Lembur",
      message: `Pengajuan lembur Anda diperbarui menjadi ${updated.status}.`,
      link: "/employee",
    });

    return NextResponse.json({ overtime: updated });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal memperbarui pengajuan." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getSessionUser();
  if (!actor) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  const { id } = await context.params;
  const kindParam = request.nextUrl.searchParams.get("kind") ?? "";
  const parsed = deleteSchema.safeParse({ kind: kindParam });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter kind (LEAVE/OVERTIME) wajib diisi." },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.kind === "LEAVE") {
      const existing = await prisma.leaveRequest.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json(
          { error: "Pengajuan cuti tidak ditemukan." },
          { status: 404 }
        );
      }
      if (actor.role === "EMPLOYEE" && existing.userId !== actor.id) {
        return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
      }
      assertBranchAccess(actor, existing.branchId);
      await prisma.leaveRequest.delete({ where: { id } });

      await recordAuditLog({
        userId: actor.id,
        action: "DELETE_LEAVE_REQUEST",
        entityType: "LeaveRequest",
        entityId: id,
      });

      return NextResponse.json({ success: true });
    }

    const existing = await prisma.overtimeRequest.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "Pengajuan lembur tidak ditemukan." },
        { status: 404 }
      );
    }
    if (actor.role === "EMPLOYEE" && existing.userId !== actor.id) {
      return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
    }
    assertBranchAccess(actor, existing.branchId);
    await prisma.overtimeRequest.delete({ where: { id } });

    await recordAuditLog({
      userId: actor.id,
      action: "DELETE_OVERTIME_REQUEST",
      entityType: "OvertimeRequest",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Gagal menghapus pengajuan." },
      { status: 500 }
    );
  }
}
