import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { AssignmentsService } from './assignments.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Post()
  create(@Body() dto: CreateAssignmentDto) {
    return this.assignmentsService.createAssignments(dto);
  }

  @Patch(':userId/:vehicleId')
  update(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.assignmentsService.updateAssignment(userId, vehicleId, dto);
  }

  @Delete(':userId/:vehicleId')
  remove(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
  ) {
    return this.assignmentsService.deleteAssignment(userId, vehicleId);
  }

  @Get('owner/:userId')
  getFleet(@Param('userId') userId: string) {
    return this.assignmentsService.getFleetByOwner(userId);
  }

  @Get(':userId/:vehicleId/audit')
  getAudit(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
  ) {
    return this.assignmentsService.getAuditTrail(userId, vehicleId);
  }
}
