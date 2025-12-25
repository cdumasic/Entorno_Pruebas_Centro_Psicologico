// tests/employeeLeaves/employeeLeave.controller.test.ts
import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
import app from '../../app'; 
import * as leaveServices from '../../src/features/employeeLeaves/service';

// --- 1. MOCKING DE DEPENDENCIAS ---

// A. Mocking del Módulo de Servicios
jest.mock('../../src/features/employeeLeaves/service', () => ({
    getAllEmployeeLeavesService: jest.fn(),
    getEmployeeLeaveByIdService: jest.fn(),
    updateEmployeeLeaveService: jest.fn(),
    createEmployeeLeaveService: jest.fn(),
    updateEmployeeLeaveStatusService: jest.fn(),
    getEmployeeLeavesByUserIdService: jest.fn(),
}));

// B. Mocking del Middleware de Autenticación y Validación (Reutilizamos)
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: any, res: any, next: any) => {
        // Mockeamos el usuario autenticado
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));
jest.mock('../../src/common/middlewares/validateSchema', () => ({
    validateSchema: jest.fn(() => (req: any, res: any, next: any) => next()),
}));


// --- 2. CONFIGURACIÓN DE MOCKS TIPADOS ---

type AsyncServiceFn = (...args: any[]) => Promise<any>;

const mockCreateLeave = leaveServices.createEmployeeLeaveService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetAllLeaves = leaveServices.getAllEmployeeLeavesService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetLeaveById = leaveServices.getEmployeeLeaveByIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdateLeave = leaveServices.updateEmployeeLeaveService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdateStatus = leaveServices.updateEmployeeLeaveStatusService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetLeavesByUserId = leaveServices.getEmployeeLeavesByUserIdService as unknown as jest.Mock<AsyncServiceFn>;


// --- 3. CONSTANTES Y DATOS DE PRUEBA ---
const LEAVE_ID = 'leave-id-12345';
const USER_ID = 'user-psych-id';
const BASE_URL = '/api/v1/employee-leaves'; 
const MOCK_TOKEN = 'mock.jwt.token';

const mockLeave = { 
    id: LEAVE_ID, 
    startDate: new Date('2026-01-01T00:00:00Z'),
    endDate: new Date('2026-01-05T23:59:59Z'),
    reason: 'Vacaciones de año nuevo',
    user: { id: USER_ID, firstName: 'Juan', lastName: 'Pérez' },
};


// =================================================================================
// EMPLOYEE LEAVE CONTROLLER TESTS
// =================================================================================
describe('EmployeeLeave Controller - Integration Tests', () => {
    
    beforeEach(() => {
        jest.clearAllMocks();
    });
    
    const setAuthHeader = (req: request.Test) => req.set("Authorization", `Bearer ${MOCK_TOKEN}`);

    // --- POST /employee-leaves (createEmployeeLeave) ---
    describe('POST /employee-leaves', () => {
        const createData = { userId: USER_ID, startDate: '2026-02-01', endDate: '2026-02-05', reason: 'Evento familiar' };

        it('Debería crear el permiso y responder con 201', async () => {
            mockCreateLeave.mockResolvedValue(mockLeave);

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(201);
            expect(response.body.id).toBe(LEAVE_ID);
            expect(mockCreateLeave).toHaveBeenCalledWith(createData);
        });

        it('Debería retornar 409 si el servicio detecta un conflicto de fechas', async () => {
            mockCreateLeave.mockRejectedValue(new AppError('User already has an active leave', 409));

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(409);
            expect(response.body.message).toBe('User already has an active leave');
        });
    });

    // --- GET /employee-leaves (getAllEmployeeLeaves) ---
    describe('GET /employee-leaves', () => {
        const paginatedResult = { 
            employeeLeaves: [mockLeave], 
            totalPages: 2, 
            currentPage: 2,
        };

        it('Debe devolver la lista paginada y delegar parámetros correctos (defaults)', async () => {
            mockGetAllLeaves.mockResolvedValue(paginatedResult);

            const response = await setAuthHeader(request(app).get(BASE_URL).query({ page: 2, take: 5 }));

            expect(response.statusCode).toBe(200);
            expect(response.body.employeeLeaves).toHaveLength(1);
            expect(response.body.currentPage).toBe(2);
            
            expect(mockGetAllLeaves).toHaveBeenCalledWith({
                page: 2,
                take: 5,
            });
        });
    });

    // --- GET /employee-leaves/:id (getEmployeeLeaveById) ---
    describe('GET /employee-leaves/:id', () => {
        it('Debe devolver el permiso por ID y responder con 200', async () => {
            mockGetLeaveById.mockResolvedValue(mockLeave);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${LEAVE_ID}`));

            expect(response.statusCode).toBe(200);
            expect(response.body.id).toBe(LEAVE_ID);
            expect(mockGetLeaveById).toHaveBeenCalledWith({ id: LEAVE_ID });
        });

        it('Debería retornar 404 si el permiso no existe', async () => {
            mockGetLeaveById.mockRejectedValue(new AppError('Employee Leave not found', 404));

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${LEAVE_ID}`));

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Employee Leave not found');
        });
    });

    // --- GET /employee-leaves/user/:id (getEmployeeLeavesByUserId) ---
    describe('GET /employee-leaves/user/:id', () => {
        const paginatedResult = { employeeLeaves: [mockLeave], totalPages: 1, currentPage: 1 };
        
        it('Debe devolver permisos paginados de un usuario y delegar los parámetros', async () => {
            mockGetLeavesByUserId.mockResolvedValue(paginatedResult);
            
            const response = await setAuthHeader(request(app).get(`${BASE_URL}/user/${USER_ID}`).query({ page: 3, take: 15 }));

            expect(response.statusCode).toBe(200);
            expect(mockGetLeavesByUserId).toHaveBeenCalledWith({
                params: { id: USER_ID },
                query: { page: 3, take: 15 },
            });
        });

        it('Debería retornar 404 si el servicio no encuentra el usuario', async () => {
            mockGetLeavesByUserId.mockRejectedValue(new AppError('User not found', 404));

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/user/${USER_ID}`));

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('User not found');
        });
    });
    
    // --- PUT /employee-leaves/:id (updateEmployeeLeave) ---
    describe('PUT /employee-leaves/:id', () => {
        const updateData = { reason: 'Motivo actualizado', endDate: '2026-01-10' };
        const mockUpdatedLeave = { ...mockLeave, ...updateData };

        it('Debería actualizar el permiso y responder con 200', async () => {
            mockUpdateLeave.mockResolvedValue(mockUpdatedLeave);

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${LEAVE_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(200);
            expect(response.body.reason).toBe('Motivo actualizado');
            
            expect(mockUpdateLeave).toHaveBeenCalledWith({
                params: { id: LEAVE_ID },
                body: updateData,
            });
        });
        
        it('Debería retornar 400 si se intenta actualizar un permiso inactivo', async () => {
            mockUpdateLeave.mockRejectedValue(new AppError('Cannot update a canceled employee leave', 400));

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${LEAVE_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(400);
            expect(response.body.message).toBe('Cannot update a canceled employee leave');
        });
    });
    
    // --- PATCH/PUT /employee-leaves/status/:id (updateEmployeeLeaveStatus) ---
    describe('PUT /employee-leaves/status/:id', () => {
        const updateStatusData = { isActive: false };
        const mockCanceledLeave = { ...mockLeave, isActive: false };
        const STATUS_URL = `${BASE_URL}/status/${LEAVE_ID}`;

        it('Debería actualizar el estado del permiso y responder con 200', async () => {
            mockUpdateStatus.mockResolvedValue(mockCanceledLeave);

            // Usamos .patch() que es común para actualizar estados/sub-recursos
            const response = await setAuthHeader(request(app).put(STATUS_URL))
                .send(updateStatusData);

            expect(response.statusCode).toBe(200);
            expect(response.body.isActive).toBe(false);
            
            expect(mockUpdateStatus).toHaveBeenCalledWith({
                params: { id: LEAVE_ID },
                body: updateStatusData,
            });
        });

        it('Debería retornar 404 si el permiso no existe', async () => {
            mockUpdateStatus.mockRejectedValue(new AppError('Employee Leave not found', 404));

            const response = await setAuthHeader(request(app).put(STATUS_URL))
                .send(updateStatusData);

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Employee Leave not found');
        });
    });
});