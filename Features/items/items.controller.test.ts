// tests/items/item.controller.test.ts

import request from 'supertest';
import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
import app from '../../app'; 
import * as itemServices from '../../src/features/items/service';

// --- 1. MOCKING DEL SERVICIO (Aislando el Controller) ---
// Sustituimos las funciones reales del servicio
jest.mock('../../src/features/items/service', () => ({
    getAllItemsPaginatedService: jest.fn(),
    getItemByIdService: jest.fn(),
    createItemService: jest.fn(),
    updateItemService: jest.fn(),
}));

// --- 2. MOCKING DEL MIDDLEWARE DE AUTENTICACIÓN ---
// Sustituimos la función authenticateJWT por un mock que llama a next() e inyecta authUser
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    // El nombre de la función exportada DEBE coincidir: authenticateJWT
    authenticateJWT: (req: any, res: any, next: any) => {
        // Inyectamos un usuario de prueba en req.authUser, tal como lo hace el middleware real
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));

type AsyncServiceFn = (...args: any[]) => Promise<any>;

// Acceso a los mocks tipados del servicio
const mockGetAllItems = itemServices.getAllItemsPaginatedService as unknown as jest.Mock<AsyncServiceFn>;
const mockGetItemById = itemServices.getItemByIdService as unknown as jest.Mock<AsyncServiceFn>;
const mockCreateItem = itemServices.createItemService as unknown as jest.Mock<AsyncServiceFn>;
const mockUpdateItem = itemServices.updateItemService as unknown as jest.Mock<AsyncServiceFn>;


// --- CONSTANTES DE PRUEBA ---
const ITEM_ID = 'b7d03a5e-1a42-4f3b-8c67-9d2c6f1a8e0f';
const BASE_URL = '/api/v1/items'; 

interface ItemResponse {
    id: string;
    name: string;
    quantity: number;
    description: string | null; // Debe coincidir con la serialización de tu Item
    isActive: boolean;
    createdAt: string; 
    updatedAt: string;
}

const mockItem: ItemResponse = { 
    id: ITEM_ID, 
    name: 'Test Item', 
    quantity: 10,
    description: 'Mocked',
    isActive: true,
    // Aseguramos que las fechas sean strings (ISO 8601)
    createdAt: new Date().toISOString(), 
    updatedAt: new Date().toISOString()
};


describe('Item Controller - Integration Tests', () => {
    
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // =================================================================================
    // POST /api/v1/items (createItem) - Protegido por Auth Mockeado
    // =================================================================================
    describe('POST /items', () => {
        const createData = { name: 'New Item', quantity: 5 };

        it('Debería crear un nuevo ítem y responder con 201 (ignorando Auth real)', async () => {
            mockCreateItem.mockResolvedValue(mockItem);

            const response = await request(app)
                .post(BASE_URL)
                .send(createData)
                // Aunque el mock ignora el token, simular la cabecera es buena práctica
                .set("Authorization", "Bearer MOCK_TOKEN"); 

            // Verificaciones
            expect(response.statusCode).toBe(201);
            expect(mockCreateItem).toHaveBeenCalledWith(createData);
        });

        it('Debería retornar 400 si el servicio lanza un AppError (ej. ítem existente)', async () => {
            mockCreateItem.mockRejectedValue(new AppError('Ya existe un ítem con ese nombre', 400));

            const response = await request(app)
                .post(BASE_URL)
                .send(createData);

            // Verificaciones: El errorHandler lo maneja y devuelve 400
            expect(response.statusCode).toBe(400);
            expect(response.body.message).toBe('Ya existe un ítem con ese nombre');
        });
    });

    // ... (El resto de los tests de GET, PUT, etc. funcionan igual)
    // Se incluye el test de GET /:id como ejemplo final
    
    // =================================================================================
    // GET /api/v1/items/:id (getItemById)
    // =================================================================================
    describe('GET /items/:id', () => {
        it('Debería devolver un ítem por ID y responder con 200', async () => {
            mockGetItemById.mockResolvedValue(mockItem);

            const response = await request(app)
                .get(`${BASE_URL}/${ITEM_ID}`);

            // Verificaciones
            expect(response.statusCode).toBe(200);
            expect(response.body).toEqual(mockItem);
            expect(mockGetItemById).toHaveBeenCalledWith({ id: ITEM_ID });
        });

        it('Debería retornar 404 si el servicio lanza un AppError', async () => {
            mockGetItemById.mockRejectedValue(new AppError('Item not found', 404));

            const response = await request(app)
                .get(`${BASE_URL}/${ITEM_ID}`);

            // Verificaciones
            expect(response.statusCode).toBe(404);
            expect(response.body.message).toBe('Item not found');
        });
    });
});