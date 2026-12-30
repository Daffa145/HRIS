import { prisma } from "@/lib/prisma";

export async function notifyUser(params: {
  userId: string;
  title: string;
  message: string;
  link?: string;
}) {
  try {
    await prisma.notification.create({
      data: {
        userId: params.userId,
        title: params.title,
        message: params.message,
        link: params.link ?? null,
      },
    });
  } catch (err) {
    console.error("[notifyUser]", err);
  }
}

export async function notifyBranchApprovers(params: {
  branchId: string;
  title: string;
  message: string;
  link?: string;
  excludeUserId?: string;
}) {
  try {
    const approvers = await prisma.user.findMany({
      where: {
        isActive: true,
        id: params.excludeUserId ? { not: params.excludeUserId } : undefined,
        OR: [
          { role: "SUPER_ADMIN" },
          { role: "HR_ADMIN" },
          { role: "BRANCH_MANAGER", branchId: params.branchId },
        ],
      },
      select: { id: true },
    });

    if (approvers.length === 0) return;

    await prisma.notification.createMany({
      data: approvers.map((a) => ({
        userId: a.id,
        title: params.title,
        message: params.message,
        link: params.link ?? null,
      })),
    });
  } catch (err) {
    console.error("[notifyBranchApprovers]", err);
  }
}
