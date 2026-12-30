import { PrismaClient, Role, PayType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding HRIS database...");

  const jktBranch = await prisma.branch.upsert({
    where: { code: "JKT-01" },
    update: {},
    create: {
      code: "JKT-01",
      name: "Pabrik & Kantor Pusat Jakarta",
      address: "Jl. Kawasan Industri Pulogadung No. 12, Jakarta Timur",
      latitude: -6.1965,
      longitude: 106.9056,
      geofenceRadiusMeters: 100,
      qrSecretKey: randomBytes(32).toString("hex"),
      timezone: "Asia/Jakarta",
      isActive: true,
    },
  });

  const bdgBranch = await prisma.branch.upsert({
    where: { code: "BDG-01" },
    update: {},
    create: {
      code: "BDG-01",
      name: "Outlet & Gudang Bandung",
      address: "Jl. Soekarno Hatta No. 450, Bandung",
      latitude: -6.9426,
      longitude: 107.6378,
      geofenceRadiusMeters: 75,
      qrSecretKey: randomBytes(32).toString("hex"),
      timezone: "Asia/Jakarta",
      isActive: true,
    },
  });

  // Default shifts for JKT-01
  const existingShifts = await prisma.shift.count({
    where: { branchId: jktBranch.id },
  });

  if (existingShifts === 0) {
    await prisma.shift.createMany({
      data: [
        {
          branchId: jktBranch.id,
          name: "Shift 1 (Pagi)",
          startTime: "08:00",
          endTime: "16:00",
          graceMinutes: 15,
          isOvernight: false,
        },
        {
          branchId: jktBranch.id,
          name: "Shift 2 (Siang)",
          startTime: "16:00",
          endTime: "00:00",
          graceMinutes: 15,
          isOvernight: true,
        },
        {
          branchId: bdgBranch.id,
          name: "Shift Reguler Outlet",
          startTime: "09:00",
          endTime: "18:00",
          graceMinutes: 10,
          isOvernight: false,
        },
      ],
    });
  }

  const defaultPasswordHash = await bcrypt.hash("HrisDemo#2026", 12);

  const users = [
    {
      email: "owner@hris.local",
      name: "Super Admin (Owner)",
      employeeCode: "EMP-0001",
      role: Role.SUPER_ADMIN,
      branchId: jktBranch.id,
      payType: PayType.MONTHLY,
      baseSalary: 25000000,
      position: "Owner / Director",
      department: "Executive",
    },
    {
      email: "hr@hris.local",
      name: "Siti Rahma (HR Admin)",
      employeeCode: "EMP-0002",
      role: Role.HR_ADMIN,
      branchId: jktBranch.id,
      payType: PayType.MONTHLY,
      baseSalary: 12000000,
      position: "HR Manager",
      department: "Human Resources",
    },
    {
      email: "spv.jkt@hris.local",
      name: "Budi Santoso (SPV Jakarta)",
      employeeCode: "EMP-0003",
      role: Role.BRANCH_MANAGER,
      branchId: jktBranch.id,
      payType: PayType.MONTHLY,
      baseSalary: 9500000,
      position: "Supervisor Produksi",
      department: "Operations",
    },
    {
      email: "karyawan@hris.local",
      name: "Andi Wijaya (Operator)",
      employeeCode: "EMP-0004",
      role: Role.EMPLOYEE,
      branchId: jktBranch.id,
      payType: PayType.DAILY,
      baseSalary: 225000,
      position: "Operator Produksi",
      department: "Production",
    },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: {
        ...user,
        passwordHash: defaultPasswordHash,
      },
    });
  }

  console.log("Seed completed: JKT-01, BDG-01, shifts, and 4 RBAC users.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
