import { jest } from '@jest/globals';

// 1. Declaramos y exportamos las funciones mockeadas
export const validateEntityExists = jest.fn() as jest.Mock<(...args: any[]) => Promise<void>>;
export const buildWhereClause = jest.fn();

// 2. Mockeamos la implementación por defecto (Happy Path)
validateEntityExists.mockResolvedValue(undefined); 
buildWhereClause.mockReturnValue({});