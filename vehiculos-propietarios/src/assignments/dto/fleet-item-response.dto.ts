import { ApiProperty } from '@nestjs/swagger';

export class FleetItemResponseDto {
  @ApiProperty({ description: 'ID del vehículo' })
  vehicleId!: string;

  @ApiProperty({ description: 'Tipo de vehículo (car, motocicleta, pickupTruck, etc.)' })
  tipo!: string;

  @ApiProperty({ description: 'Categoría de energía (ELECTRIC, HYBRID, GASOLINE, DIESEL)' })
  clasification!: string;

  @ApiProperty({ description: 'Fecha de la última asignación/reactivación' })
  assignedAt!: Date;
}
