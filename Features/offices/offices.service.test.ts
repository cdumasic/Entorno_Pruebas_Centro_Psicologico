// tests/offices/office.service.test.ts

// --- 1. MOCKING DEL MÓDULO PRISMA ---
jest.mock("../../src/lib/prisma", () => 
        require("../../_mocks_/prisma")
);

import { jest } from '@jest/globals';
import { AppointmentStatus } from "@prisma/client";
import { AppError } from "../../src/common/utils";
import prisma from "../../src/lib/prisma"; 
import {
    getAllOfficesPaginatedService,
    getOfficeByIdService,
    createOfficeService,
    updateOfficeService,
    getAvailableOfficesByDateAndNameService,
} from "../../src/features/offices/service"; // Asegura que la ruta de importación sea correcta

import prismaMock from "../../_mocks_/prisma";

// Acceso al mock del modelo Office
const officeMock = prismaMock.office as jest.Mocked<typeof prismaMock.office>;


// Asumimos un tipado simple para Location (solo los campos necesarios)
interface MockedLocation {
    id: string;
    name: string;
    address?: string; 
    [key: string]: any;
}

// Tipo para ItemInstance dentro de una Office (solo con Item.name)
interface MockedItemInstance {
    id: string;
    item: { id: string; name: string };
    [key: string]: any;
}

// Tipado para el modelo Office
interface MockedOffice {
    id: string;
    name: string;
    type: string;
    capacity: number;
    isActive: boolean;
    locationId: string;
    
    // Relaciones (deben ser opcionales para evitar errores en ciertos mocks)
    location?: MockedLocation; 
    itemInstances?: MockedItemInstance[];
    
    createdAt: Date;
    updatedAt: Date;
    [key: string]: any;
}
// --- 2. DEFINICIÓN DE TIPOS Y PLANTILLAS ---

// (Aquí se pegarían las interfaces MockedOffice, MockedLocation, etc.)
// ... (Interfaces del paso 1) ...

const OFFICE_ID = 'office-b7d03a5e';
const LOCATION_ID = 'location-a1c2d3e4';
const APPOINTMENT_ID = 'app-f4g5h6i7';
const BASE_DATE = new Date();

const baseLocation: MockedLocation = {
    id: LOCATION_ID,
    name: 'Main Location',
    address: '123 Test St',
};

const baseOffice: MockedOffice = {
    id: OFFICE_ID,
    name: 'Consultorio A',
    type: 'Consultorio',
    capacity: 2,
    isActive: true,
    locationId: LOCATION_ID,
    location: baseLocation,
    createdAt: BASE_DATE,
    updatedAt: BASE_DATE,
};


describe('Office Service - Unit Tests', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Configuramos el mock de findUnique y findMany para que devuelvan resultados
        officeMock.findUnique.mockResolvedValue(baseOffice as any);
        officeMock.findMany.mockResolvedValue([baseOffice] as any);
        officeMock.count.mockResolvedValue(1);
    });

    // =================================================================================
    // createOfficeService
    // =================================================================================
    describe('createOfficeService', () => {
        const input = { 
            name: 'Consultorio Nuevo', 
            type: 'Sala', 
            capacity: 5, 
            locationId: LOCATION_ID 
        };
        const mockCreatedOffice = { ...baseOffice, ...input };

        it('Debe crear un consultorio y conectarlo a una Location', async () => {
            // Mock de la creación
            officeMock.create.mockResolvedValue(mockCreatedOffice as any);

            await createOfficeService(input);

            expect(officeMock.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    name: 'Consultorio Nuevo',
                    location: { connect: { id: LOCATION_ID } }
                }),
                include: expect.any(Object),
            });
        });
    });

    // =================================================================================
    // getOfficeByIdService
    // =================================================================================
    describe('getOfficeByIdService', () => {
        const mockOfficeWithDetails: MockedOffice = {
            ...baseOffice,
            itemInstances: [
                { id: 'i1', item: { id: 'item1', name: 'Silla' } },
            ] as MockedItemInstance[],
        };

        it('Debe devolver el consultorio con Location e ItemInstances', async () => {
            officeMock.findUnique.mockResolvedValue(mockOfficeWithDetails as any);

            const result = await getOfficeByIdService({ id: OFFICE_ID });

            expect(result.id).toBe(OFFICE_ID);
            expect(result.itemInstances).toHaveLength(1);
            expect(officeMock.findUnique).toHaveBeenCalledWith({
                where: { id: OFFICE_ID },
                include: expect.objectContaining({
                    location: expect.any(Object),
                    itemInstances: expect.any(Object),
                }),
            });
        });

        it('Debe arrojar un error 404 si el consultorio no existe', async () => {
            officeMock.findUnique.mockResolvedValue(null);

            await expect(getOfficeByIdService({ id: OFFICE_ID }))
                .rejects
                .toThrow(new AppError("Oficina no encontrada", 404));
        });
    });

    // =================================================================================
    // updateOfficeService
    // =================================================================================
    describe('updateOfficeService', () => {
        const updateInput = {
            params: { id: OFFICE_ID },
            body: { name: 'Consultorio B - Updated', capacity: 3, locationId: 'new-location-id' },
        };
        const mockUpdatedOffice = { ...baseOffice, ...updateInput.body };

        it('Debe actualizar el consultorio y la Location', async () => {
            officeMock.findUnique.mockResolvedValue(baseOffice as any); // Existe
            officeMock.update.mockResolvedValue(mockUpdatedOffice as any);

            await updateOfficeService(updateInput);

            expect(officeMock.update).toHaveBeenCalledWith({
                where: { id: OFFICE_ID },
                data: expect.objectContaining({
                    name: 'Consultorio B - Updated',
                    location: { connect: { id: 'new-location-id' } },
                }),
                include: expect.any(Object),
            });
        });

        it('Debe arrojar un error 404 si el consultorio a actualizar no existe', async () => {
            officeMock.findUnique.mockResolvedValue(null);

            await expect(updateOfficeService(updateInput))
                .rejects
                .toThrow(new AppError("Oficina no encontrada", 404));
        });
    });
    
    // =================================================================================
    // getAllOfficesPaginatedService
    // =================================================================================
    describe('getAllOfficesPaginatedService', () => {
        const input = { page: 2, take: 10, search: 'B', locationId: LOCATION_ID };
        const totalRecords = 35;
        const mockOffices = [{ ...baseOffice, name: 'Consultorio B1' }, { ...baseOffice, name: 'Consultorio B2' }];

        it('Debe devolver la lista paginada y metadatos correctos', async () => {
            officeMock.count.mockResolvedValue(totalRecords);
            officeMock.findMany.mockResolvedValue(mockOffices as any);

            const result = await getAllOfficesPaginatedService(input);

            expect(result.offices).toHaveLength(2);
            expect(result.currentPage).toBe(2);
            expect(result.totalPages).toBe(4); // Math.ceil(35/10)
            
            expect(officeMock.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    skip: 10, // (2 - 1) * 10
                    take: 10,
                    where: {
                        name: { contains: 'B' },
                        locationId: LOCATION_ID,
                    },
                })
            );
        });
    });

    // =================================================================================
    // getAvailableOfficesByDateAndNameService (La prueba compleja)
    // =================================================================================
    describe('getAvailableOfficesByDateAndNameService', () => {
        const dateInput = {
            startDate: new Date('2025-10-10T10:00:00Z'),
            endDate: new Date('2025-10-10T11:00:00Z'),
            searchQuery: 'Consultorio',
            currentAppointmentId: APPOINTMENT_ID,
        };
        const mockAvailableOffices = [{ ...baseOffice, location: baseLocation }];

        it('Debe devolver consultorios disponibles filtrando por fecha, nombre y excluyendo citas canceladas', async () => {
            officeMock.findMany.mockResolvedValue(mockAvailableOffices as any);

            const result = await getAvailableOfficesByDateAndNameService(dateInput);

            expect(result).toHaveLength(1);
            
            // Verificamos que la lógica de exclusión de appointments es correcta
            expect(officeMock.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: expect.objectContaining({
                        isActive: true,
                        name: expect.objectContaining({ contains: 'Consultorio' }),
                        appointments: {
                            none: expect.objectContaining({
                                status: { not: AppointmentStatus.CANCELED },
                                id: { not: APPOINTMENT_ID },
                                OR: expect.any(Array), // Verifica que la lógica de OR existe
                            }),
                        },
                    }),
                })
            );
        });

        it('Debe devolver el formato correcto (id, name, location)', async () => {
            officeMock.findMany.mockResolvedValue(mockAvailableOffices as any);

            const result = await getAvailableOfficesByDateAndNameService(dateInput);
            
            // Verifica el formato de salida del service
            expect(result[0]).toEqual({
                id: OFFICE_ID,
                name: 'Consultorio A',
                location: baseLocation,
            });
        });
    });
});