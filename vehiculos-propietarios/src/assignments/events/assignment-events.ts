export const ASSIGNMENT_CREATED_EVENT = 'assignment.created';
export const ASSIGNMENT_UPDATED_EVENT = 'assignment.updated';
export const ASSIGNMENT_DELETED_EVENT = 'assignment.deleted';

export class AssignmentCreatedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly newData: Record<string, unknown>,
  ) {}
}

export class AssignmentUpdatedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly previousData: Record<string, unknown>,
    public readonly newData: Record<string, unknown>,
  ) {}
}

export class AssignmentDeletedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly previousData: Record<string, unknown>,
  ) {}
}
