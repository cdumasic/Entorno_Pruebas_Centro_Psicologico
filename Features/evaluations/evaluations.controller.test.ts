import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
// Asume que la instancia de tu aplicación Express se exporta desde este archivo
import app from '../../app'; 

// --- 1. MOCKING DE DEPENDENCIAS ---

// A. Mocking del Módulo de Servicios
jest.mock('../../src/features/evaluations/service', () => ({
    getAllEvaluationsPaginatedService: jest.fn(),
    getAllEvaluationsListPaginatedService: jest.fn(),
    getEvaluationByIdService: jest.fn(),
    createEvaluationService: jest.fn(),
    updateEvaluationService: jest.fn(),
}));
import * as evaluationServices from '../../src/features/evaluations/service';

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

// Casteamos los mocks del servicio con la doble conversión
const mockGetAllPaginated = evaluationServices.getAllEvaluationsPaginatedService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetAllList = evaluationServices.getAllEvaluationsListPaginatedService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetById = evaluationServices.getEvaluationByIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockCreate = evaluationServices.createEvaluationService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdate = evaluationServices.updateEvaluationService as unknown as jest.Mock<AsyncServiceFn>;

// --- 3. CONSTANTES Y DATOS DE PRUEBA ---
const EVAL_ID = 'eval-test-b7d03a5e';
const BASE_URL = '/api/v1/evaluations'; 
const MOCK_TOKEN = 'mock.jwt.token';

const MOCK_USER = { 
    id: 'user-creator-id', 
    firstName: 'Admin', 
    lastName: 'Creator' 
};
const MOCK_TESTS = [{ id: 't1' }, { id: 't2' }];

const mockFullEvaluation = {
    id: EVAL_ID, 
    name: 'Test Evaluation', 
    description: 'Detailed description.',
    isActive: true,
    createdBy: MOCK_USER,
    tests: MOCK_TESTS,
};

const mockPaginationResult = { 
    currentPage: 1,
    totalPages: 3,
    evaluations: [{ id: EVAL_ID, name: 'Eval Paginada', createdBy: MOCK_USER }], 
};

const mockListResult = { 
    currentPage: 1,
    totalPages: 1,
    evaluations: [{ id: EVAL_ID, name: 'Eval Lista', isActive: true, testCount: 5 }], 
};

// =================================================================================
// EVALUATION CONTROLLER TESTS (SUPERTEST)
// =================================================================================
describe('Evaluation Controller - Integration Tests (Supertest)', () => {
    
    beforeEach(() => {
        jest.clearAllMocks();
    });
    
    // Helper para establecer el header de Auth en la petición
    const setAuthHeader = (req: request.Test) => req.set("Authorization", `Bearer ${MOCK_TOKEN}`);

    // --- POST /evaluations (createEvaluation) ---
    describe('POST /evaluations', () => {
        const createData = { name: 'Nueva Evaluación', description: 'Para tests', createdById: MOCK_USER.id };

        it('Debe crear una evaluación y responder con 201', async () => {
            // Mockeamos el resultado devuelto por el servicio
            mockCreate.mockResolvedValue(mockFullEvaluation);

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(201);
            expect(response.body.id).toBe(EVAL_ID);
            expect(response.body.name).toBe(mockFullEvaluation.name);
            
            // Verifica que el controller llama al servicio con el body correcto
            expect(mockCreate).toHaveBeenCalledWith(createData);
        });

        it('Debe retornar el error y estatus si el servicio falla (e.g., 404)', async () => {
            mockCreate.mockRejectedValue(new AppError('Creator not found', 404));

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Creator not found');
        });
    });

    // --- GET /evaluations (getAllEvaluationsPaginated) ---
    describe('GET /evaluations', () => {
        it('Debe devolver la lista paginada y delegar parámetros de query correctos', async () => {
            mockGetAllPaginated.mockResolvedValue(mockPaginationResult);

            const response = await setAuthHeader(request(app).get(BASE_URL).query({
                page: 2, 
                take: 5, 
                search: 'test', 
            }));

            expect(response.statusCode).toBe(200);
            expect(response.body.evaluations).toHaveLength(1);
            expect(response.body.totalPages).toBe(3);
            
            // Verifica que el controller pasa los query params convertidos
            expect(mockGetAllPaginated).toHaveBeenCalledWith({
                page: 2,
                take: 5,
                search: 'test',
            });
        });
        
        it('Debe usar los parámetros por defecto (page=1, take=10, search="")', async () => {
            mockGetAllPaginated.mockResolvedValue(mockPaginationResult);

            await setAuthHeader(request(app).get(BASE_URL));

            // Verifica que el controller pasa los query params por defecto
            expect(mockGetAllPaginated).toHaveBeenCalledWith({
                page: 1,
                take: 10,
                search: '',
            });
        });

        it('Debe retornar el error y estatus si el servicio falla', async () => {
            mockGetAllPaginated.mockRejectedValue(new AppError('DB error', 500));

            const response = await setAuthHeader(request(app).get(BASE_URL));

            expect(response.statusCode).toBe(500);
            expect(response.body.message).toBe('DB error');
        });
    });

    // --- GET /evaluations/list (getAllEvaluationsListPaginated) ---
    describe('GET /evaluations/list', () => {
        it('Debe devolver la lista listada paginada (solo ID, Name, IsActive, Count) y devolver 200', async () => {
            mockGetAllList.mockResolvedValue(mockListResult);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/list`).query({
                take: 5, 
            }));

            expect(response.statusCode).toBe(200);
            expect(response.body.evaluations).toHaveLength(1);
            expect(response.body.evaluations[0].testCount).toBe(5);
            
            // Verifica que el controller pasa los query params convertidos
            expect(mockGetAllList).toHaveBeenCalledWith({
                page: 1, // Default
                take: 5,
                search: '', // Default
            });
        });
    });

    // --- GET /evaluations/:id (getEvaluationById) ---
    describe('GET /evaluations/:id', () => {
        it('Debe devolver la evaluación por ID con todos los detalles y responder con 200', async () => {
            mockGetById.mockResolvedValue(mockFullEvaluation);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${EVAL_ID}`));

            expect(response.statusCode).toBe(200);
            expect(response.body.id).toBe(EVAL_ID);
            expect(response.body.tests).toHaveLength(MOCK_TESTS.length);
            
            // Verifica que el controller pasa el parámetro ID
            expect(mockGetById).toHaveBeenCalledWith({ id: EVAL_ID });
        });

        it('Debería retornar 404 si la evaluación no existe', async () => {
            mockGetById.mockRejectedValue(new AppError('Evaluation not found', 404));

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${EVAL_ID}`));

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Evaluation not found');
        });
    });

    // --- PUT /evaluations/:id (updateEvaluation) ---
    describe('PUT /evaluations/:id', () => {
        const updateData = { name: 'Eval Actualizada', isActive: false };
        const mockUpdated = { ...mockFullEvaluation, ...updateData };

        it('Debe actualizar la evaluación y responder con 200', async () => {
            mockUpdate.mockResolvedValue(mockUpdated);

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${EVAL_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(200);
            expect(response.body.name).toBe('Eval Actualizada');
            expect(response.body.isActive).toBe(false);
            
            // Verifica que el controller mapea params y body correctamente
            expect(mockUpdate).toHaveBeenCalledWith({
                params: { id: EVAL_ID },
                body: updateData,
            });
        });

        it('Debería retornar 404 si el servicio lanza un AppError durante la actualización', async () => {
            mockUpdate.mockRejectedValue(new AppError('Evaluation not found', 404));

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${EVAL_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Evaluation not found');
        });
    });
});
