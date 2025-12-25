jest.mock("../../../src/lib/prisma", () => require("../../../_mocks_/prisma"));

import { createLocationService, updateLocationService } from  '../../../src/features/locations/service';
import prismaMock from "../../../_mocks_/prisma";
import { AppError } from "../../../src/common/utils";


describe("Location Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createLocationService", () => {
    const input = {
      name: "Sede Central",
      address: "Av. Principal 123",
      districtId: "district-uuid",
    };

    it("debe crear una nueva sede si no existe duplicado", async () => {
      (prismaMock.location.findFirst as jest.Mock).mockResolvedValue(null);
      (prismaMock.location.create as jest.Mock).mockResolvedValue({ id: "location-id", ...input });

      const result = await createLocationService(input);

      expect(prismaMock.location.findFirst).toHaveBeenCalledWith({
        where: { name: input.name, address: input.address },
      });
      expect(prismaMock.location.create).toHaveBeenCalledWith({
        data: input,
      });
      expect(result).toEqual({ id: "location-id", ...input });
    });

    it("debe lanzar error si la sede ya existe", async () => {
      (prismaMock.location.findFirst as jest.Mock).mockResolvedValue({ id: "location-id" });

      await expect(createLocationService(input)).rejects.toThrow(AppError);
      await expect(createLocationService(input)).rejects.toMatchObject({
        message: "Ya existe una sede con el mismo nombre y dirección",
        statusCode: 400,
      });

      expect(prismaMock.location.create).not.toHaveBeenCalled();
    });
  });

  describe("updateLocationService", () => {
    const input = {
      params: {
        id: "location-id",
      },
      body: {
        name: "Sede Actualizada",
        address: "Nueva dirección 456",
        isActive: true,
      },
    };

    it("debe actualizar una sede existente", async () => {
      (prismaMock.location.findUnique as jest.Mock).mockResolvedValue({ id: input.params.id });
      (prismaMock.location.update as jest.Mock).mockResolvedValue({
        id: input.params.id,
        ...input.body,
      });

      const result = await updateLocationService(input);

      expect(prismaMock.location.findUnique).toHaveBeenCalledWith({
        where: { id: input.params.id },
      });
      expect(prismaMock.location.update).toHaveBeenCalledWith({
        where: { id: input.params.id },
        data: input.body,
      });

      expect(result).toEqual({
        id: input.params.id,
        ...input.body,
      });
    });

    it("debe lanzar error si la sede no existe", async () => {
      (prismaMock.location.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(updateLocationService(input)).rejects.toThrow(AppError);
      await expect(updateLocationService(input)).rejects.toMatchObject({
        message: "Sede no encontrada",
        statusCode: 404,
      });

      expect(prismaMock.location.update).not.toHaveBeenCalled();
    });
  });
});
