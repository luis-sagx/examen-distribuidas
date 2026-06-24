import { Test, TestingModule } from '@nestjs/testing';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

describe('AssignmentsController', () => {
  let controller: AssignmentsController;
  let service: jest.Mocked<AssignmentsService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AssignmentsController],
      providers: [
        {
          provide: AssignmentsService,
          useValue: {
            createAssignments: jest.fn(),
            updateAssignment: jest.fn(),
            deleteAssignment: jest.fn(),
            getFleetByOwner: jest.fn(),
            getAllAuditTrail: jest.fn(),
            getAuditTrail: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AssignmentsController>(AssignmentsController);
    service = module.get(AssignmentsService);
  });

  it('delegates create', async () => {
    const dto = { userId: 'user-1', vehicleIds: ['vehicle-1'] };
    await controller.create(dto);
    expect(service.createAssignments).toHaveBeenCalledWith(dto);
  });

  it('delegates getFleet', async () => {
    await controller.getFleet('user-1');
    expect(service.getFleetByOwner).toHaveBeenCalledWith('user-1');
  });

  it('delegates getAllAudit', async () => {
    await controller.getAllAudit();
    expect(service.getAllAuditTrail).toHaveBeenCalled();
  });

  it('delegates update', async () => {
    const dto = { notes: 'updated notes' };
    await controller.update('user-1', 'vehicle-1', dto);
    expect(service.updateAssignment).toHaveBeenCalledWith(
      'user-1',
      'vehicle-1',
      dto,
    );
  });

  it('delegates remove', async () => {
    await controller.remove('user-1', 'vehicle-1');
    expect(service.deleteAssignment).toHaveBeenCalledWith('user-1', 'vehicle-1');
  });

  it('delegates getAudit', async () => {
    await controller.getAudit('user-1', 'vehicle-1');
    expect(service.getAuditTrail).toHaveBeenCalledWith('user-1', 'vehicle-1');
  });
});
