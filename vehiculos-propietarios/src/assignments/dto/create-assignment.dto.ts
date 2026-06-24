import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateAssignmentDto {
  @ApiProperty({
    description: 'ID del propietario (usuario) al que se asignarán los vehículos',
    example: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'userId debe ser una cadena de texto' })
  @IsNotEmpty({ message: 'userId no puede estar vacío' })
  @IsUUID(undefined, { message: 'userId debe ser un UUID válido' })
  userId!: string;

  @ApiProperty({
    description: 'IDs de los vehículos a asociar al propietario',
    type: [String],
    example: ['8f14e45f-ceea-4ce4-9d3f-2dca3d6c8e1e'],
  })
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((item) => (typeof item === 'string' ? item.trim() : item))
      : value,
  )
  @IsArray({ message: 'vehicleIds debe ser un arreglo de IDs de vehículos' })
  @ArrayMinSize(1, {
    message: 'Debe enviar al menos un vehicleId en vehicleIds',
  })
  @ArrayUnique()
  @IsString({
    each: true,
    message: 'Cada vehicleId debe ser una cadena de texto',
  })
  @IsNotEmpty({
    each: true,
    message: 'vehicleId no puede estar vacío',
  })
  @IsUUID(undefined, {
    each: true,
    message: 'Cada vehicleId debe ser un UUID válido',
  })
  vehicleIds!: string[];
}
