import request from 'supertest';
import express, { Express, Router, Request, Response, NextFunction } from 'express';
import { jest } from '@jest/globals';

// 1. IMPORTACIONES REALES DE LOS ARCHIVOS DEL PROYECTO
// Necesitamos importar el router real para que se ejecuten las rutas
import clinicalHistoryRouter from '../../src/features/clinicalHistories/routes'; // <--- Usamos tu 'routes.ts'

// 2. MOCKEAR SOLO LAS DEPENDENCIAS EXTERNAS DEL ROUTER (Servicios y Auth)

// 2.1. Mockear todos los servicios para aislar el controller
jest.mock('../../src/features/clinicalHistories/service', () => ({
    getClinicalHistoryByPatientIdService: jest.fn(),
    getAllClinicalHistoriesService: jest.fn(),
    getClinicalHistoryByIdService: jest.fn(),
}));
import * as clinicalHistoryServices from '../../src/features/clinicalHistories/service';

// 2.2. Mockear el Middleware de Autenticación: Siempre pasa y añade un usuario mock
jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: Request, res: Response, next: NextFunction) => { 
        // @ts-ignore: Simula la adición de authUser
        req.authUser = { id: 'mock-user-id', roleId: 'PSYCHOLOGIST' }; 
        next();
    },
}));

// ----------------------------------------------------
// CONFIGURACIÓN DE LA APLICACIÓN DE PRUEBA
// ----------------------------------------------------

const mockedServices: jest.Mocked<typeof clinicalHistoryServices> = clinicalHistoryServices as any;
const errorHandler = (err: any, req: Request, res: Response, next: NextFunction): Response | void => {
    // Simula el manejo de errores: AppError (status) o ZodError (400)
    const status = err.status || (err.name === 'ZodError' ? 400 : 500);
    const message = err.name === 'ZodError' ? 'Validation Failed' : err.message;
    
    // Para Zod, a menudo devolvemos los errores detallados.
    if (err.issues) {
        return res.status(400).json({ 
            message: 'Validation Failed', 
            errors: err.issues.map((issue: any) => ({
                path: issue.path.join('.'),
                message: issue.message
            }))
        });
    }

    return res.status(status).json({ message, status });
};

const createTestApp = (): Express => {
    const app = express();
    app.use(express.json());
    
    // Montamos el router real que usa los schemas y el validateSchema
    app.use('/', clinicalHistoryRouter); 

    // Aquí se corrige el error de TypeScript al usar el error handler separado
    app.use(errorHandler as express.ErrorRequestHandler);
    
    return app;
};

const app = createTestApp(); 
const CLINICAL_HISTORY_ROUTES = {
  GET_BY_PATIENT_ID: "/clinical-histories/patient/:patientId",
  GET_ALL: "/clinical-histories",
  GET_BY_ID: "/clinical-histories/:id",
};

// ----------------------------------------------------
// MOCKS DE DATOS
// ----------------------------------------------------
const MOCK_HISTORY_ID = '0b1b369c-0c1a-4b92-8051-789012345678'; // UUID V4 VÁLIDO
const MOCK_PATIENT_ID = 'a1b2c3d4-0c1a-4b92-8051-111111111111'; // UUID V4 VÁLIDO

const MOCK_CLINICAL_HISTORY_RESPONSE = {
    id: MOCK_HISTORY_ID,
    patientId: MOCK_PATIENT_ID,
    data: true
};

const MOCK_PAGINATED_RESPONSE = {
    currentPage: 1,
    totalPages: 3,
    clinicalHistories: [MOCK_CLINICAL_HISTORY_RESPONSE],
};


// ----------------------------------------------------
// SUITE DE PRUEBAS
// ----------------------------------------------------
describe('ClinicalHistory Router and Controller Integration', () => {

    beforeEach(() => {
        jest.clearAllMocks(); 
        // Reseteamos el mock del servicio a una respuesta exitosa por defecto
        mockedServices.getClinicalHistoryByPatientIdService.mockResolvedValue(MOCK_CLINICAL_HISTORY_RESPONSE as any);
        mockedServices.getAllClinicalHistoriesService.mockResolvedValue(MOCK_PAGINATED_RESPONSE as any);
        mockedServices.getClinicalHistoryByIdService.mockResolvedValue(MOCK_CLINICAL_HISTORY_RESPONSE as any);
    });

    // =====================================================================
    // 1. GET /clinical-histories/patient/:patientId
    // =====================================================================
    describe(`GET ${CLINICAL_HISTORY_ROUTES.GET_BY_PATIENT_ID}`, () => {
        
        it('Debe devolver 200 y la historia clínica para un ID de paciente VÁLIDO', async () => {
            const URL = CLINICAL_HISTORY_ROUTES.GET_BY_PATIENT_ID.replace(':patientId', MOCK_PATIENT_ID);

            await request(app)
                .get(URL)
                .expect(200);

            // Verificamos que el controller haya sido llamado con el ID correcto
            expect(mockedServices.getClinicalHistoryByPatientIdService).toHaveBeenCalledWith({
                patientId: MOCK_PATIENT_ID,
            });
        });

        it('Debe devolver 400 si el patientId no es un UUID VÁLIDO (prueba de Schema)', async () => {
            const INVALID_ID = 'not-a-uuid';
            const URL = CLINICAL_HISTORY_ROUTES.GET_BY_PATIENT_ID.replace(':patientId', INVALID_ID);

            const response = await request(app)
                .get(URL)
                .expect(400); // 400 por error de validación (Zod)

            // Verificamos que el servicio NO fue llamado
            expect(mockedServices.getClinicalHistoryByPatientIdService).not.toHaveBeenCalled();
            expect(response.body.message).toBe('Validation Failed');
        });

        it('Debe devolver un error 500 si el servicio falla internamente', async () => {
            // Un error sin 'status' simula un error 500
            mockedServices.getClinicalHistoryByPatientIdService.mockRejectedValue(new Error("Database connection failed"));

            const URL = CLINICAL_HISTORY_ROUTES.GET_BY_PATIENT_ID.replace(':patientId', MOCK_PATIENT_ID);

            const response = await request(app)
                .get(URL)
                .expect(500);

            expect(response.body.message).toBe("Database connection failed");
        });
    });

    // =====================================================================
    // 2. GET /clinical-histories (Paginación)
    // =====================================================================
    describe(`GET ${CLINICAL_HISTORY_ROUTES.GET_ALL}`, () => {
        
        it('Debe devolver 200 y usar los valores por defecto (1, 10)', async () => {
            await request(app)
                .get(CLINICAL_HISTORY_ROUTES.GET_ALL)
                .expect(200);

            // Verificamos que el controller usa los defaults
            expect(mockedServices.getAllClinicalHistoriesService).toHaveBeenCalledWith({
                page: 1,
                take: 10,
            });
        });

        it('Debe devolver 200 y usar query params VÁLIDOS (prueba de Schema: coercion)', async () => {
            await request(app)
                .get(CLINICAL_HISTORY_ROUTES.GET_ALL)
                .query({ page: '3', take: '25' }) // Zod debe convertir estos strings a numbers
                .expect(200);

            // Verificamos que el controller recibe los números
            expect(mockedServices.getAllClinicalHistoriesService).toHaveBeenCalledWith({
                page: 3, 
                take: 25, 
            });
        });

        it('Debe devolver 400 si el parámetro take es menor a 1 (prueba de Schema)', async () => {
            const response = await request(app)
                .get(CLINICAL_HISTORY_ROUTES.GET_ALL)
                .query({ take: '0' })
                .expect(400);

            expect(mockedServices.getAllClinicalHistoriesService).not.toHaveBeenCalled();
            expect(response.body.message).toBe('Validation Failed');
        });
    });

    // =====================================================================
    // 3. GET /clinical-histories/:id
    // =====================================================================
    describe(`GET ${CLINICAL_HISTORY_ROUTES.GET_BY_ID}`, () => {
        
        it('Debe devolver 200 y la historia clínica para un ID VÁLIDO', async () => {
            const URL = CLINICAL_HISTORY_ROUTES.GET_BY_ID.replace(':id', MOCK_HISTORY_ID);

            await request(app)
                .get(URL)
                .expect(200);

            // Verificamos que el controller haya sido llamado con el ID correcto
            expect(mockedServices.getClinicalHistoryByIdService).toHaveBeenCalledWith({
                id: MOCK_HISTORY_ID,
            });
        });

        it('Debe devolver 400 si el ID no es un UUID VÁLIDO (prueba de Schema)', async () => {
            const INVALID_ID = 'invalid-history-id';
            const URL = CLINICAL_HISTORY_ROUTES.GET_BY_ID.replace(':id', INVALID_ID);

            await request(app)
                .get(URL)
                .expect(400); 

            // Verificamos que el servicio NO fue llamado
            expect(mockedServices.getClinicalHistoryByIdService).not.toHaveBeenCalled();
        });
    });
});