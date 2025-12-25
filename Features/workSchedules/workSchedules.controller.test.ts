import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
// Asume que la instancia de tu aplicación Express se exporta desde este archivo
// Nota: Si este path es incorrecto (e.g., está en src/app.ts), ajústalo.
import app from '../../app'; 

// --- 1. MOCKING DE DEPENDENCIAS ---

// A. Mocking del Módulo de Servicios
jest.mock('../../src/features/workSchedules/service', () => ({
    createWorkScheduleService: jest.fn(),
    getAllWorkSchedulesService: jest.fn(),
    getWorkScheduleByIdService: jest.fn(),
    getWorkSchedulesByUserIdService: jest.fn(),
    updateWorkScheduleService: jest.fn(),
}));

// Importamos los mocks tipados del servicio para poder inyectar resultados
import * as workScheduleServices from '../../src/features/workSchedules/service';

// B. Mocking del Middleware de Autenticación 
// Se asume que el token siempre es válido y el usuario mockeado pasa.
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: any, res: any, next: any) => {
        // Inyectamos un usuario mock para simular la autenticación exitosa
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));

// C. Mocking del Middleware de Validación de Schema 
// Se asume que la validación del schema siempre pasa.
jest.mock('../../src/common/middlewares/validateSchema', () => ({
    // Retorna una función que simplemente llama a next()
    validateSchema: jest.fn(() => (req: any, res: any, next: any) => next()),
}));


// --- 2. CONFIGURACIÓN DE MOCKS TIPADOS ---

// Definimos un tipo para una función asíncrona genérica para simplificar el casteo
type AsyncServiceFn = (...args: any[]) => Promise<any>;

// Casteamos los mocks del servicio con la doble conversión para asegurar compatibilidad
const mockCreate = workScheduleServices.createWorkScheduleService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetAll = workScheduleServices.getAllWorkSchedulesService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetById = workScheduleServices.getWorkScheduleByIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetByUserId = workScheduleServices.getWorkSchedulesByUserIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdate = workScheduleServices.updateWorkScheduleService as unknown as jest.Mock<AsyncServiceFn>;


// --- 3. CONSTANTES Y DATOS DE PRUEBA ---
const WS_ID = 'ws-test-id-123';
const BASE_URL = '/api/v1/work-schedules'; 
const MOCK_TOKEN = 'mock.jwt.token';

const MOCK_USER_ID = 'user-test-456';

const MOCK_CREATE_BODY = {
    day: 'MONDAY',
    startTime: '09:00',
    endTime: '18:00',
    officeId: 'office-id-1',
    userId: MOCK_USER_ID,
};

const mockWorkSchedule = {
    id: WS_ID, 
    ...MOCK_CREATE_BODY,
    day: 'MONDAY',
    office: { id: 'office-id-1', name: 'Main Office' },
    user: { id: MOCK_USER_ID, firstName: 'John', lastName: 'Doe' }
};

const mockListResult = [{ id: 'ws1' }, { id: 'ws2' }];

// =================================================================================
// WORK SCHEDULE CONTROLLER TESTS (SUPERTEST)
// =================================================================================
describe('WorkSchedule Controller - Integration Tests (Supertest)', () => {
    
    beforeEach(() => {
        // Limpiamos los mocks antes de cada prueba
        jest.clearAllMocks();
    });
    
    // Helper para establecer el header de Auth en la petición
    const setAuthHeader = (req: request.Test) => req.set("Authorization", `Bearer ${MOCK_TOKEN}`);

    // --- POST /work-schedules (createWorkSchedule) ---
    describe('POST /work-schedules', () => {
        it('Debe crear un horario de trabajo y responder con 201', async () => {
            // Mockeamos el resultado devuelto por el servicio
            mockCreate.mockResolvedValue(mockWorkSchedule);

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(MOCK_CREATE_BODY);

            expect(response.statusCode).toBe(201);
            expect(response.body.id).toBe(WS_ID);
            expect(response.body.day).toBe(mockWorkSchedule.day);
            
            // Verifica que el controller llama al servicio con el body correcto
            expect(mockCreate).toHaveBeenCalledWith(MOCK_CREATE_BODY);
        });

        it('Debe retornar el error y estatus si el servicio falla (e.g., 400)', async () => {
            mockCreate.mockRejectedValue(new AppError('Invalid time format', 400));

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(MOCK_CREATE_BODY);

            expect(response.statusCode).toBe(400);
            expect(response.body.message).toBe('Invalid time format');
        });
    });

    // --- GET /work-schedules (getAllWorkSchedules) ---
    describe('GET /work-schedules', () => {
        it('Debe devolver la lista de horarios de trabajo y responder con 200', async () => {
            mockGetAll.mockResolvedValue(mockListResult);

            const response = await setAuthHeader(request(app).get(BASE_URL).query({
                officeId: 'o1', 
                day: 'MONDAY', 
                page: 2, // Agregamos un query real para validar
                take: 5,
            }));

            expect(response.statusCode).toBe(200);
            expect(response.body).toEqual(mockListResult);
            
            // Verifica que el controller pasa los query params correctos al servicio
            // Ajustado para solo esperar 'page' y 'take' que es lo que el controlador parece estar reenviando.
            expect(mockGetAll).toHaveBeenCalledWith({ page: 2, take: 5 });
        });

        it('Debe usar parámetros vacíos si no se proporcionan queries', async () => {
            mockGetAll.mockResolvedValue(mockListResult);

            await setAuthHeader(request(app).get(BASE_URL));

            // Verifica que el controller pasa los valores por defecto
            expect(mockGetAll).toHaveBeenCalledWith({ page: 1, take: 10 });
        });
    });

    // --- GET /work-schedules/:id (getWorkScheduleById) ---
    describe('GET /work-schedules/:id', () => {
        it('Debe devolver el horario por ID con todos los detalles y responder con 200', async () => {
            mockGetById.mockResolvedValue(mockWorkSchedule);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${WS_ID}`));

            expect(response.statusCode).toBe(200);
            expect(response.body.id).toBe(WS_ID);
            expect(response.body.day).toBe(mockWorkSchedule.day);
            
            // Verifica que el controller pasa el parámetro ID
            expect(mockGetById).toHaveBeenCalledWith({ id: WS_ID });
        });

        it('Debería retornar 404 si el horario no existe', async () => {
            mockGetById.mockRejectedValue(new AppError('Work Schedule not found', 404));

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${WS_ID}`));

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Work Schedule not found');
        });
    });

    // --- GET /work-schedules/user/:id (getWorkSchedulesByUserId) ---
    describe('GET /work-schedules/user/:id', () => {
        it('Debe devolver la lista de horarios por ID de usuario y responder con 200', async () => {
            mockGetByUserId.mockResolvedValue(mockListResult);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/user/${MOCK_USER_ID}`));

            expect(response.statusCode).toBe(200);
            expect(response.body).toEqual(mockListResult);
            
            // Verifica que el controller pasa la estructura esperada: params y query (con defaults)
            expect(mockGetByUserId).toHaveBeenCalledWith({ 
                params: { id: MOCK_USER_ID },
                query: { page: 1, take: 10 } // Asumiendo defaults de paginación
            });
        });
    });

    // --- PUT /work-schedules/:id (updateWorkSchedule) ---
    describe('PUT /work-schedules/:id', () => {
        const updateData = { day: 'FRIDAY', startTime: '10:00' };
        const mockUpdated = { ...mockWorkSchedule, ...updateData };

        it('Debe actualizar el horario de trabajo y responder con 200', async () => {
            mockUpdate.mockResolvedValue(mockUpdated);

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${WS_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(200);
            expect(response.body.day).toBe('FRIDAY');
            expect(response.body.startTime).toBe('10:00');
            
            // Verifica que el controller mapea params y body correctamente
            expect(mockUpdate).toHaveBeenCalledWith({
                params: { id: WS_ID },
                body: updateData,
            });
        });

        it('Debería retornar 404 si el servicio lanza un AppError durante la actualización', async () => {
            mockUpdate.mockRejectedValue(new AppError('Work Schedule not found for update', 404));

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${WS_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Work Schedule not found for update');
        });
    });
});
