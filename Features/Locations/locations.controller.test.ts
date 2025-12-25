import dotenv from 'dotenv';
dotenv.config({ path: '.env.test' });

import request from "supertest";
import app from "../../../app";
import prisma from "../../../src/lib/prisma";
import { generateAccessToken } from "../../../src/auth/utils/jwt";

let token: string;
const TEST_EMAIL = "adminLocation@test.com";

beforeAll(async () => {
  // Limpiar si ya existe
  await prisma.userRole.deleteMany({ where: { user: { email: TEST_EMAIL } } });
  await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  await prisma.userRole.deleteMany(); // elimina relaciones sueltas si hay
  await prisma.role.deleteMany({ where: { name: "ADMIN" } });

  // Crear rol
  const role = await prisma.role.create({
    data: { name: "ADMIN" },
  });

  // Crear usuario con rol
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

  token = generateAccessToken(user.id, role.id);
});

afterAll(async () => {
  await prisma.userRole.deleteMany({ where: { user: { email: TEST_EMAIL } } });
  await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
  await prisma.userRole.deleteMany(); // elimina relaciones sueltas si hay
  await prisma.role.deleteMany({ where: { name: "ADMIN" } });
  await prisma.$disconnect();
});

describe("GET /api/v1/locations", () => {
  it("debería devolver 200 y una lista de sedes", async () => {
    const res = await request(app)
      .get("/api/v1/locations?page=1&limit=10")
      .set("Authorization", `Bearer ${token}`);

    expect(res.statusCode).toBe(200);
    console.log("🔍 RES BODY:", res.body);
    expect(Array.isArray(res.body.locations)).toBe(true);
    
    expect(res.body.currentPage).toBeDefined();
    expect(res.body.totalPages).toBeDefined();
    expect(res.body.locations.length).toBeGreaterThan(0);
  });

  it("debería devolver 400 si el parámetro page es inválido", async () => {
    const res = await request(app)
      .get("/api/v1/locations?page=abc")
      .set("Authorization", `Bearer ${token}`);

    expect(res.statusCode).toBe(400);
  });

  it("debería devolver 401 si no se proporciona token", async () => {
    const res = await request(app)
      .get("/api/v1/locations?page=1&limit=10");

    expect(res.statusCode).toBe(401);
  });
});
