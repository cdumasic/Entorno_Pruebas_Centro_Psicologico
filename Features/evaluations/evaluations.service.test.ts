jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);

import { jest } from '@jest/globals';
import { AppError } from '../../src/common/utils';
import {
    getAllEvaluationsPaginatedService,
    getAllEvaluationsListPaginatedService,
    getEvaluationByIdService,
    createEvaluationService,
    updateEvaluationService,
} from '../../src/features/evaluations/service';

// Interceptamos la importación del módulo real de Prisma
// Forzamos el tipo al mock para acceder a los métodos de Jest
import prisma from '../../src/lib/prisma'; 
const prismaMock = prisma as any; 


// --- CONSTANTES Y MOCKS ---
const MOCK_EVALUATION_ID = 'eval-test-id';
const MOCK_USER_ID = 'user-creator-id';
const MOCK_PAGE_INPUT = { page: 1, take: 10, search: 'Test' };

// 🚨 CONSTATE DE ARGUMENTOS COMUNES PARA EL COUNT DE PRISMA
const COMMON_COUNT_ARGS = {
    where: { name: { startsWith: MOCK_PAGE_INPUT.search } },
};

const MOCK_USER = { 
    id: MOCK_USER_ID, 
    firstName: 'Admin', 
    lastName: 'Creator' 
};

const MOCK_TESTS = [
    { id: 'test-1', name: 'T1', description: 'Desc 1', isActive: true },
    { id: 'test-2', name: 'T2', description: 'Desc 2', isActive: false },
];

// Mock de Evaluación Completa (para GET by ID y CREATE/UPDATE)
const MOCK_EVALUATION_FULL = {
    id: MOCK_EVALUATION_ID,
    name: 'Test Evaluation',
    description: 'A detailed evaluation.',
    isActive: true,
    createdById: MOCK_USER_ID,
    createdBy: MOCK_USER, // Incluido en full response
    tests: MOCK_TESTS, // Incluido en GET by ID
    createdAt: new Date('2024-01-01T10:00:00.000Z'),
    updatedAt: new Date('2024-01-01T10:00:00.000Z'),
};

// Mock de Evaluación para Listado (incluye _count)
const MOCK_EVALUATION_LIST_DB = {
    id: MOCK_EVALUATION_ID,
    name: 'Test Evaluation',
    isActive: true,
    _count: { tests: MOCK_TESTS.length },
};

// =================================================================================
// EVALUATION SERVICES - UNIT TESTS
// =================================================================================
describe('Evaluation Services - Unit Tests', () => {

    beforeEach(() => {
        jest.clearAllMocks();
    });

    // -----------------------------------------------------------------------------
    // getAllEvaluationsPaginatedService
    // -----------------------------------------------------------------------------
    describe('getAllEvaluationsPaginatedService', () => {
        const expectedFindManyArgs = {
            take: 10,
            skip: 0,
            where: { name: { startsWith: 'Test' } },
            orderBy: { createdAt: 'desc' },
            include: { createdBy: { select: { id: true, firstName: true, lastName: true } } },
        };

        it('Debe devolver evaluaciones paginadas con la información del creador y calcular correctamente totalPages', async () => {
            // Mockeamos las llamadas a Prisma
            prismaMock.evaluation.findMany.mockResolvedValue([MOCK_EVALUATION_FULL]);
            prismaMock.evaluation.count.mockResolvedValue(25); // 25 items total

            const result = await getAllEvaluationsPaginatedService(MOCK_PAGE_INPUT);

            // Verificaciones de llamadas a Prisma
            expect(prismaMock.evaluation.findMany).toHaveBeenCalledWith(expectedFindManyArgs);
            expect(prismaMock.evaluation.count).toHaveBeenCalledWith(COMMON_COUNT_ARGS); // 🚨 USO CORREGIDO
            
            // Verificaciones de la respuesta
            expect(result.currentPage).toBe(1);
            expect(result.totalPages).toBe(3); // Math.ceil(25 / 10) = 3
            expect(result.evaluations.length).toBe(1);
            expect(result.evaluations[0].createdBy).toEqual(MOCK_USER);
        });
    });

    // -----------------------------------------------------------------------------
    // getAllEvaluationsListPaginatedService
    // -----------------------------------------------------------------------------
    describe('getAllEvaluationsListPaginatedService', () => {
        const expectedFindManyArgs = {
            take: 10,
            skip: 0,
            where: { name: { startsWith: 'Test' } },
            orderBy: { createdAt: 'desc' },
            select: { id: true, name: true, isActive: true, _count: { select: { tests: true } } }
        };

        it('Debe devolver evaluaciones listadas con conteo de tests mapeado y calcular correctamente totalPages', async () => {
            // Mockeamos la respuesta de DB (incluye _count)
            prismaMock.evaluation.findMany.mockResolvedValue([MOCK_EVALUATION_LIST_DB]);
            prismaMock.evaluation.count.mockResolvedValue(5); // 5 items total

            const result = await getAllEvaluationsListPaginatedService(MOCK_PAGE_INPUT);
            
            // Verificaciones de llamadas a Prisma
            expect(prismaMock.evaluation.findMany).toHaveBeenCalledWith(expectedFindManyArgs);
            expect(prismaMock.evaluation.count).toHaveBeenCalledWith(COMMON_COUNT_ARGS); // 🚨 USO CORREGIDO

            // Verificaciones de la respuesta mapeada
            expect(result.currentPage).toBe(1);
            expect(result.totalPages).toBe(1); // Math.ceil(5 / 10) = 1
            expect(result.evaluations.length).toBe(1);
            // El resultado debe incluir el campo mapeado 'testCount'
            expect(result.evaluations[0]).toEqual({
                id: MOCK_EVALUATION_ID,
                name: 'Test Evaluation',
                isActive: true,
                testCount: MOCK_TESTS.length, // Se espera el conteo mapeado
            });
        });
    });

    // -----------------------------------------------------------------------------
    // getEvaluationByIdService
    // -----------------------------------------------------------------------------
    describe('getEvaluationByIdService', () => {
        const input = { id: MOCK_EVALUATION_ID };
        const expectedInclude = {
            createdBy: { select: { id: true, firstName: true, lastName: true } },
            tests: { select: { id: true, name: true, description: true, isActive: true } },
        };

        it('Debe devolver la evaluación por ID incluyendo al creador y los tests', async () => {
            prismaMock.evaluation.findUnique.mockResolvedValue(MOCK_EVALUATION_FULL);

            const result = await getEvaluationByIdService(input);

            // Verificación de llamadas
            expect(prismaMock.evaluation.findUnique).toHaveBeenCalledWith({
                where: input,
                include: expectedInclude,
            });

            // Verificación de la respuesta
            expect(result.id).toBe(MOCK_EVALUATION_ID);
            expect(result.createdBy).toEqual(MOCK_USER);
            expect(result.tests.length).toBe(MOCK_TESTS.length);
        });

        it('Debe arrojar AppError 404 si la evaluación no se encuentra', async () => {
            prismaMock.evaluation.findUnique.mockResolvedValue(null);

            await expect(getEvaluationByIdService(input)).rejects.toThrow(
                new AppError('Evaluation not found', 404)
            );
        });
    });

    // -----------------------------------------------------------------------------
    // createEvaluationService
    // -----------------------------------------------------------------------------
    describe('createEvaluationService', () => {
        const inputData = { 
            name: 'New Eval', 
            description: 'New Description', 
            createdById: MOCK_USER_ID 
        };
        const expectedInclude = {
            createdBy: { select: { id: true, firstName: true, lastName: true } },
        };
        const expectedCreatedData = {
            name: inputData.name,
            description: inputData.description,
            createdBy: { connect: { id: inputData.createdById } },
        };

        it('Debe crear y devolver la nueva evaluación con el creador incluido', async () => {
            // Mock de la evaluación creada (debe usar los datos de entrada para la verificación)
            // 🚨 CORRECCIÓN: Se añaden los campos de 'inputData' al mock para que el nombre coincida.
            const mockCreated = { 
                ...MOCK_EVALUATION_FULL, 
                ...inputData, // Sobrescribe name y description
                tests: [], 
                createdBy: MOCK_USER, // Asegura que el nested object 'createdBy' se mantenga
            }; 
            prismaMock.evaluation.create.mockResolvedValue(mockCreated);

            const result = await createEvaluationService(inputData);

            // Verificación de llamadas
            expect(prismaMock.evaluation.create).toHaveBeenCalledWith({
                data: expectedCreatedData,
                include: expectedInclude,
            });

            // Verificación de la respuesta
            expect(result.name).toBe(inputData.name);
            expect(result.createdBy).toEqual(MOCK_USER);
        });

        it('Debe arrojar AppError si Prisma falla en la creación', async () => {
            prismaMock.evaluation.create.mockResolvedValue(null);

            await expect(createEvaluationService(inputData)).rejects.toThrow(
                new AppError('Error creating evaluation', 404)
            );
        });
    });

    // -----------------------------------------------------------------------------
    // updateEvaluationService
    // -----------------------------------------------------------------------------
    describe('updateEvaluationService', () => {
        const input = {
            params: { id: MOCK_EVALUATION_ID },
            body: { name: 'Updated Name', isActive: false },
        };
        const expectedInclude = {
            createdBy: { select: { id: true, firstName: true, lastName: true } },
        };

        it('Debe actualizar y devolver la evaluación actualizada', async () => {
            // 1. Mock para findUnique (debe existir)
            prismaMock.evaluation.findUnique.mockResolvedValue(MOCK_EVALUATION_FULL);
            
            // 2. Mock para update
            const mockUpdated = { ...MOCK_EVALUATION_FULL, name: 'Updated Name', isActive: false };
            prismaMock.evaluation.update.mockResolvedValue(mockUpdated);

            const result = await updateEvaluationService(input);

            // Verificaciones de llamadas
            expect(prismaMock.evaluation.findUnique).toHaveBeenCalledWith({ 
                where: { id: MOCK_EVALUATION_ID } 
            });
            expect(prismaMock.evaluation.update).toHaveBeenCalledWith({
                where: { id: MOCK_EVALUATION_ID },
                data: input.body, // Solo los campos del body
                include: expectedInclude,
            });

            // Verificación de la respuesta
            expect(result.name).toBe('Updated Name');
            expect(result.isActive).toBe(false);
            expect(result.createdBy).toEqual(MOCK_USER);
        });

        it('Debe arrojar AppError 404 si la evaluación no existe para actualizar', async () => {
            // Mock findUnique para devolver null
            prismaMock.evaluation.findUnique.mockResolvedValue(null);

            await expect(updateEvaluationService(input)).rejects.toThrow(
                new AppError('Evaluation not found', 404)
            );
            
            // Verifica que update NO fue llamado
            expect(prismaMock.evaluation.update).not.toHaveBeenCalled();
        });
    });
});