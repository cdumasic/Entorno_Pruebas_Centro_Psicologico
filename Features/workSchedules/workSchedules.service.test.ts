jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);

import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
import {
    createWorkScheduleService,
    getAllWorkSchedulesService,
    getWorkScheduleByIdService,
    getWorkSchedulesByUserIdService,
    updateWorkScheduleService,
} from '../../src/features/workSchedules/service';
import {
    CreateWorkScheduleInput,
    GetAllWorkSchedulesInput,
    GetWorkScheduleByIdInput,
    GetWorkSchedulesByUserIdInput,
    UpdateWorkScheduleInput,
} from '../../src/features/workSchedules/schema'; // Importamos los tipos de tu schema.ts

// Interceptamos la importación del módulo real de Prisma
import prisma from '../../src/lib/prisma'; 
const prismaMock = prisma as any; 

// --- CONSTANTES Y MOCKS ---
const USER_ID = 'user-0001-a1b2c3d4';
const OFFICE_ID = 'office-0001-e5f6g7h8';
const SCHEDULE_ID = 'schedule-0001-i9j0k1l2';

const MOCK_USER_BASE = { id: USER_ID, firstName: 'John', lastName: 'Doe', email: 'j@d.com', dni: '1234' };
const MOCK_OFFICE = { id: OFFICE_ID, name: 'Office Alpha' };

const MOCK_USER_SELECT = { // Los campos que se seleccionan en el include de user
    id: MOCK_USER_BASE.id, 
    firstName: MOCK_USER_BASE.firstName, 
    lastName: MOCK_USER_BASE.lastName, 
    email: MOCK_USER_BASE.email, 
    dni: MOCK_USER_BASE.dni 
};

const MOCK_SCHEDULE_BASE = {
    day: 'MONDAY' as const,
    startTime: '2025-10-25T08:00:00.000Z',
    endTime: '2025-10-25T16:00:00.000Z',
};

// Mock de Horario Completo con relaciones (para respuesta de DB)
const MOCK_FULL_SCHEDULE = {
    id: SCHEDULE_ID,
    userId: USER_ID,
    officeId: OFFICE_ID,
    ...MOCK_SCHEDULE_BASE,
    createdAt: new Date('2024-01-01T10:00:00.000Z'),
    updatedAt: new Date('2024-01-01T10:00:00.000Z'),
    user: MOCK_USER_SELECT,
    office: MOCK_OFFICE,
};

// =================================================================================
// WORK SCHEDULE SERVICES - UNIT TESTS
// =================================================================================
describe('WorkSchedule Service Unit Tests', () => {
    
    // Aseguramos que los mocks estén limpios antes de cada test
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // -----------------------------------------------------------------------------
    // createWorkScheduleService
    // -----------------------------------------------------------------------------
    describe('createWorkScheduleService', () => {
        const input: CreateWorkScheduleInput = {
            userId: USER_ID,
            officeId: OFFICE_ID,
            ...MOCK_SCHEDULE_BASE,
        };
        
        // La estructura que espera Prisma
        const expectedCreateData = {
            day: input.day,
            startTime: input.startTime,
            endTime: input.endTime,
            user: { connect: { id: USER_ID } },
            office: { connect: { id: OFFICE_ID } },
        };

        it('Debe crear un horario de trabajo y devolver el objeto creado con relaciones', async () => {
            // Setup mocks de dependencias y el resultado de la creación
            prismaMock.user.findUnique.mockResolvedValue(MOCK_USER_BASE);
            prismaMock.office.findUnique.mockResolvedValue(MOCK_OFFICE);
            prismaMock.workSchedule.create.mockResolvedValue(MOCK_FULL_SCHEDULE);

            const result = await createWorkScheduleService(input);

            // Verificaciones
            expect(result).toEqual(MOCK_FULL_SCHEDULE);
            expect(prismaMock.user.findUnique).toHaveBeenCalledWith({ where: { id: USER_ID } });
            expect(prismaMock.workSchedule.create).toHaveBeenCalledWith(expect.objectContaining({
                data: expectedCreateData,
                include: { user: true, office: true },
            }));
        });

        it('Debe lanzar AppError 404 si el usuario no existe', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await expect(createWorkScheduleService(input)).rejects.toThrow(
                new AppError('Usuario no encontrado', 404)
            );
            expect(prismaMock.workSchedule.create).not.toHaveBeenCalled();
        });

        it('Debe lanzar AppError 404 si la oficina no existe', async () => {
            prismaMock.user.findUnique.mockResolvedValue(MOCK_USER_BASE);
            prismaMock.office.findUnique.mockResolvedValue(null); 

            await expect(createWorkScheduleService(input)).rejects.toThrow(
                new AppError('Oficina no encontrada', 404)
            );
            expect(prismaMock.workSchedule.create).not.toHaveBeenCalled();
        });

        it('Debe lanzar AppError 500 si la creación en Prisma falla (devuelve null)', async () => {
            prismaMock.user.findUnique.mockResolvedValue(MOCK_USER_BASE);
            prismaMock.office.findUnique.mockResolvedValue(MOCK_OFFICE);
            prismaMock.workSchedule.create.mockResolvedValue(null); 

            await expect(createWorkScheduleService(input)).rejects.toThrow(
                new AppError('Error creando el horario de trabajo', 500)
            );
        });
    });

    // -----------------------------------------------------------------------------
    // getAllWorkSchedulesService
    // -----------------------------------------------------------------------------
    describe('getAllWorkSchedulesService', () => {
        const input: GetAllWorkSchedulesInput = { page: 2, take: 5 };
        const MOCK_SCHEDULES = [MOCK_FULL_SCHEDULE];
        const TOTAL_COUNT = 12;

        it('Debe devolver la lista paginada y metadatos correctos', async () => {
            prismaMock.workSchedule.findMany.mockResolvedValue(MOCK_SCHEDULES);
            prismaMock.workSchedule.count.mockResolvedValue(TOTAL_COUNT);

            const result = await getAllWorkSchedulesService(input);

            // Verificaciones de llamadas a Prisma
            expect(prismaMock.workSchedule.findMany).toHaveBeenCalledWith(expect.objectContaining({
                take: 5,
                skip: 5, // (2 - 1) * 5
                orderBy: { createdAt: 'desc' },
            }));
            expect(prismaMock.workSchedule.count).toHaveBeenCalledTimes(1);

            // Verificaciones de la respuesta
            expect(result.currentPage).toBe(2);
            expect(result.totalPages).toBe(3); // Math.ceil(12 / 5) = 3
            expect(result.workSchedules).toEqual(MOCK_SCHEDULES);
        });
    });

    // -----------------------------------------------------------------------------
    // getWorkScheduleByIdService
    // -----------------------------------------------------------------------------
    describe('getWorkScheduleByIdService', () => {
        const input: GetWorkScheduleByIdInput = { id: SCHEDULE_ID };

        it('Debe devolver el horario si es encontrado', async () => {
            prismaMock.workSchedule.findUnique.mockResolvedValue(MOCK_FULL_SCHEDULE);

            const result = await getWorkScheduleByIdService(input);

            // Verificación de llamadas
            expect(result).toEqual(MOCK_FULL_SCHEDULE);
            expect(prismaMock.workSchedule.findUnique).toHaveBeenCalledWith(expect.objectContaining({
                where: { id: SCHEDULE_ID },
            }));
        });

        it('Debe lanzar AppError 404 si el horario no existe', async () => {
            prismaMock.workSchedule.findUnique.mockResolvedValue(null);

            await expect(getWorkScheduleByIdService(input)).rejects.toThrow(
                new AppError('Horario de trabajo no encontrado', 404)
            );
        });
    });

    // -----------------------------------------------------------------------------
    // getWorkSchedulesByUserIdService
    // -----------------------------------------------------------------------------
    describe('getWorkSchedulesByUserIdService', () => {
        const input: GetWorkSchedulesByUserIdInput = {
            params: { id: USER_ID },
            query: { page: 1, take: 10 },
        };
        const MOCK_SCHEDULES = [MOCK_FULL_SCHEDULE];
        const TOTAL_COUNT = 5;

        it('Debe devolver los horarios del usuario y metadatos correctos', async () => {
            prismaMock.user.findUnique.mockResolvedValue(MOCK_USER_BASE);
            prismaMock.workSchedule.findMany.mockResolvedValue(MOCK_SCHEDULES);
            prismaMock.workSchedule.count.mockResolvedValue(TOTAL_COUNT);

            const result = await getWorkSchedulesByUserIdService(input);

            // Verificaciones de llamadas a Prisma
            expect(prismaMock.workSchedule.findMany).toHaveBeenCalledWith(expect.objectContaining({
                where: { userId: USER_ID },
                take: 10,
                skip: 0,
            }));
            expect(prismaMock.workSchedule.count).toHaveBeenCalledWith({ where: { userId: USER_ID } });

            // Verificaciones de la respuesta
            expect(result.workSchedules).toEqual(MOCK_SCHEDULES);
            expect(result.totalPages).toBe(1); 
        });

        it('Debe lanzar AppError 404 si el usuario no existe', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await expect(getWorkSchedulesByUserIdService(input)).rejects.toThrow(
                new AppError('Usuario no encontrado', 404)
            );
            expect(prismaMock.workSchedule.findMany).not.toHaveBeenCalled();
        });
    });

    // -----------------------------------------------------------------------------
    // updateWorkScheduleService
    // -----------------------------------------------------------------------------
    describe('updateWorkScheduleService', () => {
        const NEW_USER_ID = 'new-user-id';
        const NEW_OFFICE_ID = 'new-office-id';

        const updateInput: UpdateWorkScheduleInput = {
            params: { id: SCHEDULE_ID },
            body: {
                day: 'FRIDAY',
                userId: NEW_USER_ID, 
                officeId: NEW_OFFICE_ID, 
            },
        };

        it('Debe actualizar campos y relaciones y devolver el horario actualizado', async () => {
            const MOCK_UPDATED_SCHEDULE = { ...MOCK_FULL_SCHEDULE, day: 'FRIDAY', userId: NEW_USER_ID };
            
            // 1. Mock de existencia del horario
            prismaMock.workSchedule.findUnique.mockResolvedValue(MOCK_FULL_SCHEDULE);
            // 2. Mock de validación de nuevas relaciones
            prismaMock.user.findUnique.mockResolvedValue({ id: NEW_USER_ID });
            prismaMock.office.findUnique.mockResolvedValue({ id: NEW_OFFICE_ID });
            // 3. Mock de la actualización final
            prismaMock.workSchedule.update.mockResolvedValue(MOCK_UPDATED_SCHEDULE);

            const result = await updateWorkScheduleService(updateInput);

            // Verificación de llamadas
            expect(prismaMock.workSchedule.findUnique).toHaveBeenCalledWith({ where: { id: SCHEDULE_ID } });
            expect(prismaMock.user.findUnique).toHaveBeenCalledWith({ where: { id: NEW_USER_ID } });
            expect(prismaMock.office.findUnique).toHaveBeenCalledWith({ where: { id: NEW_OFFICE_ID } });
            
            // Verificación del update con estructura 'connect'
            expect(prismaMock.workSchedule.update).toHaveBeenCalledWith(expect.objectContaining({
                where: { id: SCHEDULE_ID },
                data: {
                    day: 'FRIDAY',
                    user: { connect: { id: NEW_USER_ID } },
                    office: { connect: { id: NEW_OFFICE_ID } },
                },
            }));
            
            // Verificación de la respuesta
            expect(result.day).toBe('FRIDAY');
        });
        
        it('Debe lanzar AppError 404 si el Horario de Trabajo no existe para actualizar', async () => {
            prismaMock.workSchedule.findUnique.mockResolvedValue(null);

            await expect(updateWorkScheduleService(updateInput)).rejects.toThrow(
                new AppError('Horario de trabajo no encontrado', 404)
            );
            expect(prismaMock.workSchedule.update).not.toHaveBeenCalled();
        });

        it('Debe lanzar AppError 404 si se intenta actualizar con un userId que no existe', async () => {
            prismaMock.workSchedule.findUnique.mockResolvedValue(MOCK_FULL_SCHEDULE);
            prismaMock.user.findUnique.mockResolvedValue(null); // Nuevo usuario no existe

            await expect(updateWorkScheduleService(updateInput)).rejects.toThrow(
                new AppError('Usuario no encontrado', 404)
            );
            expect(prismaMock.workSchedule.update).not.toHaveBeenCalled();
        });
        
        it('Debe lanzar AppError 404 si se intenta actualizar con un officeId que no existe', async () => {
            prismaMock.workSchedule.findUnique.mockResolvedValue(MOCK_FULL_SCHEDULE);
            prismaMock.user.findUnique.mockResolvedValue({ id: NEW_USER_ID }); // Usuario existe
            prismaMock.office.findUnique.mockResolvedValue(null); // Nueva oficina no existe

            await expect(updateWorkScheduleService(updateInput)).rejects.toThrow(
                new AppError('Oficina no encontrada', 404)
            );
            expect(prismaMock.workSchedule.update).not.toHaveBeenCalled();
        });
    });
});
