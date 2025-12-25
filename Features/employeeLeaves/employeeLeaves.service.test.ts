// tests/offices/office.service.test.ts

// --- 1. MOCKING DEL MÓDULO PRISMA ---
jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);

import { jest } from '@jest/globals';
import { AppointmentStatus } from "@prisma/client";
import { AppError } from "../../src/common/utils";
import prisma from "../../src/lib/prisma"; 
import {
    getAllEmployeeLeavesService,
    getEmployeeLeaveByIdService,
    createEmployeeLeaveService,
    updateEmployeeLeaveService,
    updateEmployeeLeaveStatusService,
    getEmployeeLeavesByUserIdService,
} from "../../src/features/employeeLeaves/service"; // Asegura que la ruta de importación sea correcta

import prismaMock from "../../_mocks_/prisma";

// Acceso al mock del modelo Office
const officeMock = prismaMock.employeeLeave as jest.Mocked<typeof prismaMock.employeeLeave>;


interface MockedUser {
    id: string;
    firstName: string;
    lastName: string;
    dni: string;
    isActive: boolean;
    roles?: { role: { name: string } }[];
}

interface MockedEmployeeLeave {
    id: string;
    startDate: Date;
    endDate: Date;
    reason: string | null;
    isActive: boolean;
    userId: string;
    user: MockedUser; 
    [key: string]: any;
}

interface MockedAppointment {
    startDate: Date;
    endDate: Date;
    patient: { firstName: string, lastName: string };
    [key: string]: any;
}

// ... (Importaciones de jest, prismaMock y servicios) ...

const employeeLeaveMock = prismaMock.employeeLeave as jest.Mocked<typeof prismaMock.employeeLeave>;
const userMock = prismaMock.user as jest.Mocked<typeof prismaMock.user>;
const appointmentMock = prismaMock.appointment as jest.Mocked<typeof prismaMock.appointment>;


// --- CONSTANTES ---
const USER_ID = 'user-psych-id';
const LEAVE_ID = 'leave-id-123';
const BASE_DATE = new Date('2025-10-09T08:00:00Z');

const baseUser: MockedUser = { 
    id: USER_ID, 
    firstName: 'Juan', 
    lastName: 'Pérez', 
    dni: '12345678', 
    isActive: true,
    roles: [{ role: { name: 'PSYCHOLOGIST' } }] // Clave para la lógica de Appointments
};

const baseLeave: MockedEmployeeLeave = {
    id: LEAVE_ID,
    startDate: new Date('2025-11-01T00:00:00Z'),
    endDate: new Date('2025-11-05T23:59:59Z'),
    reason: 'Vacaciones',
    isActive: true,
    userId: USER_ID,
    user: baseUser,
    createdAt: BASE_DATE,
    updatedAt: BASE_DATE,
};

describe('EmployeeLeave Service - Unit Tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Por defecto, configuramos la transacción para que funcione correctamente

        // Mocks por defecto para funciones que no usan transacción
        employeeLeaveMock.findUnique.mockResolvedValue(baseLeave as any);
        employeeLeaveMock.count.mockResolvedValue(1);
    });

    // =================================================================================
    // createEmployeeLeaveService (La prueba compleja con $transaction)
    // =================================================================================
    describe('createEmployeeLeaveService', () => {
        const input = { 
            userId: USER_ID, 
            startDate: '2025-12-01T00:00:00Z', 
            endDate: '2025-12-05T23:59:59Z', 
            reason: 'Navidad' 
        };
        const mockCreatedLeave = { ...baseLeave, ...input };

        it('Debe crear el permiso si no hay conflictos de permisos ni citas', async () => {
            // Mocks para la transacción
            userMock.findUnique.mockResolvedValue(baseUser as any);
            employeeLeaveMock.findFirst.mockResolvedValue(null); // Sin conflicto de permisos
            appointmentMock.findFirst.mockResolvedValue(null); // Sin conflicto de citas
            employeeLeaveMock.create.mockResolvedValue(mockCreatedLeave as any);

            await createEmployeeLeaveService(input);

            expect(userMock.findUnique).toHaveBeenCalled();
            expect(appointmentMock.findFirst).toHaveBeenCalled();
            expect(employeeLeaveMock.findFirst).toHaveBeenCalledWith(
                expect.objectContaining({ 
                    where: expect.objectContaining({ 
                        userId: USER_ID, 
                        isActive: true 
                    })
                })
            );
            expect(employeeLeaveMock.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        reason: 'Navidad', // <- El campo 'reason' del input
                        isActive: true, // <- El campo por defecto
                        startDate: expect.any(Date),
                        endDate: expect.any(Date),
                        // *** La clave: esperar la estructura de conexión de Prisma ***
                        user: {
                            connect: { id: USER_ID }, 
                        },
                    }),
                    include: expect.any(Object), // El servicio usa un include
                })
            );
        });
             

        it('Debe arrojar 404 si el usuario no existe', async () => {
            userMock.findUnique.mockResolvedValue(null);
            
            await expect(createEmployeeLeaveService(input))
                .rejects
                .toThrow(new AppError("User not found or inactive", 404));
        });

        it('Debe arrojar 409 si existe conflicto con otro permiso activo', async () => {
            const conflict = { ...baseLeave, startDate: new Date(), endDate: new Date() };
            
            userMock.findUnique.mockResolvedValue(baseUser as any);
            employeeLeaveMock.findFirst.mockResolvedValue(conflict as any); // Conflicto de permisos

            await expect(createEmployeeLeaveService(input))
                .rejects
                .toThrow('User already has an active leave');
        });

        it('Debe arrojar 409 si hay citas programadas para el psicólogo', async () => {
            const conflictAppointment: MockedAppointment = {
                startDate: new Date('2025-12-02T10:00:00Z'),
                endDate: new Date('2025-12-02T11:00:00Z'),
                patient: { firstName: 'Maria', lastName: 'Gomez' }
            };

            userMock.findUnique.mockResolvedValue(baseUser as any);
            employeeLeaveMock.findFirst.mockResolvedValue(null);
            appointmentMock.findFirst.mockResolvedValue(conflictAppointment as any); // Conflicto de citas

            await expect(createEmployeeLeaveService(input))
                .rejects
                .toThrow('Psychologist has scheduled appointments during this period');
        });
    });

    // =================================================================================
    // updateEmployeeLeaveStatusService (Cambio de estado)
    // =================================================================================
    describe('updateEmployeeLeaveStatusService', () => {
        const input = { params: { id: LEAVE_ID }, body: { isActive: false } };
        const mockUpdated = { ...baseLeave, isActive: false };

        it('Debe actualizar el estado del permiso (cancelar)', async () => {
            employeeLeaveMock.findUnique.mockResolvedValue(baseLeave as any); // Permiso existente
            employeeLeaveMock.update.mockResolvedValue(mockUpdated as any);

            await updateEmployeeLeaveStatusService(input);

            expect(employeeLeaveMock.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: LEAVE_ID },
                    data: { isActive: false }
                })
            );
        });

        it('Debe arrojar 404 si el permiso no existe', async () => {
            employeeLeaveMock.findUnique.mockResolvedValue(null);

            await expect(updateEmployeeLeaveStatusService(input))
                .rejects
                .toThrow(new AppError("Employee Leave not found", 404));
        });
    });
    
    // =================================================================================
    // getAllEmployeeLeavesService (Paginación y Formato)
    // =================================================================================
    describe('getAllEmployeeLeavesService', () => {
        const input = { page: 1, take: 10 };
        const dbResult = [{ 
            id: LEAVE_ID, 
            startDate: baseLeave.startDate, 
            endDate: baseLeave.endDate, 
            isActive: true,
            user: { firstName: 'John', lastName: 'Doe' } 
        }];

        it('Debe devolver la lista paginada y el formato de tabla correcto', async () => {
            employeeLeaveMock.findMany.mockResolvedValue(dbResult as any);
            employeeLeaveMock.count.mockResolvedValue(10);

            const result = await getAllEmployeeLeavesService(input);
            
            expect(result.employeeLeaves).toHaveLength(1);
            expect(result.employeeLeaves[0].psychologistName).toBe('John Doe');
            expect(result.totalPages).toBe(1);
        });
    });

    // =================================================================================
    // getEmployeeLeaveByIdService
    // =================================================================================
    describe('getEmployeeLeaveByIdService', () => {
        const expectedResult = {
            id: LEAVE_ID,
            startDate: baseLeave.startDate,
            endDate: baseLeave.endDate,
            reason: 'Vacaciones',
            isActive: true,
            user: {
                id: USER_ID,
                firstName: 'Juan',
                lastName: 'Pérez',
                dni: '12345678',
            },
        };

        it('Debe devolver el permiso por ID con los campos de usuario seleccionados', async () => {
            // Configurar el mock para devolver el resultado con la estructura de select
            employeeLeaveMock.findUnique.mockResolvedValue(expectedResult as any);

            const result = await getEmployeeLeaveByIdService({ id: LEAVE_ID });

            expect(result.id).toBe(LEAVE_ID);
            expect(result.user.dni).toBe('12345678');
            expect(employeeLeaveMock.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: LEAVE_ID },
                    select: expect.any(Object), // Verifica que usa select
                })
            );
        });

        it('Debe arrojar 404 si el permiso no existe', async () => {
            employeeLeaveMock.findUnique.mockResolvedValue(null);

            await expect(getEmployeeLeaveByIdService({ id: LEAVE_ID }))
                .rejects
                .toThrow(new AppError("Employee Leave not found", 404));
        });
    });
    
    describe('getEmployeeLeavesByUserIdService', () => {
        const input = { params: { id: USER_ID }, query: { page: 1, take: 5 } };
        const totalCount = 12;
        const mockLeaves = [baseLeave, { ...baseLeave, id: 'leave-id-456', startDate: new Date('2026-01-01') }];

        it('Debe devolver la lista paginada de permisos para un usuario específico', async () => {
            userMock.findUnique.mockResolvedValue(baseUser as any);
            employeeLeaveMock.findMany.mockResolvedValue(mockLeaves as any);
            employeeLeaveMock.count.mockResolvedValue(totalCount);

            const result = await getEmployeeLeavesByUserIdService(input);

            expect(result.employeeLeaves).toHaveLength(2);
            expect(result.currentPage).toBe(1);
            expect(result.totalPages).toBe(3); // Math.ceil(12 / 5)
            
            expect(employeeLeaveMock.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { userId: USER_ID },
                    skip: 0, // (1 - 1) * 5
                    take: 5,
                    include: expect.any(Object),
                })
            );
        });

        it('Debe arrojar 404 si el usuario no existe', async () => {
            userMock.findUnique.mockResolvedValue(null);

            await expect(getEmployeeLeavesByUserIdService(input))
                .rejects
                .toThrow(new AppError("User not found", 404));
        });
    });

    describe('updateEmployeeLeaveService', () => {
        const updateInput = { 
            params: { id: LEAVE_ID }, 
            body: { 
                startDate: '2025-12-10T00:00:00Z', // Nueva fecha
                reason: 'Viaje extendido' 
            } 
        };
        const mockUpdatedLeave = { ...baseLeave, ...updateInput.body, reason: 'Viaje extendido' };

        beforeEach(() => {
            // Mocks que deben existir al inicio de cualquier update
            employeeLeaveMock.findUnique.mockResolvedValue(baseLeave as any); 
            employeeLeaveMock.findFirst.mockResolvedValue(null); // Por defecto, sin conflictos
            appointmentMock.findFirst.mockResolvedValue(null); // Por defecto, sin conflictos
            employeeLeaveMock.update.mockResolvedValue(mockUpdatedLeave as any);
        });

        it('Debe actualizar solo el reason si no se cambian las fechas', async () => {
            const inputNoDates = { 
                params: { id: LEAVE_ID }, 
                body: { reason: 'Motivo Nuevo' } 
            };
            const mockUpdatedNoDates = { ...baseLeave, reason: 'Motivo Nuevo' };
            employeeLeaveMock.update.mockResolvedValue(mockUpdatedNoDates as any);

            await updateEmployeeLeaveService(inputNoDates);
            
            // La validación de conflicto NO DEBE ser llamada si no hay cambio de fechas
            expect(employeeLeaveMock.findFirst).not.toHaveBeenCalledWith(
                expect.objectContaining({ id: { not: LEAVE_ID } })
            );

            expect(employeeLeaveMock.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({ reason: 'Motivo Nuevo' }),
                })
            );
        });

        it('Debe actualizar las fechas y pasar la validación de conflictos (excluyendo el propio ID)', async () => {
            await updateEmployeeLeaveService(updateInput);

            // Verifica que la validación SÍ se llama y que EXCLUYE el permiso actual (id: { not: id })
            expect(employeeLeaveMock.findFirst).toHaveBeenCalledWith(
                expect.objectContaining({ 
                    where: expect.objectContaining({
                        id: { not: LEAVE_ID }, 
                        userId: USER_ID 
                    })
                })
            );
            
            // Verifica que la actualización finaliza con las fechas convertidas a Date
            expect(employeeLeaveMock.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        startDate: expect.any(Date),
                        reason: 'Viaje extendido',
                    }),
                })
            );
        });
        
        it('Debe arrojar 400 si se intenta actualizar un permiso cancelado', async () => {
            const canceledLeave = { ...baseLeave, isActive: false };
            employeeLeaveMock.findUnique.mockResolvedValue(canceledLeave as any); 

            await expect(updateEmployeeLeaveService(updateInput))
                .rejects
                .toThrow(new AppError("Cannot update a canceled employee leave", 400));
        });

        it('Debe arrojar 409 si hay conflicto con otro permiso activo (excluyendo el actual)', async () => {
            const conflict = { ...baseLeave, id: 'another-leave' }; // Otro ID diferente al actual
            
            employeeLeaveMock.findUnique.mockResolvedValue(baseLeave as any); // El permiso a actualizar existe
            employeeLeaveMock.findFirst.mockResolvedValue(conflict as any); // Se encuentra el conflicto (otro permiso)

            await expect(updateEmployeeLeaveService(updateInput))
                .rejects
                .toThrow('Psychologist already has an active leave');
        });
        
        it('Debe arrojar 409 si la nueva fecha de permiso colisiona con una cita programada', async () => {
            const conflictAppointment: MockedAppointment = {
                startDate: new Date('2025-12-10T10:00:00Z'), // Colisiona con la nueva fecha
                endDate: new Date('2025-12-10T11:00:00Z'),
                patient: { firstName: 'Maria', lastName: 'Gomez' }
            };

            employeeLeaveMock.findUnique.mockResolvedValue(baseLeave as any); 
            employeeLeaveMock.findFirst.mockResolvedValue(null);
            appointmentMock.findFirst.mockResolvedValue(conflictAppointment as any); 

            await expect(updateEmployeeLeaveService(updateInput))
                .rejects
                .toThrow('Psychologist has scheduled appointments during this period');
        });
    });

});