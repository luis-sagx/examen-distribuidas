import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AssignmentsService } from './assignments.service';
import { AssignmentResponseDto } from './dto/assignment-response.dto';
import { AuditLogResponseDto } from './dto/audit-log-response.dto';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { FleetItemResponseDto } from './dto/fleet-item-response.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

@ApiTags('Asignaciones')
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Post()
  @ApiOperation({
    summary: 'Asigna o reactiva uno o varios vehículos a un propietario (RF1)',
  })
  @ApiCreatedResponse({
    description: 'Asignaciones creadas o reactivadas',
    type: AssignmentResponseDto,
    isArray: true,
  })
  @ApiNotFoundResponse({ description: 'Propietario o vehículo no encontrado' })
  @ApiConflictResponse({
    description: 'Vehículo inactivo o ya asignado a otro propietario activo',
  })
  create(@Body() dto: CreateAssignmentDto) {
    return this.assignmentsService.createAssignments(dto);
  }

  @Patch(':userId/:vehicleId')
  @ApiOperation({ summary: 'Modifica las notas de una asignación activa' })
  @ApiParam({ name: 'userId', description: 'ID del propietario' })
  @ApiParam({ name: 'vehicleId', description: 'ID del vehículo' })
  @ApiOkResponse({ description: 'Asignación actualizada', type: AssignmentResponseDto })
  @ApiNotFoundResponse({ description: 'La asignación no existe' })
  @ApiConflictResponse({ description: 'La asignación está inactiva' })
  update(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: UpdateAssignmentDto,
  ) {
    return this.assignmentsService.updateAssignment(userId, vehicleId, dto);
  }

  @Delete(':userId/:vehicleId')
  @ApiOperation({ summary: 'Elimina (soft delete) una asignación activa' })
  @ApiParam({ name: 'userId', description: 'ID del propietario' })
  @ApiParam({ name: 'vehicleId', description: 'ID del vehículo' })
  @ApiOkResponse({ description: 'Asignación desactivada', type: AssignmentResponseDto })
  @ApiNotFoundResponse({ description: 'La asignación no existe' })
  @ApiConflictResponse({ description: 'La asignación ya está inactiva' })
  remove(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
  ) {
    return this.assignmentsService.deleteAssignment(userId, vehicleId);
  }

  @Get('owner/:userId')
  @ApiOperation({
    summary: 'Consulta la flota activa de un propietario, agregando datos de vehicles (RF3)',
  })
  @ApiParam({ name: 'userId', description: 'ID del propietario' })
  @ApiOkResponse({
    description: 'Vehículos asignados activos del propietario',
    type: FleetItemResponseDto,
    isArray: true,
  })
  getFleet(@Param('userId') userId: string) {
    return this.assignmentsService.getFleetByOwner(userId);
  }

  @Get('vehicle/:vehicleId/has-active')
  @ApiOperation({ summary: 'Verifica si un vehículo tiene alguna asignación activa' })
  @ApiParam({ name: 'vehicleId', description: 'ID del vehículo' })
  @ApiOkResponse({ description: '{ hasActive: boolean }' })
  async vehicleHasActive(@Param('vehicleId') vehicleId: string) {
    const hasActive = await this.assignmentsService.hasActiveAssignmentForVehicle(vehicleId);
    return { hasActive };
  }

  @Get('user/:userId/has-active')
  @ApiOperation({ summary: 'Verifica si un usuario tiene alguna asignación activa' })
  @ApiParam({ name: 'userId', description: 'ID del usuario' })
  @ApiOkResponse({ description: '{ hasActive: boolean }' })
  async userHasActive(@Param('userId') userId: string) {
    const hasActive = await this.assignmentsService.hasActiveAssignmentForUser(userId);
    return { hasActive };
  }

  @Get('audit')
  @ApiOperation({ summary: 'Lista el historial completo de auditoría (RF2)' })
  @ApiOkResponse({
    description: 'Historial de auditoría de todas las asignaciones',
    type: AuditLogResponseDto,
    isArray: true,
  })
  getAllAudit() {
    return this.assignmentsService.getAllAuditTrail();
  }

  @Get(':userId/:vehicleId/audit')
  @ApiOperation({
    summary: 'Lista el historial de auditoría de una asignación puntual (RF2)',
  })
  @ApiParam({ name: 'userId', description: 'ID del propietario' })
  @ApiParam({ name: 'vehicleId', description: 'ID del vehículo' })
  @ApiOkResponse({
    description: 'Historial de auditoría para la clave compuesta',
    type: AuditLogResponseDto,
    isArray: true,
  })
  getAudit(
    @Param('userId') userId: string,
    @Param('vehicleId') vehicleId: string,
  ) {
    return this.assignmentsService.getAuditTrail(userId, vehicleId);
  }
}
