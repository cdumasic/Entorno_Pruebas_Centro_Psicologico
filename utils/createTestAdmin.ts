// tests/utils/createTestAdmin.ts
import prisma from "../../src/lib/prisma";
import { generateAccessToken } from "../../src/auth/utils/jwt";

export const createTestAdmin = async () => {
  const TEST_EMAIL = "admin@test.com";

  await prisma.userRole.deleteMany({ where: { user: { email: TEST_EMAIL } } });
  await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  await prisma.role.deleteMany({ where: { name: "ADMIN" } });

  const role = await prisma.role.create({ data: { name: "ADMIN" } });

  const user = await prisma.user.create({
    data: {
      email: TEST_EMAIL,
      password: "hashed-password",
      firstName: "Admin",
      lastName: "Test",
      dni: "12345678",
      roles: {
        create: {
          roleId: role.id,
        },
      },
    },
  });

  const token = generateAccessToken(user.id, role.id);
  return { token, user, role };
};
