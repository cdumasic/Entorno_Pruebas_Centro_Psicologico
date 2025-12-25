// src/features/items/item.service.test.ts

// 1. **MOCKING COMPATIBLE** - Usamos el require para la elevación de Jest
// NOTA: Asegúrate de que la ruta sea correcta a tu archivo de mock.
jest.mock("../../src/lib/prisma", () => 
    require("../../_mocks_/prisma") // Ajusta esta ruta si es diferente (ej: prisma-mock)
);  

// 2. Importaciones necesarias
import { jest } from '@jest/globals';
import { AppError } from "../../src/common/utils"; 
import prisma from "../../src/lib/prisma"; 
import {
    getAllItemsPaginatedService,
    getItemByIdService,
    createItemService,
    updateItemService,
} from "../../src/features/items/service"; 

// --- DEFINICIÓN DE TIPOS Y MOCKS ---
// 3. Importamos el mock. Esto asume que el archivo _mocks_/prisma.ts exporta el objeto.
import prismaMock from "../../_mocks_/prisma"; 

// 4. CREAMOS UNA VERSIÓN MOCKEADA Y TIPADA DE LOS MODELOS
// Usamos jest.Mocked<typeof MODELO> para obtener acceso limpio a .mockResolvedValue
const itemMock = prismaMock.item as jest.Mocked<typeof prismaMock.item>;
const itemInstanceMock = prismaMock.itemInstance as jest.Mocked<typeof prismaMock.itemInstance>;
const transactionMock = prismaMock.$transaction as jest.Mocked<typeof prismaMock.$transaction>;


// Tipos para el modelo Item
interface MockedItem {
    id: string;
    name: string;
    quantity: number;
    description: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
    items?: MockedItemInstance[]; // <-- CORRECCIÓN #1: Propiedad de relación añadida
    [key: string]: any; 
}

// Tipos para el modelo ItemInstance (Alineado a tu schema.prisma)
interface MockedItemInstance {
    id: string;
    displayInt: number; // Campo autoincrement
    officeId: string | null; // Puede ser nulo
    itemId: string;
    createdAt: Date;
    updatedAt: Date;
    [key: string]: any;
}

// UUIDs de prueba (deben ser consistentes)
const MOCK_ITEM_ID = 'b7d03a5e-1a42-4f3b-8c67-9d2c6f1a8e0f';
const MOCK_INSTANCE_ID_1 = 'c8e1f5a9-2b34-4d67-a901-5e78b2c3d4f0';
describe("Items Service - Unit Tests", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // Plantilla base para Item
    const baseDate = new Date();
    const baseItem: MockedItem = { 
        id: MOCK_ITEM_ID, 
        name: 'Item Base', 
        quantity: 1, 
        description: 'Descripción de prueba',
        isActive: true, 
        createdAt: baseDate, 
        updatedAt: baseDate,
        items: [] // Incluimos la relación en la base
    };
    
    // Plantilla base para ItemInstance (CORRECCIÓN #3 del error TS2739)
    const baseInstance: MockedItemInstance = {
        id: MOCK_INSTANCE_ID_1,
        displayInt: 1,
        officeId: null,
        itemId: MOCK_ITEM_ID,
        createdAt: baseDate,
        updatedAt: baseDate,
    }

    describe('getAllItemsPaginatedService', () => {
        const totalRecords = 35;
        const take = 10;
        const page = 2;
        
        // Los datos de mock deben usar la interfaz MockedItem completa
        const mockItems: MockedItem[] = [
            { ...baseItem, name: 'Item A', quantity: 5 },
            { ...baseItem, id: 'uuid-b', name: 'Item B', quantity: 2 },
        ];

        it('Debería devolver los ítems paginados correctamente y calcular totales', async () => {
            // 1. Mock de las llamadas a Prisma
            itemMock.findMany.mockResolvedValue(mockItems);
            itemMock.count.mockResolvedValue(totalRecords); 
            
            const result = await getAllItemsPaginatedService({ page, take, search: 'test' });
            
            // 2. Verificaciones
            expect(result.items.length).toBe(2);
            expect(result.currentPage).toBe(page);
            expect(result.totalPages).toBe(Math.ceil(totalRecords / take)); // Math.ceil(35/10) = 4
            
            // 3. Verificación de los argumentos de Prisma
            expect(itemMock.findMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    skip: (page - 1) * take, // (2 - 1) * 10 = 10
                    take: take,
                })
            );
        });
    });


    describe('getItemByIdService', () => {
        it('Debe devolver un ítem por ID cuando se encuentra', async () => {
            itemMock.findUnique.mockResolvedValue(baseItem);

            const result = await getItemByIdService({ id: MOCK_ITEM_ID });

            expect(result).toEqual(baseItem);
            // Verificamos que solo se llamó con el ID
            expect(itemMock.findUnique).toHaveBeenCalledWith({
                where: { id: MOCK_ITEM_ID },
            });
        });
        
        it('Debería generar un AppError 404 si el ítem no se encuentra', async () => {
            // Mock de la llamada a Prisma (retorna null)
            itemMock.findUnique.mockResolvedValue(null);

            // Verificación de la excepción
            await expect(getItemByIdService({ id: MOCK_ITEM_ID }))
                .rejects
                .toThrow(new AppError("Item not found", 404)); // Ajusta el mensaje si es diferente
        });
    });
    // =================================================================================
    // createItemService
    // =================================================================================
    describe('createItemService', () => {
        const inputData = { name: 'New Item', description: 'Test', quantity: 3 };
        const mockCreatedItem: MockedItem = { 
            ...baseItem, 
            ...inputData, 
            quantity: 3, 
            items: []
        };
    
        it('Debe crear ítem y sus instancias dentro de una transacción', async () => {
            itemMock.findFirst.mockResolvedValue(null); 
            itemMock.create.mockResolvedValue(mockCreatedItem); 
            
            // CORRECCIÓN #1: Aseguramos que la propiedad 'items' exista en el objeto literal retornado
            itemMock.findUnique.mockResolvedValue({ 
                ...mockCreatedItem, 
                items: [
                    { ...baseInstance, id: 'i1' }, 
                    { ...baseInstance, id: 'i2' }, 
                    { ...baseInstance, id: 'i3' }
                ] 
            } as MockedItem); // Casteo adicional para mayor seguridad

            // CORRECCIÓN #2: Retornamos un objeto de éxito, NO una implementación compleja de Promise
            itemInstanceMock.createMany.mockResolvedValue({ count: 3 }); 
    
            await createItemService(inputData as any);
    
            expect(transactionMock).toHaveBeenCalledTimes(1);
            expect(itemInstanceMock.createMany).toHaveBeenCalledTimes(1);
        });
    });

    // =================================================================================
    // updateItemService
    // =================================================================================
    describe('updateItemService', () => {
        // ... (variables)

        it('Debe arrojar un error si intenta eliminar instancias asignadas', async () => {
            const decreaseInput = { params: { id: MOCK_ITEM_ID }, body: { quantity: 1 } };
            const initialItem: MockedItem = { ...baseItem, quantity: 3 };

            itemMock.findUnique.mockResolvedValue(initialItem); 
            
            const mockInstances: MockedItemInstance[] = [{ ...baseInstance, officeId: null }];

            itemInstanceMock.findMany.mockResolvedValue(mockInstances); 

            await expect(updateItemService(decreaseInput as any))
                .rejects
                .toThrow(new AppError("No se pueden eliminar instancias porque algunas están asignadas a oficinas", 400));
        });
        
        it('Verificación de llamada a createMany (Sin mockImplementation)', async () => {
             const updateInput = { params: { id: MOCK_ITEM_ID }, body: { quantity: 5 } };
             const initialItem: MockedItem = { ...baseItem, quantity: 3 };
             const updatedItem: MockedItem = { ...baseItem, quantity: 5 };
             
             itemMock.findUnique.mockResolvedValue(initialItem); 
             itemMock.update.mockResolvedValue(updatedItem); 
             // Usamos mockResolvedValue para la creación de instancias (CORRECCIÓN #2)
             itemInstanceMock.createMany.mockResolvedValue({ count: 2 }); 

             await updateItemService(updateInput as any);

             // Acceso a los argumentos de la llamada para verificar el contenido (CORRECCIÓN #2 del error TS2571)
             const createManyCallArgs = itemInstanceMock.createMany.mock.calls[0][0] as { data: any[] };
             const createdInstances = createManyCallArgs.data;
             
             expect(createdInstances).toHaveLength(2);
        });
    });
});