import { validate } from 'class-validator';
import { AssignmentResponseDto } from './assignment-response.dto';
import { AuditLogResponseDto } from './audit-log-response.dto';
import { CreateAssignmentDto } from './create-assignment.dto';
import { FleetItemResponseDto } from './fleet-item-response.dto';
import { UpdateAssignmentDto } from './update-assignment.dto';
import { AssignmentStatus } from '../enums/assignment-status.enum';

describe('DTOs', () => {
  describe('AssignmentResponseDto', () => {
    it('can be instantiated', () => {
      const dto = new AssignmentResponseDto();
      expect(dto).toBeDefined();
    });
  });

  describe('AuditLogResponseDto', () => {
    it('can be instantiated', () => {
      const dto = new AuditLogResponseDto();
      expect(dto).toBeDefined();
    });
  });

  describe('FleetItemResponseDto', () => {
    it('can be instantiated', () => {
      const dto = new FleetItemResponseDto();
      expect(dto).toBeDefined();
    });
  });

  describe('CreateAssignmentDto', () => {
    it('passes validation with valid data', async () => {
      const dto = Object.assign(new CreateAssignmentDto(), {
        userId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        vehicleIds: [
          '8f14e45f-ceea-4ce4-9d3f-2dca3d6c8e1e',
          '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
        ],
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('fails when userId is missing', async () => {
      const dto = Object.assign(new CreateAssignmentDto(), {
        vehicleIds: ['vehicle-1'],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'userId')).toBe(true);
    });

    it('fails when vehicleIds is empty', async () => {
      const dto = Object.assign(new CreateAssignmentDto(), {
        userId: 'user-1',
        vehicleIds: [],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'vehicleIds')).toBe(true);
    });

    it('fails when vehicleIds contains duplicates', async () => {
      const dto = Object.assign(new CreateAssignmentDto(), {
        userId: 'user-1',
        vehicleIds: ['vehicle-1', 'vehicle-1'],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'vehicleIds')).toBe(true);
    });

    it('fails when vehicleIds contains non-strings', async () => {
      const dto = Object.assign(new CreateAssignmentDto(), {
        userId: 'user-1',
        vehicleIds: [123],
      });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'vehicleIds')).toBe(true);
    });
  });

  describe('UpdateAssignmentDto', () => {
    it('passes validation with a valid notes string', async () => {
      const dto = Object.assign(new UpdateAssignmentDto(), { notes: 'some note' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('passes validation when notes is omitted', async () => {
      const dto = new UpdateAssignmentDto();
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('fails when notes exceeds 255 characters', async () => {
      const dto = Object.assign(new UpdateAssignmentDto(), { notes: 'a'.repeat(256) });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'notes')).toBe(true);
    });

    it('fails when notes is not a string', async () => {
      const dto = Object.assign(new UpdateAssignmentDto(), { notes: 123 });
      const errors = await validate(dto);
      expect(errors.some((e) => e.property === 'notes')).toBe(true);
    });
  });
});
