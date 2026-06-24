import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';
import { AssignmentAuditLog } from './entities/assignment-audit-log.entity';
import { VehicleAssignment } from './entities/vehicle-assignment.entity';
import { UsersClientService } from './external/users-client.service';
import { VehiclesClientService } from './external/vehicles-client.service';
import { AuditListener } from './listeners/audit.listener';

@Module({
  imports: [TypeOrmModule.forFeature([VehicleAssignment, AssignmentAuditLog])],
  controllers: [AssignmentsController],
  providers: [
    AssignmentsService,
    UsersClientService,
    VehiclesClientService,
    AuditListener,
  ],
})
export class AssignmentsModule {}
