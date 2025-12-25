// tests/patients/patients.test.ts
import dotenv from 'dotenv';
dotenv.config({ path: '.env.test' });
import { v4 as uuidv4 } from 'uuid';

import request from "supertest";
import app from "../../../app";
import prisma from "../../../src/lib/prisma";
import { generateAccessToken } from "../../../src/auth/utils/jwt";

describe("📋 Patients Controller", () => {
  let token: string;
  let patientId: string;
  const historyId = uuidv4();
  const distritoID = uuidv4();

  const TEST_EMAIL = "testuser@domain.com";

  beforeAll(async () => {
    // Crear usuario de prueba
    await prisma.userRole.deleteMany({
        where: {
        role: {
            name: "ADMIN",
        },
        },
    });

    // Luego elimina usuarios con el email test
    await prisma.user.deleteMany({
        where: {
        email: TEST_EMAIL,
        },
    });

    // Finalmente elimina el rol ADMIN
    await prisma.role.deleteMany({
        where: {
        name: "ADMIN",
        },
    });
    await prisma.patient.deleteMany({ where: { dni: "12345678" } });
    await prisma.district.deleteMany({ where: { id: "dis2" } });
    await prisma.province.deleteMany({ where: { id: "pro2" } });
    await prisma.region.deleteMany({ where: { id: "reg2" } });


    await prisma.clinicalHistory.create({
    data: {
        id: historyId,
        // cualquier otro campo adicional si lo hay
        },
    });


    const role = await prisma.role.create({
        data: { name: "ADMIN" },
    });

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

    token = generateAccessToken(user.id);
    

  const distrito = await prisma.district.create({
    data: {
      id: "dis2",
      name: "Test District",
      province: {
        create: {
          id: "pro2",
          name: "Test Province",
          region: {
            create: {
              id: "reg2",
              name: "Test Region",
            },
          },
        },
      },
    },
  });
    // Crear paciente inicial
    const patient = await prisma.patient.create({
      data: {
        firstName: "Ana",
        lastName: "Gomez",
        dni: "12345678",
        gender: "MALE" as "MALE" | "FEMALE" | "LGBTQ" | "NOT_SPECIFIED",
        birthdate: new Date().toISOString(),
        birthPlace: "Lima",
        educationLevel: "Superior",
        occupation: "Abogada",
        maritalStatus: "SINGLE" as "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED",
        occupationLocation: "Empresa X",
        phoneNumber: "912345678",
        address: "Calle Falsa 123",
        districtId: distrito.id,
        clinicalHistoryId: historyId
      },
    });

    patientId = patient.id;
  });

  afterAll(async () => {
    /*
    await prisma.userRole.deleteMany({
        where: {
        role: {
            name: "ADMIN",
        },
        },
    });

    // Luego elimina usuarios con el email test
    await prisma.user.deleteMany({
        where: {
        email: TEST_EMAIL,
        },
    });

    // Finalmente elimina el rol ADMIN
    await prisma.role.deleteMany({
        where: {
        name: "ADMIN",
        },
    });
    await prisma.patient.deleteMany({ where: { dni: "12345678" } });
    await prisma.patient.deleteMany();
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
    */
    await prisma.$disconnect();
  });

  // ----------------------------
  it("✅ GET /patients - obtener pacientes paginados", async () => {
    const res = await request(app)
      .get("/api/v1/patients?page=1&limit=10")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("patients");
    expect(Array.isArray(res.body.patients)).toBe(true);
  });

  // ----------------------------
  it("✅ GET /patients/:id - obtener paciente por ID", async () => {
    const res = await request(app)
      .get(`/api/v1/patients/${patientId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("id", patientId);
    expect(res.body).toHaveProperty("firstName", "Ana");
    expect(res.body).toHaveProperty("lastName", "Gomez");
  });
});
  /* ----------------------------
  it("✅ POST /patients - crear nuevo paciente", async () => {
    const res = await request(app)
      .post("/api/v1/patients")
      .set("Authorization", `Bearer ${token}`)
      .send({
        firstName: "Ana",
        lastName: "Gomez",
        dni: "12345678",
        gender: "FEMALE" as "MALE" | "FEMALE" | "LGBTQ" | "NOT_SPECIFIED",
        birthdate: new Date().toISOString(),
        birthPlace: "Lima",
        educationLevel: "Superior",
        occupation: "Abogada",
        maritalStatus: "MARRIED" as "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED",
        occupationLocation: "Empresa X",
        phoneNumber: "999999999",
        address: "Calle Falsa 123",
        districtId: distritoID,
        clinicalHistoryId: historyId
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty("id");
    expect(res.body.name).toBe("Nuevo Paciente 2");
  });

  // ----------------------------
  it("✅ PUT /patients/:id - actualizar paciente", async () => {
    const res = await request(app)
      .put(`/api/v1/patients/${patientId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        firstName: "Nuevo Paciente 2",
        occupation: "Ingeniera",
        address: "Av. Nueva 456",
      });

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("id", patientId);
    expect(res.body.name).toBe("Paciente Actualizado");
  });
});*/
