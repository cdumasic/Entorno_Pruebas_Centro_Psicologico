// tests/offices/office.controller.test.ts

import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
import app from '../../app'; 

// --- 1. MOCKING DE DEPENDENCIAS ---

// A. Mocking del Módulo de Servicios
jest.mock('../../src/features/offices/service', () => ({
    getAllOfficesPaginatedService: jest.fn(),
    getOfficeByIdService: jest.fn(),
    updateOfficeService: jest.fn(),
    createOfficeService: jest.fn(),
    getAvailableOfficesByDateAndNameService: jest.fn(),
}));
import * as officeServices from '../../src/features/offices/service';

// B. Mocking del Middleware de Autenticación (Reutilizamos la solución probada)
// NOTA: Tu ruta de auth.middleware es "src/auth/middlewares/auth.middleware"
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: any, res: any, next: any) => {
        // Ignoramos la validación del token, forzamos el paso e inyectamos el usuario mock
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));

// C. Mocking del Middleware de Validación de Schema (Opcional, pero previene errores)
// Asumimos que la ruta es "../../common/middlewares/validateSchema"
jest.mock('../../src/common/middlewares/validateSchema', () => ({
    // Retornamos una función que simplemente retorna la llamada a next()
    validateSchema: jest.fn(() => (req: any, res: any, next: any) => next()),
}));


// --- 2. CONFIGURACIÓN DE MOCKS TIPADOS ---

// Definimos un tipo para una función asíncrona genérica para simplificar el casteo
type AsyncServiceFn = (...args: any[]) => Promise<any>;

// Casteamos los mocks del servicio con la doble conversión
const mockGetAllOffices = officeServices.getAllOfficesPaginatedService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetAvailableOffices = officeServices.getAvailableOfficesByDateAndNameService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetOfficeById = officeServices.getOfficeByIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdateOffice = officeServices.updateOfficeService as unknown as jest.Mock<AsyncServiceFn>;
const mockCreateOffice = officeServices.createOfficeService as unknown as jest.Mock<AsyncServiceFn>;

// --- 3. CONSTANTES Y DATOS DE PRUEBA ---
const OFFICE_ID = 'office-b7d03a5e-1a42-4f3b-8c67-9d2c6f1a8e0f';
const LOCATION_ID = 'location-a1c2d3e4-f5g6-h7i8-j9k0-l1m2n3o4p5q6';
const BASE_URL = '/api/v1/offices'; 
const MOCK_TOKEN = 'mock.jwt.token';

const mockOffice = { 
    id: OFFICE_ID, 
    name: 'Consultorio Alpha', 
    type: 'Consultorio', 
    capacity: 2,
    isActive: true,
    locationId: LOCATION_ID,
    location: { id: LOCATION_ID, name: 'Main HQ' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
};


// =================================================================================
// OFFICE CONTROLLER TESTS
// =================================================================================
describe('Office Controller - Integration Tests', () => {
    
    beforeEach(() => {
        jest.clearAllMocks();
    });
    
    const setAuthHeader = (req: request.Test) => req.set("Authorization", `Bearer ${MOCK_TOKEN}`);

    // --- POST /offices (createOffice) ---
    describe('POST /offices', () => {
        const createData = { name: 'New Office', type: 'Sala', capacity: 5, locationId: LOCATION_ID };

        it('Debería crear un consultorio y responder con 201', async () => {
            mockCreateOffice.mockResolvedValue(mockOffice);

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(201);
            expect(response.body.id).toBe(OFFICE_ID);
            expect(mockCreateOffice).toHaveBeenCalledWith(createData);
        });

        it('Debería retornar 400 si el servicio falla (ej. Location ID no existe)', async () => {
            mockCreateOffice.mockRejectedValue(new AppError('Location not found', 400));

            const response = await setAuthHeader(request(app).post(BASE_URL))
                .send(createData);

            expect(response.statusCode).toBe(400);
            expect(response.body.message).toBe('Location not found');
        });
    });

    // --- GET /offices/:id (getOfficeById) ---
    describe('GET /offices/:id', () => {
        it('Debe devolver el consultorio por ID y responder con 200', async () => {
            mockGetOfficeById.mockResolvedValue(mockOffice);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${OFFICE_ID}`));

            expect(response.statusCode).toBe(200);
            expect(response.body.id).toBe(OFFICE_ID);
            expect(mockGetOfficeById).toHaveBeenCalledWith({ id: OFFICE_ID });
        });

        it('Debería retornar 404 si el consultorio no existe', async () => {
            mockGetOfficeById.mockRejectedValue(new AppError('Office not found', 404));

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/${OFFICE_ID}`));

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Office not found');
        });
    });

    // --- GET /offices (getAllOfficesPaginated) ---
    describe('GET /offices', () => {
        const paginatedResult = { 
            offices: [mockOffice], 
            totalRecords: 1, 
            totalPages: 1, 
            currentPage: 1,
        };

        it('Debe devolver la lista paginada y delegar parámetros correctos', async () => {
            mockGetAllOffices.mockResolvedValue(paginatedResult);

            const response = await setAuthHeader(request(app).get(BASE_URL).query({
                page: 2, 
                take: 5, 
                search: 'alpha', 
                locationId: LOCATION_ID 
            }));

            expect(response.statusCode).toBe(200);
            expect(response.body.offices).toHaveLength(1);
            
            // Verifica que el controller pasa los query params correctamente
            expect(mockGetAllOffices).toHaveBeenCalledWith({
                page: 2,
                take: 5,
                search: 'alpha',
                locationId: LOCATION_ID,
            });
        });
    });
    
    // --- GET /offices/search (getAvailableOfficesByDateAndName) ---
    describe('GET /offices/search', () => {
        const mockAvailableList = [{ id: OFFICE_ID, name: 'Alpha', location: { id: LOCATION_ID, name: 'HQ' } }];
        
        // Usamos strings para simular los query params de la URL
        const queryParams = {
            startDate: '2025-10-20T10:00:00Z',
            endDate: '2025-10-20T11:00:00Z',
            searchQuery: 'Alpha',
            currentAppointmentId: 'app-id-123',
        };

        it('Debe delegar fechas y query params correctamente al servicio', async () => {
            mockGetAvailableOffices.mockResolvedValue(mockAvailableList);

            const response = await setAuthHeader(request(app).get(`${BASE_URL}/search`).query(queryParams));

            expect(response.statusCode).toBe(200);
            expect(response.body).toHaveLength(1);
            
            // Verificamos que el controller convierte las fechas a objetos Date() antes de llamar al servicio
            expect(mockGetAvailableOffices).toHaveBeenCalledWith({
                startDate: expect.any(Date),
                endDate: expect.any(Date),
                searchQuery: 'Alpha',
                currentAppointmentId: 'app-id-123',
            });
        });
    });

    // --- PUT /offices/:id (updateOffice) ---
    describe('PUT /offices/:id', () => {
        const updateData = { name: 'Office Z', capacity: 10 };
        const mockUpdatedOffice = { ...mockOffice, ...updateData };

        it('Debería actualizar el consultorio y responder con 200', async () => {
            mockUpdateOffice.mockResolvedValue(mockUpdatedOffice);

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${OFFICE_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(200);
            expect(response.body.name).toBe('Office Z');
            
            // Verifica que el controller pasa los parámetros y el body correctamente
            expect(mockUpdateOffice).toHaveBeenCalledWith({
                params: { id: OFFICE_ID },
                body: updateData,
            });
        });

        it('Debería retornar 404 si el servicio lanza un AppError durante la actualización', async () => {
            mockUpdateOffice.mockRejectedValue(new AppError('Office not found', 404));

            const response = await setAuthHeader(request(app).put(`${BASE_URL}/${OFFICE_ID}`))
                .send(updateData);

            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Office not found');
        });
    });
});