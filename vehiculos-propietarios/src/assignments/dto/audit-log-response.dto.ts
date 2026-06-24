import { ApiProperty } from '@nestjs/swagger';
import { AuditAction } from '../enums/audit-action.enum';

export class AuditLogResponseDto {
  @ApiProperty({ description: 'ID del evento de auditoría' })
  id!: string;

  @ApiProperty({ description: 'ID del propietario afectado' })
  userId!: string;

  @ApiProperty({ description: 'ID del vehículo afectado' })
  vehicleId!: string;

  @ApiProperty({ enum: AuditAction, description: 'Tipo de acción registrada' })
  action!: AuditAction;

  @ApiProperty({ description: 'Fecha y hora exacta del evento, con zona horaria' })
  timestamp!: Date;

  @ApiProperty({ nullable: true, description: 'Datos previos al cambio (null en CREACION)' })
  previousData!: Record<string, unknown> | null;

  @ApiProperty({ nullable: true, description: 'Datos nuevos tras el cambio (null en ELIMINACION)' })
  newData!: Record<string, unknown> | null;
}
