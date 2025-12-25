jest.mock("../../../src/lib/prisma", () => require("../../../_mocks_/prisma"));

import { 
    createPatientService,
    updatePatientService,
    getAllPatientsPaginatedService,
    getPatientByIdService 
} from "../../../src/features/patients/service";

import prismaMock from "../../../_mocks_/prisma";

describe("createPatientService", () => {

  const mockInput = {
    firstName: "Ana",
    lastName: "Gomez",
    dni: "12345678",
    gender: "MALE" as "MALE" | "FEMALE" | "LGBTQ" | "NOT_SPECIFIED",
    birthdate: new Date().toISOString(),
    birthPlace: "Lima",
    educationLevel: "Superior",
    occupation: "Abogada",
    maritalStatus: "SINGLE" as "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED",
    occupationLocation: "Empresa X",
    phoneNumber: "912345678",
    address: "Calle Falsa 123",
    districtId: "district-uuid",
    psychologistId: "psych-uuid",
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should create a new patient and return it", async () => {
    const mockClinicalHistory = { id: "history-uuid" };
    const mockPatient = { id: "patient-uuid", ...mockInput };

    prismaMock.$transaction.mockImplementation(async (callback) => {
      return callback({
        clinicalHistory: {
          create: jest.fn().mockResolvedValue(mockClinicalHistory),
        },
        patient: {
          create: jest.fn().mockResolvedValue(mockPatient),
        },
      });
    });

    const result = await createPatientService(mockInput);

    expect(result).toEqual(mockPatient);
    expect(prismaMock.$transaction).toHaveBeenCalled();
  });
  /*
  it("should throw an error if patient with same DNI already exists", async () => {
    prismaMock.patient.findUnique.mockResolvedValue({ id: "existing-id" });

    await expect(createPatientService(mockInput)).rejects.toThrow("El paciente ya existe");

    expect(prismaMock.patient.findUnique).toHaveBeenCalledWith({
        where: { dni: mockInput.dni },
    });

    expect(prismaMock.$transaction).not.toHaveBeenCalled(); // No se debe intentar crear nada
  });
  */
});

describe("updatePatientService", () => {
  const patientId = "patient-uuid";
  const mockPatient = {
    id: patientId,
    firstName: "Ana",
    lastName: "Gomez",
    district: { name: "San Isidro" },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should update a patient and return it", async () => {
    prismaMock.patient.findUnique.mockResolvedValue({ id: patientId });
    prismaMock.patient.update.mockResolvedValue(mockPatient);

    const input = {
      params: { id: patientId },
      body: {
        firstName: "Ana",
        lastName: "Gomez",
        districtId: "district-uuid",
      },
    };

    const result = await updatePatientService(input);

    expect(result).toEqual(mockPatient);
    expect(prismaMock.patient.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: patientId } })
    );
  });

  it("should throw an error if patient does not exist", async () => {
    prismaMock.patient.findUnique.mockResolvedValue(null);

    await expect(
      updatePatientService({
        params: { id: patientId },
        body: { firstName: "Test" },
      })
    ).rejects.toThrow("Patient not found");
  });
});

describe("getAllPatientsPaginatedService", () => {
  const mockPatients = [
    { id: "1", firstName: "Ana", lastName: "Gomez" },
    { id: "2", firstName: "Luis", lastName: "Pérez" },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return paginated patients and count", async () => {
    prismaMock.patient.findMany.mockResolvedValue(mockPatients);
    prismaMock.patient.count.mockResolvedValue(2);

    const query = {
      search: "Ana",
      take: 10,
      page: 1,
    };

    const result = await getAllPatientsPaginatedService(query);

    expect(result).toEqual({ 
      patients: mockPatients,
      totalPages: 1,
      currentPage: 1,
    });
    expect(prismaMock.patient.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          dni: {
            startsWith: "Ana",
          },
        },
      })
    );
    expect(prismaMock.patient.count).toHaveBeenCalled();
  });
});

describe("getPatientByIdService", () => {
  const mockPatient = {
    id: "patient-uuid",
    firstName: "Ana",
    lastName: "Gomez",
    clinicalHistory: { id: "history-uuid" },
    district: { id: "district-uuid", name: "San Isidro" },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should return patient with clinical history and district", async () => {
    prismaMock.patient.findUnique.mockResolvedValue(mockPatient);

    const result = await getPatientByIdService({ id: "patient-uuid" });

    expect(result).toEqual(mockPatient);
    expect(prismaMock.patient.findUnique).toHaveBeenCalledWith({
      where: { id: "patient-uuid" },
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
                    name: true
                  }
                }
              }
            }
          }
        }
      }
    });
  });

  it("should throw error if patient not found", async () => {
    prismaMock.patient.findUnique.mockResolvedValue(null);

    await expect(
      getPatientByIdService({id: "non-existent-id"})
    ).rejects.toThrow("Patient not found");
  });
});