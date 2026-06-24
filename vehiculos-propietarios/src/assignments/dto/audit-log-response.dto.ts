import { AuditAction } from '../enums/audit-action.enum';

export class AuditLogResponseDto {
  id!: string;
  userId!: string;
  vehicleId!: string;
  action!: AuditAction;
  timestamp!: Date;
  previousData!: Record<string, unknown> | null;
  newData!: Record<string, unknown> | null;
}
