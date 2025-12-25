import request from 'supertest';
import { jest } from '@jest/globals';
import express from 'express'; // Importar Express aquí
import { AppointmentStatus } from "@prisma/client";
import * as appointmentServices from '../../src/features/appointment/service';

// tests/appointments/appointment.controller.test.ts

// 1. Mockear todos los servicios (Reemplaza con las rutas correctas)
jest.mock('../../src/features/appointment/service', () => ({
    getAllAppointmentsPaginatedService: jest.fn(),
    getAppointmentByIdService: jest.fn(),
    createAppointmentService: jest.fn(),
    updateAppointmentService: jest.fn(),
    updateAppointmentStatusService: jest.fn(),
    getAppointmentsByPatientIdService: jest.fn(),
    getAppointmentsByOfficeIdService: jest.fn(),
    getAppointmentsByPsychologistIdService: jest.fn(),
}));


jest.mock('../../src/auth/middlewares/auth.middleware', () => ({
    authenticateJWT: (req: any, res: any, next: any) => { 
        req.authUser = { id: 'mock-user-id', roleId: 'mock-role-id' }; 
        next();
    },
}));

jest.mock('../../src/common/middlewares/validateSchema', () => ({
    validateSchema: jest.fn(() => (req: any, res: any, next: any) => next()),
}));

import AppointmentRouter from "../../src/features/appointment/routes"; // ASUME ESTA RUTA DE IMPORTACIÓN DEL ROUTER REAL
// Si tu AppointmentRouter no está en 'router.ts', ajusta la ruta.

// Función para crear la aplicación con el manejador de errores
const createTestApp = () => {
    const app = express();
    app.use(express.json());
    
    // CARGAR LAS RUTAS DE CITAS AQUÍ
    // (Asegúrate de que la ruta base coincida con tu estructura, usualmente '/')
    app.use('/', AppointmentRouter); 

    // Manejador de errores para atrapar AppError/errores y devolver JSON
    app.use((err: any, req: any, res: any, next: any) => {
        if (err.status) {
            return res.status(err.status).json({ message: err.message });
        }
        // console.error(err); // Descomenta para ver errores no manejados
        res.status(500).json({ message: 'Internal Server Error' });
    });
    return app;
};
const app = createTestApp(); // Creamos la instancia a usar en Supertest

const APPOINMENT_ROUTES = {
    // ... (Copia las rutas de tu código)
    GET_ALL: "/appointments",
    GET_BY_ID: "/appointments/:id",
    CREATE: "/appointments",
    UPDATE: "/appointments/:id",
    GET_BY_PATIENT_ID: "/appointments/patient/:id",
    GET_BY_PSYCHOLOGIST_ID: "/appointments/psychologist/:id",
    GET_BY_OFFICE_ID: "/appointments/office/:id",
    UPDATE_STATUS: "/appointments/status/:id",
};

const mockedServices: jest.Mocked<typeof appointmentServices> = appointmentServices as any;

// --- Mock Data ---
const MOCK_APPOINTMENT_ID = 'appt-123';
const MOCK_PATIENT_ID = 'pat-789';
const MOCK_LOCATION_ID = 'locat-123';
const MOCK_DATE_TIME_STRING = '2026-10-15T10:00:00.000Z'; 

// 1. Mock completo del objeto AppointmentForTable (para GET_ALL y filtros)
const MOCK_APPOINTMENT_FOR_TABLE = {
    id: MOCK_APPOINTMENT_ID,
    patientName: 'Juan Perez', 
    psychologistName: 'Dr. Smith', 
    startDateTime: new Date(MOCK_DATE_TIME_STRING), // Objeto Date para el tipado del mock
    status: AppointmentStatus.DONE, 
};

// 2. Mock de la Respuesta Paginada (para GET_ALL)
const MOCK_PAGINATED_RESPONSE = {
    currentPage: 1,
    totalPages: 1,
    appointments: [MOCK_APPOINTMENT_FOR_TABLE], 
};

// --- Nuevos Mocks para Relaciones ---
const MOCK_PATIENT = {
    id: MOCK_PATIENT_ID,
    firstName: 'Juan',
    lastName: 'Perez',
    dni: "123456789",
    // Incluir otros campos simples que devuelva tu Patient model si es necesario
};

const MOCK_PSYCHOLOGIST = {
    id: 'psych-456',
    firstName: 'Dr.',
    lastName: 'Smith',
    dni: "123456788",
    // Si 'user' es el psicólogo, debe tener los campos de tu modelo User
};

const MOCK_OFFICE = {
    id: 'off-101',
    name: 'Office Central',
    type: 'office',
    capacity: 10,
    location: {
      id: MOCK_LOCATION_ID,
      name: 'sede 1',
      address: 'arequipa',
    },
    // Incluir otros campos simples que devuelva tu Office model
};
const MOCK_CREATED_AT_STRING = '2025-01-01T10:00:00.000Z';


// 3. Mock de la respuesta para el cuerpo de la cita (para POST, PUT, GET by ID)
// ¡AÑADIMOS LAS RELACIONES Y FECHAS DE AUDITORÍA!
const MOCK_SUCCESS_RESPONSE_BODY = { 
    id: MOCK_APPOINTMENT_ID, 
    reason: 'Consulta OK',
    startDate: MOCK_DATE_TIME_STRING, 
    endDate: '2026-10-15T11:00:00.000Z', // También string
    
    patientId: MOCK_PATIENT_ID,
    userId: MOCK_PSYCHOLOGIST.id,
    officeId: MOCK_OFFICE.id,
    status: AppointmentStatus.DONE, // El estado sí usa el enum/string

    // RELACIONES
    patient: MOCK_PATIENT,
    user: MOCK_PSYCHOLOGIST,
    office: MOCK_OFFICE,

    // AUDITORÍA
    createdAt: MOCK_CREATED_AT_STRING, // También string
    updatedAt: MOCK_CREATED_AT_STRING, // También string
};

const MOCK_CREATE_SERVICE_RESPONSE = {
    ...MOCK_SUCCESS_RESPONSE_BODY,
    // ¡VOLVER A USAR OBJETOS DATE PARA ESTA INYECCIÓN!
    startDate: new Date(MOCK_DATE_TIME_STRING), 
    endDate: new Date('2026-10-15T11:00:00.000Z'),
    createdAt: new Date(MOCK_CREATED_AT_STRING),
    updatedAt: new Date(MOCK_CREATED_AT_STRING),
};

// Función de utilidad para generar la respuesta esperada con strings
const createExpectedResponse = (mockData: any, isPaginated = false) => {
    if (isPaginated) {
        return {
            ...mockData,
            appointments: mockData.appointments.map((appt: any) => ({
                ...appt,
                startDateTime: appt.startDateTime.toISOString(),
            }))
        };
    }
    // Para otros mocks que contienen Date
    if (mockData.startDate instanceof Date) {
        mockData.startDate = mockData.startDate.toISOString();
    }
    return mockData;
};

const MOCK_UPDATE_SERVICE_RESPONSE = {
    ...MOCK_SUCCESS_RESPONSE_BODY, // Base: Fechas como string
    reason: 'Seguimiento actualizado',
    // 🚨 REVERTIR a OBJETOS DATE para el mockResolvedValue
    startDate: new Date(MOCK_SUCCESS_RESPONSE_BODY.startDate), 
    endDate: new Date(MOCK_SUCCESS_RESPONSE_BODY.endDate),
    createdAt: new Date(MOCK_SUCCESS_RESPONSE_BODY.createdAt),
    updatedAt: new Date(MOCK_SUCCESS_RESPONSE_BODY.updatedAt),
};
// Nota: MOCK_UPDATED_RESPONSE (usado para la aserción) sigue usando strings.
const UPDATE_BODY = { reason: 'Seguimiento actualizado' };
const MOCK_UPDATED_RESPONSE = { ...MOCK_SUCCESS_RESPONSE_BODY, reason: UPDATE_BODY.reason };

const MOCK_STATUS_SERVICE_RESPONSE = {
    ...MOCK_SUCCESS_RESPONSE_BODY, 
    // 🚨 1. Revertir a OBJETOS DATE
    startDate: new Date(MOCK_SUCCESS_RESPONSE_BODY.startDate), 
    endDate: new Date(MOCK_SUCCESS_RESPONSE_BODY.endDate),
    createdAt: new Date(MOCK_SUCCESS_RESPONSE_BODY.createdAt),
    updatedAt: new Date(MOCK_SUCCESS_RESPONSE_BODY.updatedAt),
    
    // 🚨 2. Usar el ENUM para el status
    status: AppointmentStatus.CANCELED, 
};

// Nota: MOCK_STATUS_RESPONSE (usado para la aserción HTTP) DEBE seguir usando strings.
const STATUS_BODY = { status: AppointmentStatus.CANCELED };
const MOCK_STATUS_RESPONSE = { ...MOCK_SUCCESS_RESPONSE_BODY, status: 'CANCELED' }; 
const MOCK_EVENT_RESOURCE = {
    // 🚨 CORRECCIÓN FINAL: AÑADIMOS LA PROPIEDAD 'id'
    id: MOCK_APPOINTMENT_ID, 
    
    // Propiedades exigidas del tipo AppointmentEventResource
    officeName: 'Office Central',
    psychologistName: 'Dr. Smith',
    patientName: 'Juan Perez',
    status: AppointmentStatus.DONE, 

    // Propiedades adicionales (si tu tipo las requiere)
    patientId: MOCK_PATIENT.id,
    patientDni: MOCK_PATIENT.dni,
};

const MOCK_EVENT_RESPONSE_ITEM = {
    id: MOCK_APPOINTMENT_ID,
    title: 'Cita de Juan Perez', 
    startDate: new Date(MOCK_DATE_TIME_STRING), 
    endDate: new Date('2026-10-15T11:00:00.000Z'), 
    
    // Usamos el objeto completo que ahora incluye 'id'
    resource: MOCK_EVENT_RESOURCE, 
    
    status: AppointmentStatus.DONE, 
};

// 1. Array para inyectar en el servicio (con Date y Objeto Resource)
const MOCK_FILTERED_SERVICE_RESPONSE = [MOCK_EVENT_RESPONSE_ITEM];

// 2. Array para aserción HTTP (con String y Objeto Resource)
const MOCK_EXPECTED_FILTERED_RESPONSE = MOCK_FILTERED_SERVICE_RESPONSE.map(appt => ({
    ...appt,
    startDate: appt.startDate.toISOString(),
    endDate: appt.endDate.toISOString(),
    // 'resource' ya es un objeto, no necesita conversión
}));

describe('GET /appointments - Paginated', () => {
    // Test de Éxito
    it('Debe devolver 200 y datos paginados, usando valores por defecto (page=1, take=10)', async () => {
        mockedServices.getAllAppointmentsPaginatedService.mockResolvedValue(MOCK_PAGINATED_RESPONSE);

        const response = await request(app)
            .get(APPOINMENT_ROUTES.GET_ALL)
            .expect(200); 

        // 1. Verificar los argumentos del servicio
        expect(mockedServices.getAllAppointmentsPaginatedService).toHaveBeenCalledWith({
            page: 1,
            take: 10,
        });

        // 2. Verificar la respuesta JSON (usando la función de utilidad para string de fecha)
        const expected = createExpectedResponse(MOCK_PAGINATED_RESPONSE, true);
        expect(response.body).toEqual(expected);
    });

    // Test de Error
    it('Debe devolver 500 si el servicio lanza un error no manejado', async () => {
        mockedServices.getAllAppointmentsPaginatedService.mockRejectedValue(new Error("DB Connection Failed"));

        await request(app)
            .get(APPOINMENT_ROUTES.GET_ALL)
            .expect(500); 
    });
});

describe('GET /appointments/:id', () => {
    // Test de Éxito
    it('Debe devolver 200 y la cita solicitada', async () => {
        mockedServices.getAppointmentByIdService.mockResolvedValue(MOCK_SUCCESS_RESPONSE_BODY);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_ID.replace(':id', MOCK_APPOINTMENT_ID)}`)
            .expect(200);

        // Verificar el llamado al servicio
        expect(mockedServices.getAppointmentByIdService).toHaveBeenCalledWith({ id: MOCK_APPOINTMENT_ID });
        
        // Verificar la respuesta
        expect(response.body).toEqual(MOCK_SUCCESS_RESPONSE_BODY);
    });

    // Test de Error
    it('Debe devolver 404 si el servicio lanza AppError (Cita no encontrada)', async () => {
        const mockAppError = { status: 404, message: "Appointment not found" };
        mockedServices.getAppointmentByIdService.mockRejectedValue(mockAppError);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_ID.replace(':id', 'non-existent-id')}`)
            .expect(404);

        expect(response.body.message).toBe(mockAppError.message);
    });
});

// ----------------------------------------------------
// TESTS: MUTACIONES (CREATE, UPDATE, UPDATE STATUS)
// ----------------------------------------------------

describe('POST /appointments - Create', () => {
    const CREATE_INPUT = { 
        startDate: '2026-11-01T10:00:00.000Z', 
        endDate: '2026-11-01T11:00:00.000Z', 
        reason: 'Consulta inicial',
        officeId: 'off-z',
        psychologistId: 'psych-y', 
        patientId: 'pat-x', 
    };

    it('Debe devolver 201 (Creado) y la cita creada', async () => {
        mockedServices.createAppointmentService.mockResolvedValue(MOCK_CREATE_SERVICE_RESPONSE);
        const response = await request(app)
            .post(APPOINMENT_ROUTES.CREATE)
            .send(CREATE_INPUT)
            .expect(201); 

        // Verificar el llamado al servicio
        expect(mockedServices.createAppointmentService).toHaveBeenCalledWith(CREATE_INPUT);

        // Verificar la respuesta
        expect(response.body).toEqual(MOCK_SUCCESS_RESPONSE_BODY);
    });

    it('Debe devolver 409 (Conflicto) si el servicio lanza AppError', async () => {
        const mockAppError = { status: 409, message: "Psychologist already booked" };
        mockedServices.createAppointmentService.mockRejectedValue(mockAppError);

        await request(app)
            .post(APPOINMENT_ROUTES.CREATE)
            .send(CREATE_INPUT)
            .expect(409);
    });
});

describe('PUT /appointments/:id - Update', () => {
    const UPDATE_BODY = { reason: 'Seguimiento actualizado' };
    const MOCK_UPDATED_RESPONSE = { ...MOCK_SUCCESS_RESPONSE_BODY, reason: UPDATE_BODY.reason };

    it('Debe devolver 200 y la cita actualizada', async () => {
        mockedServices.updateAppointmentService.mockResolvedValue(MOCK_UPDATE_SERVICE_RESPONSE);
        const response = await request(app)
            .put(`${APPOINMENT_ROUTES.UPDATE.replace(':id', MOCK_APPOINTMENT_ID)}`)
            .send(UPDATE_BODY)
            .expect(200);

        // Verificar el llamado al servicio
        expect(mockedServices.updateAppointmentService).toHaveBeenCalledWith({
            params: { id: MOCK_APPOINTMENT_ID },
            body: UPDATE_BODY,
        });

        // Verificar la respuesta
        expect(response.body).toEqual(MOCK_UPDATED_RESPONSE);
    });
});

describe('PUT /appointments/status/:id - Update Status', () => {
    const STATUS_BODY = { status: AppointmentStatus.CANCELED };
    // La respuesta del body se convierte a string, así que la definimos como string aquí
    const MOCK_STATUS_RESPONSE = { ...MOCK_SUCCESS_RESPONSE_BODY, status: 'CANCELED' }; 

    it('Debe devolver 200 y la cita con el nuevo estado', async () => {
        mockedServices.updateAppointmentStatusService.mockResolvedValue(MOCK_STATUS_SERVICE_RESPONSE);

        const response = await request(app)
            .put(`${APPOINMENT_ROUTES.UPDATE_STATUS.replace(':id', MOCK_APPOINTMENT_ID)}`)
            .send(STATUS_BODY)
            .expect(200);

        // Verificar el llamado al servicio
        expect(mockedServices.updateAppointmentStatusService).toHaveBeenCalledWith({
            params: { id: MOCK_APPOINTMENT_ID },
            body: STATUS_BODY,
        });

        // Verificar la respuesta
        expect(response.body.status).toBe('CANCELED');
        expect(response.body).toEqual(MOCK_STATUS_RESPONSE);
    });
});


// ----------------------------------------------------
// TESTS: FILTRADO POR ENTIDAD
// ----------------------------------------------------

describe('GET Appointments By Entity ID', () => {
    const ENTITY_ID = MOCK_PATIENT_ID;

    // --- GET /appointments/patient/:id ---
    it('Debe devolver 200 y citas filtradas por Patient ID', async () => {
        mockedServices.getAppointmentsByPatientIdService.mockResolvedValue(MOCK_FILTERED_SERVICE_RESPONSE);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_PATIENT_ID.replace(':id', ENTITY_ID)}`)
            .expect(200);

        expect(mockedServices.getAppointmentsByPatientIdService).toHaveBeenCalledWith({
            params: { id: ENTITY_ID },
        });
        expect(response.body).toEqual(MOCK_EXPECTED_FILTERED_RESPONSE);
    });

    // --- GET /appointments/office/:id ---
    it('Debe devolver 200 y citas filtradas por Office ID', async () => {
        mockedServices.getAppointmentsByOfficeIdService.mockResolvedValue(MOCK_FILTERED_SERVICE_RESPONSE);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_OFFICE_ID.replace(':id', ENTITY_ID)}`)
            .expect(200);
            
        expect(mockedServices.getAppointmentsByOfficeIdService).toHaveBeenCalledWith({
            params: { id: ENTITY_ID },
        });
        expect(response.body).toEqual(MOCK_EXPECTED_FILTERED_RESPONSE);
    });

    // --- GET /appointments/psychologist/:id ---
    it('Debe devolver 200 y citas filtradas por Psychologist ID', async () => {
        mockedServices.getAppointmentsByPsychologistIdService.mockResolvedValue(MOCK_FILTERED_SERVICE_RESPONSE);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_PSYCHOLOGIST_ID.replace(':id', ENTITY_ID)}`)
            .expect(200);

        expect(mockedServices.getAppointmentsByPsychologistIdService).toHaveBeenCalledWith({
            params: { id: ENTITY_ID },
        });
        expect(response.body).toEqual(MOCK_EXPECTED_FILTERED_RESPONSE);
    });

    // Error Handling: Si el servicio lanza AppError (e.g., entidad no existe)
    it('Debe devolver 404 si la entidad (e.g., paciente) no existe', async () => {
        const mockAppError = { status: 404, message: "Entity not found" };
        mockedServices.getAppointmentsByPatientIdService.mockRejectedValue(mockAppError);

        const response = await request(app)
            .get(`${APPOINMENT_ROUTES.GET_BY_PATIENT_ID.replace(':id', 'non-existent-entity')}`)
            .expect(404);

        expect(response.body.message).toBe(mockAppError.message);
    });
});
