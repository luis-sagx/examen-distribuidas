import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateAssignmentDto {
  @ApiPropertyOptional({
    description: 'Notas sobre la asignación',
    maxLength: 255,
    example: 'Vehículo asignado temporalmente para reparto',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}
