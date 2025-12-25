import { jest } from '@jest/globals';
import prisma from '../../src/lib/prisma'; 
const prismaMock = prisma as any; 
import { AppError } from '../../src/common/utils'; // Asumo la ruta de AppError

import {
    getClinicalHistoryByPatientIdService,
    getAllClinicalHistoriesService,
    getClinicalHistoryByIdService,
} from '../../src/features/clinicalHistories/service'; // Ajusta la ruta si es necesario

// 1. Mockear el cliente de Prisma por completo
jest.mock('../../src/lib/prisma', () => 
    require('../../_mocks_/prisma')
);

// Asignamos el tipo de Jest para facilitar el mocking y la inspección

// --- Mocks de Datos de Retorno ---
// Creamos una estructura simplificada que contenga las relaciones que el service espera
const MOCK_PSYCHOLOGIST_USER = { 
    id: 'psy1', 
    firstName: 'Dr. Smith',
    // La propiedad 'password' es omitida por el service, así que la ignoramos aquí.
};

const MOCK_CLINICAL_HISTORY = {
    id: 'ch-uuid-1',
    displayInt: 1,
    patientTests: [{ 
        id: 'pt-uuid-1',
        test: { id: 't1', evaluation: { id: 'e1', name: 'Eval A' } },
        completedBy: MOCK_PSYCHOLOGIST_USER,
        document: { id: 'doc1', name: 'Test Doc' },
    }],
    patient: {
        id: 'p-uuid-1',
        firstName: 'Patient Zero',
        psychologist: MOCK_PSYCHOLOGIST_USER,
        district: { 
            id: 'd1', 
            province: { 
                id: 'pr1', 
                region: { id: 'r1', name: 'Region X' } 
            } 
        },
    },
    createdAt: new Date(),
};

const MOCK_PATIENT_WITH_HISTORY = {
    id: 'p-uuid-1',
    clinicalHistory: MOCK_CLINICAL_HISTORY,
};

// -------------------------------------------------------------------------
// SUITE DE PRUEBAS PARA LOS SERVICES
// -------------------------------------------------------------------------
describe('ClinicalHistory Service', () => {

    beforeEach(() => {
        // Limpiamos los mocks antes de cada prueba
        jest.clearAllMocks();
    });

    // =====================================================================
    // getClinicalHistoryByPatientIdService
    // =====================================================================
    describe('getClinicalHistoryByPatientIdService', () => {
        const PATIENT_ID = MOCK_PATIENT_WITH_HISTORY.id;
        
        it('debe devolver la historia clínica si el paciente y la historia existen', async () => {
            prismaMock.patient.findUnique.mockResolvedValue(MOCK_PATIENT_WITH_HISTORY as any);

            const result = await getClinicalHistoryByPatientIdService({ patientId: PATIENT_ID });

            // 1. Verificar que se llama a findUnique con el ID
            expect(prismaMock.patient.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: PATIENT_ID } })
            );

            // 2. Verificar que se devuelve el objeto clinicalHistory
            expect(result).toEqual(MOCK_CLINICAL_HISTORY);
        });

        it('debe lanzar AppError 404 si el paciente no es encontrado', async () => {
            prismaMock.patient.findUnique.mockResolvedValue(null);

            await expect(getClinicalHistoryByPatientIdService({ patientId: 'p-none' }))
                .rejects.toThrow(AppError);
            
            await expect(getClinicalHistoryByPatientIdService({ patientId: 'p-none' }))
                .rejects.toThrow(new AppError('Paciente no encontrado',404));
            
            await expect(getClinicalHistoryByPatientIdService({ patientId: 'p-none' }))
                .rejects.toHaveProperty('message', 'Paciente no encontrado');
        });

        it('debe lanzar AppError 404 si el paciente no tiene historia clínica asociada', async () => {
            const patientWithoutHistory = { ...MOCK_PATIENT_WITH_HISTORY, clinicalHistory: null };
            prismaMock.patient.findUnique.mockResolvedValue(patientWithoutHistory as any);

            await expect(getClinicalHistoryByPatientIdService({ patientId: PATIENT_ID }))
                .rejects.toThrow(AppError);

            await expect(getClinicalHistoryByPatientIdService({ patientId: PATIENT_ID }))
                .rejects.toThrow(new AppError('Historia clínica del paciente no encontrado',404));
            
            await expect(getClinicalHistoryByPatientIdService({ patientId: PATIENT_ID }))
                .rejects.toHaveProperty('message', 'Historia clínica del paciente no encontrado');
        });
    });

    // =====================================================================
    // getAllClinicalHistoriesService
    // =====================================================================
    describe('getAllClinicalHistoriesService', () => {
        it('debe devolver las historias con paginación y metadatos correctos', async () => {
            const page = 2;
            const take = 5;
            const totalCount = 12; // Debería resultar en 3 páginas (5, 5, 2)
            const expectedTotalPages = 3;

            prismaMock.clinicalHistory.findMany.mockResolvedValue([MOCK_CLINICAL_HISTORY] as any);
            prismaMock.clinicalHistory.count.mockResolvedValue(totalCount);

            const result = await getAllClinicalHistoriesService({ page, take });

            // 1. Verificar la llamada a findMany con skip y take correctos
            const expectedSkip = (page - 1) * take; // (2 - 1) * 5 = 5
            expect(prismaMock.clinicalHistory.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ 
                    take: take,
                    skip: expectedSkip,
                })
            );

            // 2. Verificar la llamada a count
            expect(prismaMock.clinicalHistory.count).toHaveBeenCalledTimes(1);

            // 3. Verificar el resultado final
            expect(result).toEqual({
                currentPage: page,
                totalPages: expectedTotalPages,
                clinicalHistories: [MOCK_CLINICAL_HISTORY],
            });
        });

        it('debe manejar la primera página (page 1) con skip=0', async () => {
            const page = 1;
            const take = 10;
            const totalCount = 10;
            
            prismaMock.clinicalHistory.findMany.mockResolvedValue([MOCK_CLINICAL_HISTORY] as any);
            prismaMock.clinicalHistory.count.mockResolvedValue(totalCount);

            await getAllClinicalHistoriesService({ page, take });

            // El skip debe ser 0 para la primera página
            expect(prismaMock.clinicalHistory.findMany).toHaveBeenCalledWith(
                expect.objectContaining({ 
                    skip: 0,
                    take: 10,
                })
            );
        });
    });

    // =====================================================================
    // getClinicalHistoryByIdService
    // =====================================================================
    describe('getClinicalHistoryByIdService', () => {
        const CH_ID = MOCK_CLINICAL_HISTORY.id;
        
        it('debe devolver la historia clínica si el ID existe', async () => {
            prismaMock.clinicalHistory.findUnique.mockResolvedValue(MOCK_CLINICAL_HISTORY as any);

            const result = await getClinicalHistoryByIdService({ id: CH_ID });

            // 1. Verificar que se llama a findUnique con el ID
            expect(prismaMock.clinicalHistory.findUnique).toHaveBeenCalledWith(
                expect.objectContaining({ where: { id: CH_ID } })
            );

            // 2. Verificar que se devuelve el objeto
            expect(result).toEqual(MOCK_CLINICAL_HISTORY);
        });

        it('debe lanzar AppError 404 si la historia clínica no es encontrada', async () => {
            prismaMock.clinicalHistory.findUnique.mockResolvedValue(null);

            await expect(getClinicalHistoryByIdService({ id: 'ch-none' }))
                .rejects.toThrow(AppError);
            
            await expect(getClinicalHistoryByIdService({ id: 'ch-none' }))
                .rejects.toThrow(new AppError('Historia clínica no encontrada',404));
            
            await expect(getClinicalHistoryByIdService({ id: 'ch-none' }))
                .rejects.toHaveProperty('message', 'Historia clínica no encontrada');
        });
    });
});