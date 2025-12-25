// src/features/locations/tests/locations.service.test.ts

// ✅ Mock antes de cualquier import
jest.mock('../../../src/lib/prisma', () =>
  require('../../../_mocks_/prisma')
);

// ✅ Ahora importas los services
import {
  getAllLocationsService,
  getLocationByIdService,
} from '../../../src/features/locations/service';

import prismaMock from '../../../_mocks_/prisma';
import { AppError } from '../../../src/common/utils';

describe('Locations Service', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getAllLocationsService', () => {
    it('should return paginated locations with total pages', async () => {
      const mockLocations = [
        { id: '1', name: 'Sede Lima', isActive: true, address: 'Av. Lima', districtId: 'd1', district: { name: 'Miraflores' } },
        { id: '2', name: 'Sede Cusco', isActive: true, address: 'Av. Cusco', districtId: 'd2', district: { name: 'Wanchaq' } },
      ];

      prismaMock.location.findMany.mockResolvedValue(mockLocations);
      prismaMock.location.count.mockResolvedValue(10);

      const input = { page: 1, take: 2 };
      const result = await getAllLocationsService(input);

      expect(prismaMock.location.findMany).toHaveBeenCalledWith({
        take: 2,
        skip: 0,
        orderBy: { name: 'asc' },
        include: { district: { select: { name: true } } },
      });

      expect(prismaMock.location.count).toHaveBeenCalled();
      expect(result).toEqual({
        currentPage: 1,
        totalPages: 5,
        locations: mockLocations,
      });
    });
  });

  describe('getLocationByIdService', () => {
    it('should return a location by ID', async () => {
      const mockLocation = {
        id: '1',
        name: 'Sede Arequipa',
        isActive: true,
        address: 'Av. Arequipa',
        districtId: 'd1',
        district: {
          id: 'd1',
          name: 'Cercado',
          province: {
            id: 'p1',
            name: 'Arequipa',
            region: {
              id: 'r1',
              name: 'Arequipa',
            },
          },
        },
      };

      prismaMock.location.findUnique.mockResolvedValue(mockLocation);

      const result = await getLocationByIdService('1');

      expect(prismaMock.location.findUnique).toHaveBeenCalledWith({
        where: { id: '1' },
        include: {
          district: {
            select: {
              id: true,
              name: true,
              province: {
                select: {
                  id: true,
                  name: true,
                  region: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      expect(result).toEqual(mockLocation);
    });

    it('should throw AppError if location not found', async () => {
      prismaMock.location.findUnique.mockResolvedValue(null);

      await expect(getLocationByIdService('not-found')).rejects.toThrow(AppError);
      await expect(getLocationByIdService('not-found')).rejects.toThrow('Sede no encontrada');
    });
  });
});