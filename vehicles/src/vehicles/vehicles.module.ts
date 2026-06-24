import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Car } from './entities/car.entity';
import { Motorcycle } from './entities/motorcycle.entity';
import { PickupTruck } from './entities/pickupTrucks.entity';
import { Vehicle } from './entities/vehicle.entity';
import { VehiclesService } from './vehicles.service';
import { VehiclesController } from './vehicles.controller';
import { AssignmentsClientService } from './external/assignments-client.service';

@Module({
  imports: [TypeOrmModule.forFeature([Vehicle, Car, Motorcycle, PickupTruck])],
  controllers: [VehiclesController],
  providers: [VehiclesService, AssignmentsClientService],
  exports: [VehiclesService],
})
export class VehiclesModule {}
