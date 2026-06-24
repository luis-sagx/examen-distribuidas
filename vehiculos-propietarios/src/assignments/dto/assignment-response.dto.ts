import { ApiProperty } from '@nestjs/swagger';
import { AssignmentStatus } from '../enums/assignment-status.enum';

export class AssignmentResponseDto {
  @ApiProperty({ description: 'ID del propietario' })
  userId!: string;

  @ApiProperty({ description: 'ID del vehículo' })
  vehicleId!: string;

  @ApiProperty({ enum: AssignmentStatus, description: 'Estado de la asignación' })
  status!: AssignmentStatus;

  @ApiProperty({ nullable: true, description: 'Notas de la asignación' })
  notes!: string | null;

  @ApiProperty({ description: 'Fecha de creación de la asignación' })
  createdAt!: Date;

  @ApiProperty({ description: 'Fecha de la última modificación' })
  updatedAt!: Date;
}
