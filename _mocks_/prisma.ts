// __mocks__/prisma.ts
import { jest } from '@jest/globals';
import { PrismaClient } from "@prisma/client";

const prismaMock = {
   patient: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
  clinicalHistory: {
    create: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
  },
  location: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  user: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  userRole: {
    createMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  document: {
    createMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  item: {
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(), // Nuevo: Usado en createItemService
        create: jest.fn(),
        update: jest.fn(),
  },
  itemInstance: { // Nuevo: Usado en createItemService y updateItemService
        createMany: jest.fn(),
        findMany: jest.fn(),
        deleteMany: jest.fn(),
  },
  appointment: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(), // <--- ¡ESTA ES LA LÍNEA CRÍTICA QUE FALTABA!
        count: jest.fn(),
        update: jest.fn(),
        create: jest.fn(), // <--- NECESARIO PARA EL SERVICIO DE CREACIÓN
        delete: jest.fn(),
  },
  office: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        create: jest.fn(),
        // No necesita findFirst aquí, pero si el servicio lo usara, lo añadirías.
  },
  employeeLeave: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    findFirst: jest.fn(), // Usado para validar conflictos
    create: jest.fn(),
    update: jest.fn(),
  },
  evaluation: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  workSchedule: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    createMany: jest.fn(),
    deleteMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },

  $connect: jest.fn(),
  $disconnect: jest.fn(),
  $transaction: jest.fn(),
} as unknown as PrismaClient; 

// 2. Usamos mockImplementation SÓLO después de que $transaction ha sido definido
// La función $transaction es compleja. Mockeamos su implementación para que simplemente 
// ejecute el callback pasándole el mock principal (prismaMock) como cliente de transacción.
(prismaMock.$transaction as jest.Mock).mockImplementation(async (callback: any) => {
    // Esto simula que PrismaClientTransaction ejecuta el código del Service
    return await callback(prismaMock); 
});

// Exportamos la instancia
export default prismaMock;

