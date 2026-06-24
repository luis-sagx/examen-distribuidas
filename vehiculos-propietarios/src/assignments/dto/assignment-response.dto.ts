import { AssignmentStatus } from '../enums/assignment-status.enum';

export class AssignmentResponseDto {
  userId!: string;
  vehicleId!: string;
  status!: AssignmentStatus;
  notes!: string | null;
  createdAt!: Date;
  updatedAt!: Date;
}
