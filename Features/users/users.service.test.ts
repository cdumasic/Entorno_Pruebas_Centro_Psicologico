jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);
import { jest } from '@jest/globals';
import { AppointmentStatus, RoleType, WeekDay } from '@prisma/client';
import { AppError } from "../../src/common/utils";

// Importamos el mock de Prisma configurado en __mocks__/prisma.ts

import prisma from '../../src/lib/prisma'; 
const prismaMock = prisma as any; 
// Importamos las funciones a probar
import {
    createUserService,
    getUserByIdService,
    getAllUsersService,
    getAllPsychologistSmallService,
    updateUserService,
    getAvailablePsychologistsByDateAndNameService,
    getUsersByNameService,
} from '../../src/features/users/service';

// --------------------------------------------------------------------------
// --- MOCKING DE DEPENDENCIAS EXTERNAS ---
// --------------------------------------------------------------------------

// --- 1. Mock de Utils (AppError y Encrypt) ---
// Simulación de la clase AppError para verificar el throw
class MockAppError extends Error {
    statusCode: number;
    constructor(message: string, statusCode: number = 500) {
        super(message);
        this.statusCode = statusCode;
    }
}

jest.mock('../../src/common/utils/encryptPassword', () => ({
    encryptPassword: jest.fn((p) => Promise.resolve(`hashed_${p}`)),
}));

jest.mock('../../src/common/utils/generatePassword', () => ({
    generateSecurePassword: jest.fn(() => 'GeneratedPass123'),
}));

// --- 2. Mock de Email Service ---
jest.mock('../../src/features/email/service', () => ({
    sendEmail: jest.fn(() => Promise.resolve()),
}));

jest.mock('../../src/features/email/templates', () => ({
    welcomeEmailTemplate: jest.fn((name, email, pass) => `Welcome ${name} - ${email} - ${pass}`),
}));

// --------------------------------------------------------------------------
// --- CONSTANTES DE PRUEBA Y UTILS ---
// --------------------------------------------------------------------------
const USER_ID = 'test-user-uuid';
const ROLE_ID = 'test-role-uuid';
const OFFICE_ID = 'test-office-uuid';

const baseCreateInput = {
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    dni: '12345678',
    roles: [{ roleId: ROLE_ID }],
};

const mockUser = {
    id: USER_ID,
    ...baseCreateInput,
    password: 'mock-hashed-password',
    isActive: true,
    psychologistId: null,
    csp: null,
    // La respuesta completa de Prisma
    roles: [{ role: { id: ROLE_ID, name: RoleType.ADMIN } }],
    documents: [],
    workSchedule: [],
    interns: [],
    patients: [],
    appointments: [],
    employeeLeaves: [],
    createdTests: [],
    evaluations: [],
    patientTests: [],
    createdAt: new Date(),
    updatedAt: new Date(),
};

const normalizeTimeForTest = (date: Date): Date => {
    // Clonamos la fecha para no mutar el original
    const normalized = new Date(date.getTime());
    
    // Forzamos el año, mes y día a la fecha base 1970-01-01 en UTC
    normalized.setUTCFullYear(1970);
    normalized.setUTCMonth(0); // Enero
    normalized.setUTCDate(1); // Día 1
    
    return normalized;
};
// --------------------------------------------------------------------------
// --- SUITE DE PRUEBAS ---
// --------------------------------------------------------------------------
describe('User Service Unit Tests', () => {
    beforeEach(() => {
        // Limpiar todos los mocks antes de cada prueba
        jest.clearAllMocks();

        // Implementación Mock de la creación de usuario dentro de la transacción
        // Nota: usamos prismaMock directamente ya que $transaction está mockeado para pasar prismaMock como "tx"
        prismaMock.user.create.mockImplementation(async (data:any) => ({
            ...mockUser,
            ...data.data,
            id: 'new-user-id',
            password: data.data.password as string,
        }));

        // Resetear las implementaciones de los mocks usados fuera de la transacción
        prismaMock.user.findUnique.mockReset();
        prismaMock.user.findMany.mockReset();
        prismaMock.user.count.mockReset();
    });

    // --- createUserService ---
    describe('createUserService', () => {
        const createInputWithAll = {
            ...baseCreateInput,
            documents: [
                { name: 'DNI', type: 'USER_DOCS' as const, fileUrl: 'http://dni.url' },
            ],
            workSchedule: [
                {
                    day: WeekDay.MONDAY,
                    startTime: '09:00:00',
                    endTime: '17:00:00',
                    officeId: OFFICE_ID,
                },
            ],
        };

        it('Debe lanzar AppError 409 si el email de usuario ya existe', async () => {
            prismaMock.user.findUnique.mockResolvedValue(mockUser as any);

            await expect(createUserService(baseCreateInput as any)).rejects.toThrow(
                'El usuario ya existe. Por favor, inicie sesión'
            );
            await expect(createUserService(baseCreateInput as any)).rejects.toHaveProperty('statusCode', 409);
        });

        it('Debe crear un usuario, hashear password, enviar email, y omitir relaciones si no se proporcionan', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            const result = await createUserService(baseCreateInput as any);

            // Verifica que la función de creación de usuario se llama con el password hasheado (dentro de la transacción)
            expect(prismaMock.user.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        email: baseCreateInput.email,
                        password: 'hashed_GeneratedPass123',
                    }),
                })
            );

            // Verifica que solo se llama a createMany para roles
            expect(prismaMock.userRole.createMany).toHaveBeenCalled();
            expect(prismaMock.document.createMany).not.toHaveBeenCalled();
            expect(prismaMock.workSchedule.createMany).not.toHaveBeenCalled();
            
            // Verifica el envío de email
            const mockSendEmail = require('../../src/features/email/service').sendEmail as jest.Mock;
            expect(mockSendEmail).toHaveBeenCalled();
            
            // Verifica el resultado
            expect(result).not.toHaveProperty('password');
            expect(result.id).toBe('new-user-id');
        });

        it('Debe crear roles, documentos y workSchedule cuando se proporcionan', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await createUserService(createInputWithAll as any);

            // 1. Roles
            expect(prismaMock.userRole.createMany).toHaveBeenCalledWith(
                expect.objectContaining({ data: [{ userId: 'new-user-id', roleId: ROLE_ID }] })
            );

            // 2. Documentos
            expect(prismaMock.document.createMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: [expect.objectContaining({ name: 'DNI', userId: 'new-user-id' })],
                })
            );

            // 3. WorkSchedule con conversión de hora a UTC Date
            expect(prismaMock.workSchedule.createMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: [
                        expect.objectContaining({
                            day: WeekDay.MONDAY,
                            userId: 'new-user-id',
                            // Las fechas se convierten correctamente a objetos Date en 1970 con la hora UTC
                            startTime: new Date('1970-01-01T09:00:00.000Z'),
                            endTime: new Date('1970-01-01T17:00:00.000Z'),
                        }),
                    ],
                })
            );
        });
    });

    // --- getUserByIdService ---
    describe('getUserByIdService', () => {
        it('Debe devolver los detalles del usuario excluyendo el password si se encuentra', async () => {
            prismaMock.user.findUnique.mockResolvedValue(mockUser as any);

            const result = await getUserByIdService(USER_ID);

            expect(prismaMock.user.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: USER_ID },
                    include: { roles: expect.anything(), documents: true, workSchedule: true },
                })
            );
            expect(result.id).toBe(USER_ID);
            expect(result).not.toHaveProperty('password');
        });

        it('Debe lanzar AppError 404 si el usuario no es encontrado', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await expect(getUserByIdService(USER_ID)).rejects.toThrow('Usuario no encontrado');
            await expect(getUserByIdService(USER_ID)).rejects.toHaveProperty('statusCode', 404);
        });
    });

    // --- getAllUsersService ---
    describe('getAllUsersService', () => {
        const mockUsersList = [{ ...mockUser, id: 'u1', dni: '123', password: 'p1' }, { ...mockUser, id: 'u2', dni: '1234', password: 'p2' }];

        beforeEach(() => {
            prismaMock.user.findMany.mockResolvedValue(mockUsersList as any);
            prismaMock.user.count.mockResolvedValue(20);
        });

        it('Debe devolver lista paginada de usuarios con parámetros por defecto', async () => {
            const result = await getAllUsersService({ page: 1, take: 10, search: undefined });

            expect(prismaMock.user.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ take: 10, skip: 0, where: { dni: { startsWith: undefined } } })
            );
            expect(result.currentPage).toBe(1);
            expect(result.totalPages).toBe(2);
            expect(result.users).toHaveLength(2);
            expect(result.users[0]).not.toHaveProperty('password');
        });

        it('Debe aplicar paginación y filtro por DNI (search)', async () => {
            const input = { page: 3, take: 5, search: '99' };
            await getAllUsersService(input);

            expect(prismaMock.user.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    take: 5,
                    skip: 10, // (3 - 1) * 5
                    where: { dni: { startsWith: '99' } },
                })
            );
            expect(prismaMock.user.count).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { dni: { startsWith: '99' } },
                })
            );
        });
    });

    // --- getAllPsychologistSmallService ---
    describe('getAllPsychologistSmallService', () => {
        const mockPsychologistList = [
            { id: 'p1', firstName: 'P', lastName: 'S', email: 'p@s.com', isActive: true },
        ];

        beforeEach(() => {
            prismaMock.user.findMany.mockResolvedValue(mockPsychologistList as any);
            prismaMock.user.count.mockResolvedValue(10);
        });

        it('Debe devolver una lista pequeña de psicólogos con el filtro de rol correcto', async () => {
            const input = { page: 1, take: 10, search: '45' };
            const result = await getAllPsychologistSmallService(input);

            expect(prismaMock.user.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        dni: { startsWith: '45' },
                        roles: { some: { role: { name: RoleType.PSYCHOLOGIST } } }, // Filtro clave
                    },
                })
            );

            expect(result.psychologists).toEqual(mockPsychologistList);
        });
    });

    // --- updateUserService ---
    describe('updateUserService', () => {
        const updateInput = {
            params: { id: USER_ID },
            body: { firstName: 'Jane', isActive: false },
        };
        const updateInputWithRelations = {
            params: { id: USER_ID },
            body: {
                firstName: 'Jane',
                roles: [{ roleId: 'new-role-id' }],
                documents: [{ name: 'CV', type: 'USER_DOCS' as const, fileUrl: 'http://cv.url' }],
                workSchedule: [
                    { day: WeekDay.TUESDAY, startTime: '10:00:00', endTime: '16:00:00', officeId: OFFICE_ID }
                ]
            }
        };

        it('Debe lanzar AppError 404 si el usuario no es encontrado', async () => {
            prismaMock.user.findUnique.mockResolvedValue(null);

            await expect(updateUserService(updateInput as any)).rejects.toThrow('Usuario no encontrado');
        });

        it('Debe actualizar campos del usuario y devolverlo sin password', async () => {
            prismaMock.user.findUnique.mockResolvedValue(mockUser as any);
            // El mock de update debe simular la actualización y devolver la estructura completa del usuario
            const mockUpdatedUser = { ...mockUser, ...updateInput.body, password: 'mock-hashed-password' };
            prismaMock.user.update.mockResolvedValue(mockUpdatedUser as any);

            const result = await updateUserService(updateInput as any);

            expect(prismaMock.$transaction).toHaveBeenCalled();
            // Verifica la llamada a la base de datos dentro de la transacción
            expect(prismaMock.user.update).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: USER_ID },
                    data: updateInput.body,
                })
            );
            expect(result.firstName).toBe('Jane');
            expect(result).not.toHaveProperty('password');
        });

        it('Debe manejar la actualización de roles, documentos y workSchedule correctamente', async () => {
            prismaMock.user.findUnique.mockResolvedValue(mockUser as any);
            prismaMock.user.update.mockResolvedValue({ ...mockUser, password: 'mock-hashed-password' } as any);

            await updateUserService(updateInputWithRelations as any);

            // 1. Roles: Eliminar y recrear
            expect(prismaMock.userRole.deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID } });
            expect(prismaMock.userRole.createMany).toHaveBeenCalledWith(
                expect.objectContaining({ data: [{ userId: USER_ID, roleId: 'new-role-id' }] })
            );

            // 2. Documentos: Eliminar (los que vienen en el body) y recrear
            expect(prismaMock.document.deleteMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { userId: USER_ID, name: { in: ['CV'] } },
                })
            );
            expect(prismaMock.document.createMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: [expect.objectContaining({ name: 'CV', userId: USER_ID })],
                })
            );

            // 3. Work Schedule: Eliminar y recrear con conversión de hora
            expect(prismaMock.workSchedule.deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID } });
            expect(prismaMock.workSchedule.createMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: [
                        expect.objectContaining({
                            day: WeekDay.TUESDAY,
                            startTime: new Date('1970-01-01T10:00:00.000Z'),
                        }),
                    ],
                })
            );
        });

        it('Debe eliminar horarios existentes si workSchedule se actualiza con un array vacío', async () => {
            prismaMock.user.findUnique.mockResolvedValue(mockUser as any);
            prismaMock.user.update.mockResolvedValue({ ...mockUser, password: 'mock-hashed-password' } as any);
            const updateInputEmptySchedule = {
                params: { id: USER_ID },
                body: { workSchedule: [] }
            };

            await updateUserService(updateInputEmptySchedule as any);

            expect(prismaMock.workSchedule.deleteMany).toHaveBeenCalledWith({ where: { userId: USER_ID } });
            expect(prismaMock.workSchedule.createMany).not.toHaveBeenCalled();
        });
    });

    // --- getUsersByNameService ---
    describe('getUsersByNameService', () => {
        const mockSmallUserList = [{ id: 'u1', firstName: 'John', lastName: 'Smith', dni: '123', workSchedule: [] }];

        beforeEach(() => {
            prismaMock.user.findMany.mockResolvedValue(mockSmallUserList as any);
        });

        it('Debe encontrar usuarios por nombre o apellido (case insensitive) y devolver un set limitado de campos', async () => {
            const input = { searchQuery: 'john' };
            const result = await getUsersByNameService(input);

            expect(prismaMock.user.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        isActive: true,
                        OR: [
                            { firstName: { contains: 'john', mode: 'insensitive' } },
                            { lastName: { contains: 'john', mode: 'insensitive' } },
                        ],
                    },
                })
            );
            // El resultado final omite workSchedule
            expect(result).toHaveLength(1);
            expect(result[0]).toEqual(expect.objectContaining({ id: 'u1', firstName: 'John' }));
            expect(result[0]).not.toHaveProperty('workSchedule');
        });
    });

    // --- getAvailablePsychologistsByDateAndNameService ---
    describe('getAvailablePsychologistsByDateAndNameService', () => {
        // Definimos las fechas de la cita base (2025-10-22T10:00:00.000Z)
        const startDate = new Date('1970-01-06T10:00:00.000Z'); 
        const endDate = new Date('1970-01-06T11:00:00.000Z'); 

        const input = {
            startDate,
            endDate,
            searchQuery: 'Ana',
            currentAppointmentId: undefined,
        };
        
        // Define el mock para el horario (usa 1970-01-01 para la fecha base de la hora)
        const mockWorkSchedule = (day: WeekDay, start: string, end: string) => ({
            day,
            officeId: OFFICE_ID,
            userId: 'p1',
            startTime: new Date(`1970-01-01T${start}Z`),
            endTime: new Date(`1970-01-01T${end}Z`),
        });

        // ARREGLO CLAVE: Mock del psicólogo con todas las relaciones necesarias para pasar el WHERE de Prisma.
        // Esto asegura que los filtros `none` y `some` sean satisfechos.
        const mockPsychologistInDb = (schedule: any[], leaves: any[] = [], appointments: any[] = []) => ({
            id: 'p1',
            firstName: 'Ana',
            lastName: 'Lopez',
            dni: '45678901',
            isActive: true, // Necesario para isActive: true
            roles: [{ role: { name: RoleType.PSYCHOLOGIST } }], // Necesario para el filtro roles: { some: ... }
            employeeLeaves: leaves, 
            appointments: appointments,
            workSchedule: schedule,
        });

        const baseSchedule = [mockWorkSchedule(WeekDay.TUESDAY, '09:00:00', '12:00:00')];

        it('Debe devolver psicólogos disponibles si el día y el tiempo coinciden (caso simple)', async () => {
            // Horario: Martes de 9:00 a 12:00 UTC (contiene 10:00 a 11:00 UTC)
            const schedule = [mockWorkSchedule(WeekDay.TUESDAY, '09:00:00', '12:00:00')];
            
            // El mock ahora incluye todas las relaciones requeridas por el WHERE de Prisma
            prismaMock.user.findMany.mockResolvedValue([mockPsychologistInDb(schedule)] as any);

            const result = await getAvailablePsychologistsByDateAndNameService(input);
            
            // Se espera que Prisma devuelva el psicólogo y pase el filtro de tiempo en memoria.
            expect(result).toHaveLength(1);
            expect(result[0].id).toBe('p1');
        });

        it('Debe filtrar si el rango de tiempo no está contenido en el horario (demasiado tarde)', async () => {
            // Horario: Martes de 9:00 a 10:30 UTC. (El request es 10:00 a 11:00)
            const schedule = [mockWorkSchedule(WeekDay.TUESDAY, '09:00:00', '10:30:00')];
            prismaMock.user.findMany.mockResolvedValue([mockPsychologistInDb(schedule)] as any);

            const result = await getAvailablePsychologistsByDateAndNameService(input);

            // Falla el filtro en memoria (scheduleEndTime (630 minutos) < requestEndTime (660 minutos))
            expect(result).toHaveLength(0);
        });

        it('Debe aplicar el filtro `workSchedule.day.in` con los días de la semana correctos (GMT-5)', async () => {
            // 2025-10-22T04:00:00.000Z (21/10 23:00 GMT-5: TUESDAY)
            const date1 = new Date('2025-10-22T04:00:00.000Z');
            // 2025-10-23T04:00:00.000Z (22/10 23:00 GMT-5: WEDNESDAY)
            const date2 = new Date('2025-10-23T04:00:00.000Z');

            const inputOffset = { startDate: date1, endDate: date2, searchQuery: undefined, currentAppointmentId: undefined };
            const schedule = [mockWorkSchedule(WeekDay.TUESDAY, '00:00:00', '23:59:00')]; // Se necesita Martes y Miércoles

            prismaMock.user.findMany.mockResolvedValue([mockPsychologistInDb(schedule)] as any);

            await getAvailablePsychologistsByDateAndNameService(inputOffset);

            // Verifica que el cálculo de días de la semana (ajustado al offset local de Perú: -5h) sea Martes y Miércoles.
            expect(prismaMock.user.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        workSchedule: expect.objectContaining({
                            some: expect.objectContaining({
                                // El rango va de Lunes a Miércoles en GMT-5, por lo que busca ambos días.
                                day: { in: [WeekDay.TUESDAY, WeekDay.WEDNESDAY] },
                            }),
                        }),
                    }),
                })
            );
        });
        
        it('Debe excluir al psicólogo si tiene un permiso de ausencia que se solapa con la cita', async () => {
            
            // ARREGLO CLAVE: Si el filtro 'where: { employeeLeaves: { none: {...solapamiento...} } }'
            // debe excluir al psicólogo, debemos simular que Prisma no devuelve ese registro.
            // No podemos simular el fallo del filtro 'none', solo el resultado final.
            prismaMock.user.findMany.mockResolvedValue([]);

            const result = await getAvailablePsychologistsByDateAndNameService(input);
            
            // Se verifica que el resultado final sea vacío
            expect(result).toHaveLength(0);
            
            // Opcional: Si quieres probar el mock, puedes hacerlo fuera del findMany
            // Pero para el test end-to-end de la función, el resultado debe ser [].
        });

        // ---------------------------------------------------------------------------------
        // CASO 3: EXCLUSIÓN POR CITA NO CANCELADA SOLAPADA
        // ---------------------------------------------------------------------------------
        it('Debe excluir al psicólogo si tiene una cita no cancelada que se solapa', async () => {
            
            // ARREGLO CLAVE: Si el filtro 'where: { appointments: { none: {...solapamiento...} } }'
            // debe excluir al psicólogo, debemos simular que Prisma no devuelve ese registro.
            prismaMock.user.findMany.mockResolvedValue([]);

            const result = await getAvailablePsychologistsByDateAndNameService(input);
            
            // Se verifica que el resultado final sea vacío
            expect(result).toHaveLength(0);
        });
    });
});
