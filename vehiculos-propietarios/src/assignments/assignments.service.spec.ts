import {
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AssignmentsService } from './assignments.service';
import { AssignmentAuditLog } from './entities/assignment-audit-log.entity';
import { VehicleAssignment } from './entities/vehicle-assignment.entity';
import { AssignmentStatus } from './enums/assignment-status.enum';
import { UsersClientService } from './external/users-client.service';
import { VehiclesClientService } from './external/vehicles-client.service';

describe('AssignmentsService', () => {
  let service: AssignmentsService;
  let assignmentRepository: Repository<VehicleAssignment>;
  let auditRepository: Repository<AssignmentAuditLog>;
  let usersClientService: jest.Mocked<UsersClientService>;
  let vehiclesClientService: jest.Mocked<VehiclesClientService>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  const fakeManager = {
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssignmentsService,
        {
          provide: getRepositoryToken(VehicleAssignment),
          useValue: { find: jest.fn(), findOne: jest.fn(), save: jest.fn() },
        },
        {
          provide: getRepositoryToken(AssignmentAuditLog),
          useValue: { find: jest.fn() },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn(
              async (cb: (manager: typeof fakeManager) => unknown) =>
                cb(fakeManager),
            ),
          },
        },
        {
          provide: UsersClientService,
          useValue: { findUserById: jest.fn() },
        },
        {
          provide: VehiclesClientService,
          useValue: { findVehicleById: jest.fn() },
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<AssignmentsService>(AssignmentsService);
    assignmentRepository = module.get(getRepositoryToken(VehicleAssignment));
    auditRepository = module.get(getRepositoryToken(AssignmentAuditLog));
    usersClientService = module.get(UsersClientService);
    vehiclesClientService = module.get(VehiclesClientService);
    eventEmitter = module.get(EventEmitter2);
    fakeManager.findOne.mockReset();
    fakeManager.save.mockReset();
    fakeManager.create.mockImplementation((_: unknown, entity: unknown) => entity);
  });

  it('creates a new assignment', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    fakeManager.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    fakeManager.save.mockImplementation(async (_entity, data) => data);

    const result = await service.createAssignments({
      userId: 'user-1',
      vehicleIds: ['vehicle-1'],
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
    });
    expect(eventEmitter.emit).toHaveBeenCalled();
  });

  it('reactivates an inactive assignment', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    fakeManager.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.INACTIVE,
        notes: null,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
      });
    fakeManager.save.mockImplementation(async (_entity, data) => data);

    const result = await service.createAssignments({
      userId: 'user-1',
      vehicleIds: ['vehicle-1'],
    });

    expect(result[0].status).toBe(AssignmentStatus.ACTIVE);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'assignment.created',
      expect.objectContaining({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
      }),
    );
  });

  it('fails when the owner does not exist', async () => {
    usersClientService.findUserById.mockResolvedValue(null);
    await expect(
      service.createAssignments({ userId: 'missing', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails when the owner is inactive', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: false,
    });

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(vehiclesClientService.findVehicleById).not.toHaveBeenCalled();
  });

  it('fails when the vehicle service is unavailable', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockRejectedValue(
      new ServiceUnavailableException(),
    );
    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('fails when the vehicle is already assigned', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    fakeManager.findOne.mockResolvedValue({
      userId: 'other-user',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('fails when the vehicle is inactive', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: false,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(fakeManager.findOne).not.toHaveBeenCalled();
  });

  it('fails when a vehicle does not exist', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue(null);

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates assignments for a batch of several vehicles', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockImplementation(
      async (vehicleId: string) => ({
        id: vehicleId,
        plate: 'ABC-1234',
        active: true,
        tipo: 'car',
        clasification: 'ELECTRIC',
      }),
    );
    fakeManager.findOne.mockResolvedValue(null);
    fakeManager.save.mockImplementation(async (_entity, data) => data);

    const result = await service.createAssignments({
      userId: 'user-1',
      vehicleIds: ['vehicle-1', 'vehicle-2'],
    });

    expect(result).toHaveLength(2);
    expect(result.map((r) => r.vehicleId)).toEqual(['vehicle-1', 'vehicle-2']);
    expect(eventEmitter.emit).toHaveBeenCalledTimes(2);
  });

  it('aborts the whole batch when one vehicle in it fails validation', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockImplementation(
      async (vehicleId: string) =>
        vehicleId === 'vehicle-2'
          ? null
          : {
              id: vehicleId,
              plate: 'ABC-1234',
              active: true,
              tipo: 'car',
              clasification: 'ELECTRIC',
            },
    );

    await expect(
      service.createAssignments({
        userId: 'user-1',
        vehicleIds: ['vehicle-1', 'vehicle-2'],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(fakeManager.save).not.toHaveBeenCalled();
  });

  it('updates the notes of an active assignment', async () => {
    const existing = {
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: 'old notes',
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    };
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(existing);
    jest
      .spyOn(assignmentRepository, 'save')
      .mockImplementation(async (entity) => entity as VehicleAssignment);

    const result = await service.updateAssignment('user-1', 'vehicle-1', {
      notes: 'new notes',
    });

    expect(result.notes).toBe('new notes');
    expect(eventEmitter.emit).toHaveBeenCalled();
  });

  it('keeps existing notes when dto.notes is omitted', async () => {
    const existing = {
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: 'keep me',
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    };
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(existing);
    jest
      .spyOn(assignmentRepository, 'save')
      .mockImplementation(async (entity) => entity as VehicleAssignment);

    const result = await service.updateAssignment('user-1', 'vehicle-1', {});
    expect(result.notes).toBe('keep me');
  });

  it('fails to update when the assignment does not exist', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(null);

    await expect(
      service.updateAssignment('user-1', 'vehicle-1', { notes: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails to update an inactive assignment', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.INACTIVE,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.updateAssignment('user-1', 'vehicle-1', { notes: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes (deactivates) an active assignment', async () => {
    const existing = {
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    };
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(existing);
    jest
      .spyOn(assignmentRepository, 'save')
      .mockImplementation(async (entity) => entity as VehicleAssignment);

    const result = await service.deleteAssignment('user-1', 'vehicle-1');

    expect(result.status).toBe(AssignmentStatus.INACTIVE);
    expect(eventEmitter.emit).toHaveBeenCalled();
  });

  it('fails to delete when the assignment does not exist', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(null);

    await expect(
      service.deleteAssignment('user-1', 'vehicle-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('fails to delete an already inactive assignment', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.INACTIVE,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.deleteAssignment('user-1', 'vehicle-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns enriched fleet data', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
    ]);
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });

    await expect(service.getFleetByOwner('user-1')).resolves.toEqual([
      {
        vehicleId: 'vehicle-1',
        tipo: 'car',
        clasification: 'ELECTRIC',
        assignedAt: new Date('2026-02-01'),
      },
    ]);
  });

  it('excludes vehicles that cannot be fetched from the fleet, without failing the whole query', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
      {
        userId: 'user-1',
        vehicleId: 'vehicle-2',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-02'),
        updatedAt: new Date('2026-02-02'),
      },
    ]);
    vehiclesClientService.findVehicleById.mockImplementation(
      async (vehicleId: string) => {
        if (vehicleId === 'vehicle-2') {
          throw new ServiceUnavailableException();
        }
        return {
          id: vehicleId,
          plate: 'ABC-1234',
          active: true,
          tipo: 'car',
          clasification: 'ELECTRIC',
        };
      },
    );

    const result = await service.getFleetByOwner('user-1');

    expect(result).toEqual([
      {
        vehicleId: 'vehicle-1',
        tipo: 'car',
        clasification: 'ELECTRIC',
        assignedAt: new Date('2026-02-01'),
      },
    ]);
  });

  it('throws ConflictException when the same user-vehicle pair already has an ACTIVE assignment', async () => {
    usersClientService.findUserById.mockResolvedValue({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
    vehiclesClientService.findVehicleById.mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    fakeManager.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('skips vehicles that return null in getFleetByOwner without failing the query', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
    ]);
    vehiclesClientService.findVehicleById.mockResolvedValue(null);

    await expect(service.getFleetByOwner('user-1')).resolves.toEqual([]);
  });

  it('warns and skips when vehicle enrichment throws a non-Error value', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
    ]);
    vehiclesClientService.findVehicleById.mockRejectedValue('unexpected string');

    await expect(service.getFleetByOwner('user-1')).resolves.toEqual([]);
  });

  it('returns the audit trail ordered by timestamp', async () => {
    const logs = [
      {
        id: 'log-1',
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        timestamp: new Date(),
      },
    ] as AssignmentAuditLog[];
    jest.spyOn(auditRepository, 'find').mockResolvedValue(logs);
    await expect(service.getAuditTrail('user-1', 'vehicle-1')).resolves.toBe(
      logs,
    );
  });

  it('returns all audit logs ordered by timestamp', async () => {
    const logs = [
      {
        id: 'log-2',
        userId: 'user-1',
        vehicleId: 'vehicle-2',
        timestamp: new Date(),
      },
    ] as AssignmentAuditLog[];
    jest.spyOn(auditRepository, 'find').mockResolvedValue(logs);
    await expect(service.getAllAuditTrail()).resolves.toBe(logs);
    expect(auditRepository.find).toHaveBeenCalledWith({
      order: { timestamp: 'DESC' },
    });
  });
});
