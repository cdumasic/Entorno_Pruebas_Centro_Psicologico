import request from 'supertest';
import express from 'express';
import { jest } from '@jest/globals';

// ASUNCIONES DE RUTA: Modifica si tu ruta al router es diferente
import UserRouter from '../../src/features/users/routes'; 

// 1. Mockear todos los servicios
jest.mock('../../src/features/users/service', () => ({
    createUserService: jest.fn(),
    getAllUsersService: jest.fn(),
    getAvailablePsychologistsByDateAndNameService: jest.fn(),
    getUserByIdService: jest.fn(),
    updateUserService: jest.fn(),
    getAllPsychologistSmallService: jest.fn(),
    getUsersByNameService: jest.fn(),
}));

// Importar los mocks para usarlos
import * as userServices from '../../src/features/users/service';

// Mockear middlewares CRUCIALES (Autenticación y Validación de Esquema)
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: any, res: any, next: any) => { 
        // Simula un usuario autenticado para que la prueba pueda continuar
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));

jest.mock('../../src/common/middlewares/validateSchema', () => ({
    // Simula que la validación del esquema siempre pasa
    validateSchema: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

// ----------------------------------------------------
// CONFIGURACIÓN DE LA APLICACIÓN DE PRUEBA
// ----------------------------------------------------

const createTestApp = () => {
    const app = express();
    app.use(express.json());
    
    // Montar el router real para testear los controllers
    app.use('/', UserRouter); 

    // Manejador de errores para atrapar errores y devolver respuestas JSON
    app.use((err: any, req: any, res: any, next: any) => {
        // Simula el manejo de AppError o errores con status (aunque validateSchema está mockeado)
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        res.status(500).json({ message: 'Internal Server Error', error: err.message });
    });
    return app;
};

const app = createTestApp(); 
const USER_ROUTES = {
    CREATE_USER: "/users",
    GET_USERS: "/users",
    GET_PSYCHOLOGYST_SMALL: "/users/all-psychologist",
    GET_USER_BY_ID: "/users/:id",
    UPDATE_USER: "/users/:id",
    GET_AVAILABLE_PSYCHOLOGISTS: "/users/psychologist/search",
    GET_USERS_BY_SEARCH_QUERY: "/users/search",
};

// ----------------------------------------------------
// MOCKS DATA Y SERVICIOS TIPADOS
// ----------------------------------------------------

const mockedServices: jest.Mocked<typeof userServices> = userServices as any;

const MOCK_USER_ID = 'user-123';
const MOCK_USER = { 
    id: MOCK_USER_ID, 
    firstName: 'Test', 
    lastName: 'User', 
    email: 'test@example.com' 
};
const MOCK_PAGINATED_RESULT = {
    data: [MOCK_USER],
    meta: { total: 1, page: 1, take: 10 }
};
const MOCK_PSYCHOLOGIST_SMALL = { id: 'p1', firstName: 'Ana', lastName: 'L.' };


// ----------------------------------------------------
// SUITE DE PRUEBAS DE INTEGRACIÓN (SUPERTEST)
// ----------------------------------------------------
describe('User Router Integration Tests', () => {

    beforeEach(() => {
        jest.clearAllMocks(); // Limpiamos el historial de llamadas en cada prueba
    });

    // ---------------------------------------------------------------------
    // 1. POST /users (createUser)
    // ---------------------------------------------------------------------
    describe(`POST ${USER_ROUTES.CREATE_USER}`, () => {
        const CREATE_BODY = { 
            email: 'new@example.com', 
            password: 'password123', 
            firstName: 'New' 
        };

        it('Debe devolver 201 y el usuario creado', async () => {
            mockedServices.createUserService.mockResolvedValue(MOCK_USER as any);

            const response = await request(app)
                .post(USER_ROUTES.CREATE_USER)
                .send(CREATE_BODY)
                .expect(201);

            expect(mockedServices.createUserService).toHaveBeenCalledWith(CREATE_BODY);
            expect(response.body).toEqual(MOCK_USER);
        });

        it('Debe devolver 500 si el servicio falla', async () => {
            mockedServices.createUserService.mockRejectedValue(new Error('Email already exists'));

            await request(app)
                .post(USER_ROUTES.CREATE_USER)
                .send(CREATE_BODY)
                .expect(500); // 500 por el manejador de errores genérico
        });
    });

    // ---------------------------------------------------------------------
    // 2. GET /users/:id (getUserById)
    // ---------------------------------------------------------------------
    describe(`GET ${USER_ROUTES.GET_USER_BY_ID}`, () => {
        it('Debe devolver 200 y el usuario solicitado', async () => {
            mockedServices.getUserByIdService.mockResolvedValue(MOCK_USER as any);

            const response = await request(app)
                .get(USER_ROUTES.GET_USER_BY_ID.replace(':id', MOCK_USER_ID))
                .expect(200);

            expect(mockedServices.getUserByIdService).toHaveBeenCalledWith(MOCK_USER_ID);
            expect(response.body).toEqual(MOCK_USER);
        });

        it('Debe devolver 404 si el servicio lanza AppError (Usuario no encontrado)', async () => {
            const mockAppError = { status: 404, message: "User not found" };
            mockedServices.getUserByIdService.mockRejectedValue(mockAppError);

            const response = await request(app)
                .get(USER_ROUTES.GET_USER_BY_ID.replace(':id', 'non-existent'))
                .expect(404);

            expect(response.body.message).toBe(mockAppError.message);
        });
    });

    // ---------------------------------------------------------------------
    // 3. GET /users (getAllUsers)
    // ---------------------------------------------------------------------
    describe(`GET ${USER_ROUTES.GET_USERS}`, () => {
        it('Debe devolver 200 y datos paginados, usando query params', async () => {
            mockedServices.getAllUsersService.mockResolvedValue(MOCK_PAGINATED_RESULT as any);

            const response = await request(app)
                .get(USER_ROUTES.GET_USERS)
                .query({ page: 2, take: 5, search: 'admin' })
                .expect(200);

            // Verificar que los parámetros se parsean y se envían correctamente al servicio
            expect(mockedServices.getAllUsersService).toHaveBeenCalledWith({
                page: 2, // Número
                take: 5, // Número
                search: 'admin', // String
            });
            expect(response.body).toEqual(MOCK_PAGINATED_RESULT);
        });

        it('Debe usar valores por defecto si no se envían query params', async () => {
            mockedServices.getAllUsersService.mockResolvedValue(MOCK_PAGINATED_RESULT as any);

            await request(app)
                .get(USER_ROUTES.GET_USERS)
                .expect(200);

            // Valores por defecto: page=1, take=10, search=""
            expect(mockedServices.getAllUsersService).toHaveBeenCalledWith({
                page: 1,
                take: 10,
                search: '',
            });
        });
    });

    // ---------------------------------------------------------------------
    // 4. PUT /users/:id (updateUser)
    // ---------------------------------------------------------------------
    describe(`PUT ${USER_ROUTES.UPDATE_USER}`, () => {
        const UPDATE_BODY = { firstName: 'Updated' };
        const MOCK_UPDATED_RESPONSE = { ...MOCK_USER, firstName: 'Updated' };

        it('Debe devolver 200 y el usuario actualizado', async () => {
            mockedServices.updateUserService.mockResolvedValue(MOCK_UPDATED_RESPONSE as any);

            const response = await request(app)
                .put(USER_ROUTES.UPDATE_USER.replace(':id', MOCK_USER_ID))
                .send(UPDATE_BODY)
                .expect(200);

            expect(mockedServices.updateUserService).toHaveBeenCalledWith({
                params: { id: MOCK_USER_ID },
                body: UPDATE_BODY,
            });
            expect(response.body).toEqual(MOCK_UPDATED_RESPONSE);
        });
    });

    // ---------------------------------------------------------------------
    // 5. GET /users/psychologist/search (getAvailablePsychologistsByDateAndName)
    // ---------------------------------------------------------------------
    describe(`GET ${USER_ROUTES.GET_AVAILABLE_PSYCHOLOGISTS}`, () => {
        const dateStr = '2025-10-22T10:00:00.000Z';
        const MOCK_AVAILABLE = [MOCK_PSYCHOLOGIST_SMALL];

        it('Debe llamar al servicio con fechas parseadas a Date y devolver 200', async () => {
            mockedServices.getAvailablePsychologistsByDateAndNameService.mockResolvedValue(MOCK_AVAILABLE as any);

            await request(app)
                .get(USER_ROUTES.GET_AVAILABLE_PSYCHOLOGISTS)
                .query({ 
                    startDate: dateStr, 
                    endDate: dateStr, 
                    searchQuery: 'Ana',
                    currentAppointmentId: 'a1'
                })
                .expect(200);

            // Verificamos que el servicio fue llamado con los tipos correctos (Date, String)
            const expectedArgs = {
                startDate: new Date(dateStr), 
                endDate: new Date(dateStr),   
                searchQuery: 'Ana',           
                currentAppointmentId: 'a1'    
            };
            
            expect(mockedServices.getAvailablePsychologistsByDateAndNameService).toHaveBeenCalledWith(expectedArgs);
        });

        it('Debe usar new Date() para endDate si está ausente', async () => {
            mockedServices.getAvailablePsychologistsByDateAndNameService.mockResolvedValue(MOCK_AVAILABLE as any);

            await request(app)
                .get(USER_ROUTES.GET_AVAILABLE_PSYCHOLOGISTS)
                .query({ startDate: dateStr, searchQuery: 'Ana' })
                .expect(200);
            
            // Verificamos que endDate sea un objeto Date creado en el momento
            const serviceCallArgs = mockedServices.getAvailablePsychologistsByDateAndNameService.mock.calls[0][0];

            expect(serviceCallArgs.startDate).toEqual(new Date(dateStr));
            expect(serviceCallArgs.endDate).toBeInstanceOf(Date);
        });
    });

    // ---------------------------------------------------------------------
    // 6. GET /users/all-psychologist (getAllPsychologistSmall)
    // ---------------------------------------------------------------------
    describe(`GET ${USER_ROUTES.GET_PSYCHOLOGYST_SMALL}`, () => {
        const MOCK_PSYCH_PAGINATED = {
            data: [MOCK_PSYCHOLOGIST_SMALL],
            meta: { total: 1, page: 1, take: 10 }
        };

        it('Debe devolver 200 y datos paginados de psicólogos (small)', async () => {
            mockedServices.getAllPsychologistSmallService.mockResolvedValue(MOCK_PSYCH_PAGINATED as any);

            await request(app)
                .get(USER_ROUTES.GET_PSYCHOLOGYST_SMALL)
                .query({ page: 1, take: 5, search: 'dr' })
                .expect(200);

            expect(mockedServices.getAllPsychologistSmallService).toHaveBeenCalledWith({
                page: 1,
                take: 5,
                search: 'dr',
            });
        });
    });

    // ---------------------------------------------------------------------
    // 7. GET /users/search (getUsersByName)
    // ---------------------------------------------------------------------
    describe(`GET ${USER_ROUTES.GET_USERS_BY_SEARCH_QUERY}`, () => {
        const MOCK_USERS_SEARCHED = [{ id: 'u1', name: 'John Doe' }];

        it('Debe llamar al servicio con searchQuery y devolver 200', async () => {
            mockedServices.getUsersByNameService.mockResolvedValue(MOCK_USERS_SEARCHED as any);

            const response = await request(app)
                .get(USER_ROUTES.GET_USERS_BY_SEARCH_QUERY)
                .query({ searchQuery: 'john' })
                .expect(200);

            expect(mockedServices.getUsersByNameService).toHaveBeenCalledWith({
                searchQuery: 'john',
            });
            expect(response.body).toEqual(MOCK_USERS_SEARCHED);
        });

        it('Debe manejar searchQuery vacío', async () => {
            mockedServices.getUsersByNameService.mockResolvedValue([] as any);

            await request(app)
                .get(USER_ROUTES.GET_USERS_BY_SEARCH_QUERY)
                .query({ searchQuery: '' })
                .expect(200);

            expect(mockedServices.getUsersByNameService).toHaveBeenCalledWith({
                searchQuery: '',
            });
        });
    });
});
