import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateAssignmentDto } from './create-assignment.dto';

describe('CreateAssignmentDto', () => {
  it('rejects a blank userId', async () => {
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: '   ',
      vehicleIds: ['vehicle-1'],
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'userId')).toBe(true);
  });

  it('rejects blank vehicleIds items', async () => {
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: 'user-1',
      vehicleIds: ['   '],
    });

    const errors = await validate(dto);
    const vehicleIdsError = errors.find((error) => error.property === 'vehicleIds');

    expect(vehicleIdsError).toBeDefined();
    expect(vehicleIdsError?.constraints).toHaveProperty(
      'isNotEmpty',
      'vehicleId no puede estar vacío',
    );
  });

  it('rejects an empty vehicleIds array with a clear message', async () => {
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: 'user-1',
      vehicleIds: [],
    });

    const errors = await validate(dto);
    const vehicleIdsError = errors.find((error) => error.property === 'vehicleIds');

    expect(vehicleIdsError).toBeDefined();
    expect(vehicleIdsError?.constraints).toHaveProperty(
      'arrayMinSize',
      'Debe enviar al menos un vehicleId en vehicleIds',
    );
  });

  it('accepts values with surrounding spaces after trimming', async () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const vehicleId = '8f14e45f-ceea-4ce4-9d3f-2dca3d6c8e1e';
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: `  ${userId}  `,
      vehicleIds: [`  ${vehicleId}  `],
    });

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
    expect(dto.userId).toBe(userId);
    expect(dto.vehicleIds).toEqual([vehicleId]);
  });

  it('rejects a userId that is not a valid UUID', async () => {
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: 'not-a-uuid',
      vehicleIds: ['8f14e45f-ceea-4ce4-9d3f-2dca3d6c8e1e'],
    });

    const errors = await validate(dto);
    const userIdError = errors.find((error) => error.property === 'userId');

    expect(userIdError).toBeDefined();
    expect(userIdError?.constraints).toHaveProperty('isUuid');
  });

  it('rejects vehicleIds entries that are not valid UUIDs', async () => {
    const dto = plainToInstance(CreateAssignmentDto, {
      userId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      vehicleIds: ['not-a-uuid'],
    });

    const errors = await validate(dto);
    const vehicleIdsError = errors.find((error) => error.property === 'vehicleIds');

    expect(vehicleIdsError).toBeDefined();
    expect(vehicleIdsError?.constraints).toHaveProperty('isUuid');
  });
});
