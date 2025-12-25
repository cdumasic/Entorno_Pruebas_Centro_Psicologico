import { jest } from '@jest/globals';
jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);
// Importamos el mock de Prisma
import prisma from '../../src/lib/prisma'; 
const prismaMock = prisma as any; 

import { RoleType } from "@prisma/client";
import { AppError } from "../../src/common/utils";
import { validateEntityExists, buildWhereClause } from "../../src/features/appointment/utils";


// --- CONSTANTES ---
const ENTITY_ID = "test-entity-id";
const PSYCHOLOGIST_ID = "psych-id-123";

// =================================================================================
// APPOINTMENT UTILS - UNIT TESTS
// =================================================================================
describe('Appointment Utils - Unit Tests', () => {

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // =================================================================================
    // validateEntityExists
    // =================================================================================
    describe('validateEntityExists', () => {

        it('Debe validar exitosamente si el Patient existe', async () => {
            // Mock de éxito: prismaMock ya no es undefined
            prismaMock.patient.findUnique.mockResolvedValue({ id: ENTITY_ID } as any);

            await expect(validateEntityExists(ENTITY_ID, "patient")).resolves.toBeUndefined();
            
            expect(prismaMock.patient.findUnique).toHaveBeenCalledWith({ where: { id: ENTITY_ID } });
        });

        it('Debe validar exitosamente si la Office existe', async () => {
            // Mock de éxito
            prismaMock.office.findUnique.mockResolvedValue({ id: ENTITY_ID } as any);

            await expect(validateEntityExists(ENTITY_ID, "office")).resolves.toBeUndefined();
            
            expect(prismaMock.office.findUnique).toHaveBeenCalledWith({ where: { id: ENTITY_ID } });
        });

        it('Debe validar exitosamente si el User existe y es Psychologist', async () => {
            // Mock de éxito para el psicólogo (solo necesita devolver un objeto)
            prismaMock.user.findUnique.mockResolvedValue({ id: PSYCHOLOGIST_ID } as any);

            await expect(validateEntityExists(PSYCHOLOGIST_ID, "psychologist")).resolves.toBeUndefined();
            
            // Verificación CLAVE del filtro de rol en Prisma
            expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
                where: {
                    id: PSYCHOLOGIST_ID,
                    roles: {
                        some: {
                            role: { name: RoleType.PSYCHOLOGIST }
                        }
                    }
                }
            });
        });

        it('Debe arrojar 404 si el Patient no existe', async () => {
            prismaMock.patient.findUnique.mockResolvedValue(null);

            await expect(validateEntityExists(ENTITY_ID, "patient"))
                .rejects
                .toThrow(new AppError("El paciente no existe", 404));
        });

        it('Debe arrojar 404 si la Office no existe', async () => {
            prismaMock.office.findUnique.mockResolvedValue(null);

            await expect(validateEntityExists(ENTITY_ID, "office"))
                .rejects
                .toThrow(new AppError("La oficina no existe", 404));
        });

        it('Debe arrojar 404 si el User no existe o no es Psychologist (el query de Prisma lo maneja)', async () => {
            // Si el user no existe O existe pero no cumple el filtro de rol, findUnique devuelve null.
            prismaMock.user.findUnique.mockResolvedValue(null);

            await expect(validateEntityExists(PSYCHOLOGIST_ID, "psychologist"))
                .rejects
                .toThrow(new AppError("El psicólogo no existe", 404));
        });

        it('Debe arrojar 400 para un filtro no válido', async () => {
            await expect(validateEntityExists(ENTITY_ID, "invalid-type" as any))
                .rejects
                .toThrow(new AppError("Tipo de filtro no válido", 400));
        });
    });

    // =================================================================================
    // buildWhereClause
    // =================================================================================
    describe('buildWhereClause', () => {

        it('Debe construir la cláusula WHERE para "patient"', () => {
            const result = buildWhereClause(ENTITY_ID, "patient");
            expect(result).toEqual({ patientId: ENTITY_ID });
        });

        it('Debe construir la cláusula WHERE para "office"', () => {
            const result = buildWhereClause(ENTITY_ID, "office");
            expect(result).toEqual({ officeId: ENTITY_ID });
        });

        it('Debe construir la cláusula WHERE para "psychologist" con filtro de rol anidado', () => {
            const result = buildWhereClause(PSYCHOLOGIST_ID, "psychologist");
            
            // Verificación CLAVE del filtro de rol anidado
            expect(result).toEqual({
                userId: PSYCHOLOGIST_ID,
                user: {
                    roles: {
                        some: {
                            role: { name: RoleType.PSYCHOLOGIST }
                        }
                    }
                }
            });
        });

        it('Debe arrojar 400 para un filtro no válido', () => {
            expect(() => buildWhereClause(ENTITY_ID, "invalid-type" as any))
                .toThrow(new AppError("Tipo de filtro no válido", 400));
        });
    });
});