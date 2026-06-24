import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssignmentAuditLog } from '../entities/assignment-audit-log.entity';
import { AuditAction } from '../enums/audit-action.enum';
import {
  AssignmentCreatedEvent,
  AssignmentDeletedEvent,
  AssignmentUpdatedEvent,
} from '../events/assignment-events';
import { AuditListener } from './audit.listener';

describe('AuditListener', () => {
  let listener: AuditListener;
  let repository: Repository<AssignmentAuditLog>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditListener,
        {
          provide: getRepositoryToken(AssignmentAuditLog),
          useValue: { save: jest.fn() },
        },
      ],
    }).compile();

    listener = module.get<AuditListener>(AuditListener);
    repository = module.get<Repository<AssignmentAuditLog>>(
      getRepositoryToken(AssignmentAuditLog),
    );
  });

  it('persists a CREACION log', async () => {
    await listener.handleCreated(
      new AssignmentCreatedEvent('user-1', 'vehicle-1', { status: 'ACTIVE' }),
    );

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        action: AuditAction.CREACION,
        previousData: null,
        newData: { status: 'ACTIVE' },
      }),
    );
  });

  it('persists a MODIFICACION log', async () => {
    await listener.handleUpdated(
      new AssignmentUpdatedEvent(
        'user-1',
        'vehicle-1',
        { status: 'INACTIVE' },
        { status: 'ACTIVE' },
      ),
    );

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.MODIFICACION,
      }),
    );
  });

  it('persists an ELIMINACION log', async () => {
    await listener.handleDeleted(
      new AssignmentDeletedEvent('user-1', 'vehicle-1', { status: 'ACTIVE' }),
    );

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        action: AuditAction.ELIMINACION,
        newData: null,
      }),
    );
  });

  it('does not propagate errors when repository.save throws', async () => {
    jest.spyOn(repository, 'save').mockRejectedValue(new Error('DB unavailable'));

    await expect(
      listener.handleCreated(
        new AssignmentCreatedEvent('user-1', 'vehicle-1', { status: 'ACTIVE' }),
      ),
    ).resolves.toBeUndefined();
  });

  it('does not propagate when repository.save rejects with a non-Error value', async () => {
    jest.spyOn(repository, 'save').mockRejectedValue('plain string rejection');

    await expect(
      listener.handleCreated(
        new AssignmentCreatedEvent('user-1', 'vehicle-1', { status: 'ACTIVE' }),
      ),
    ).resolves.toBeUndefined();
  });
});
