import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { FleetItemResponseDto } from './dto/fleet-item-response.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
import { AssignmentAuditLog } from './entities/assignment-audit-log.entity';
import { VehicleAssignment } from './entities/vehicle-assignment.entity';
import { AssignmentStatus } from './enums/assignment-status.enum';
import {
  ASSIGNMENT_CREATED_EVENT,
  ASSIGNMENT_DELETED_EVENT,
  ASSIGNMENT_UPDATED_EVENT,
  AssignmentCreatedEvent,
  AssignmentDeletedEvent,
  AssignmentUpdatedEvent,
} from './events/assignment-events';
import { UsersClientService } from './external/users-client.service';
import { VehiclesClientService } from './external/vehicles-client.service';

@Injectable()
export class AssignmentsService {
  private readonly logger = new Logger(AssignmentsService.name);

  constructor(
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepository: Repository<VehicleAssignment>,
    @InjectRepository(AssignmentAuditLog)
    private readonly auditRepository: Repository<AssignmentAuditLog>,
    private readonly dataSource: DataSource,
    private readonly usersClientService: UsersClientService,
    private readonly vehiclesClientService: VehiclesClientService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createAssignments(
    dto: CreateAssignmentDto,
  ): Promise<VehicleAssignment[]> {
    const owner = await this.usersClientService.findUserById(dto.userId);
    if (!owner) {
      throw new NotFoundException(
        `Propietario con id '${dto.userId}' no encontrado`,
      );
    }
    if (!owner.active) {
      throw new ConflictException(
        `El propietario '${dto.userId}' está inactivo y no puede recibir asignaciones`,
      );
    }

    const validatedVehicles = new Map<string, { active: boolean }>();
    for (const vehicleId of dto.vehicleIds) {
      const vehicle = await this.vehiclesClientService.findVehicleById(vehicleId);
      if (!vehicle) {
        throw new NotFoundException(`Vehículo con id '${vehicleId}' no encontrado`);
      }
      if (!vehicle.active) {
        throw new ConflictException(
          `El vehículo '${vehicleId}' está inactivo y no puede asignarse`,
        );
      }
      validatedVehicles.set(vehicleId, { active: vehicle.active });
    }

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const results: VehicleAssignment[] = [];

      for (const vehicleId of dto.vehicleIds) {
        validatedVehicles.get(vehicleId);

        const activeAssignment = await manager.findOne(VehicleAssignment, {
          where: { vehicleId, status: AssignmentStatus.ACTIVE },
        });
        if (activeAssignment) {
          throw new ConflictException(
            `El vehículo '${vehicleId}' ya está asignado a un propietario activo`,
          );
        }

        const existing = await manager.findOne(VehicleAssignment, {
          where: { userId: dto.userId, vehicleId },
        });

        if (existing) {
          if (existing.status === AssignmentStatus.ACTIVE) {
            throw new ConflictException(
              `El vehículo '${vehicleId}' ya está asignado a un propietario activo`,
            );
          }

          existing.status = AssignmentStatus.ACTIVE;
          existing.updatedAt = new Date();
          const saved = await manager.save(VehicleAssignment, existing);
          this.eventEmitter.emit(
            ASSIGNMENT_CREATED_EVENT,
            new AssignmentCreatedEvent(dto.userId, vehicleId, this.toPlain(saved)),
          );
          results.push(saved);
          continue;
        }

        const now = new Date();
        const created = manager.create(VehicleAssignment, {
          userId: dto.userId,
          vehicleId,
          status: AssignmentStatus.ACTIVE,
          notes: null,
          createdAt: now,
          updatedAt: now,
        });
        const saved = await manager.save(VehicleAssignment, created);
        this.eventEmitter.emit(
          ASSIGNMENT_CREATED_EVENT,
          new AssignmentCreatedEvent(dto.userId, vehicleId, this.toPlain(saved)),
        );
        results.push(saved);
      }

      return results;
    });
  }

  async updateAssignment(
    userId: string,
    vehicleId: string,
    dto: UpdateAssignmentDto,
  ): Promise<VehicleAssignment> {
    const assignment = await this.findActiveOrThrow(userId, vehicleId);
    const previousData = this.toPlain(assignment);

    assignment.notes = dto.notes ?? assignment.notes;
    assignment.updatedAt = new Date();
    const saved = await this.assignmentRepository.save(assignment);

    this.eventEmitter.emit(
      ASSIGNMENT_UPDATED_EVENT,
      new AssignmentUpdatedEvent(
        userId,
        vehicleId,
        previousData,
        this.toPlain(saved),
      ),
    );

    return saved;
  }

  async deleteAssignment(
    userId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment> {
    const assignment = await this.findActiveOrThrow(userId, vehicleId);
    const previousData = this.toPlain(assignment);

    assignment.status = AssignmentStatus.INACTIVE;
    assignment.updatedAt = new Date();
    const saved = await this.assignmentRepository.save(assignment);

    this.eventEmitter.emit(
      ASSIGNMENT_DELETED_EVENT,
      new AssignmentDeletedEvent(userId, vehicleId, previousData),
    );

    return saved;
  }

  async getFleetByOwner(userId: string): Promise<FleetItemResponseDto[]> {
    const activeAssignments = await this.assignmentRepository.find({
      where: { userId, status: AssignmentStatus.ACTIVE },
      order: { updatedAt: 'DESC' },
    });

    const fleet: FleetItemResponseDto[] = [];
    for (const assignment of activeAssignments) {
      try {
        const vehicle = await this.vehiclesClientService.findVehicleById(
          assignment.vehicleId,
        );
        if (!vehicle) {
          continue;
        }
        fleet.push({
          vehicleId: assignment.vehicleId,
          tipo: vehicle.tipo,
          clasification: vehicle.clasification,
          assignedAt: assignment.updatedAt,
        });
      } catch (error) {
        this.logger.warn(
          `No se pudo enriquecer el vehículo '${assignment.vehicleId}' para el propietario '${userId}'`,
          error instanceof Error ? error.message : undefined,
        );
      }
    }

    return fleet;
  }

  getAuditTrail(
    userId: string,
    vehicleId: string,
  ): Promise<AssignmentAuditLog[]> {
    return this.auditRepository.find({
      where: { userId, vehicleId },
      order: { timestamp: 'DESC' },
    });
  }

  getAllAuditTrail(): Promise<AssignmentAuditLog[]> {
    return this.auditRepository.find({
      order: { timestamp: 'DESC' },
    });
  }

  async hasActiveAssignmentForVehicle(vehicleId: string): Promise<boolean> {
    const count = await this.assignmentRepository.count({
      where: { vehicleId, status: AssignmentStatus.ACTIVE },
    });
    return count > 0;
  }

  async hasActiveAssignmentForUser(userId: string): Promise<boolean> {
    const count = await this.assignmentRepository.count({
      where: { userId, status: AssignmentStatus.ACTIVE },
    });
    return count > 0;
  }

  private async findActiveOrThrow(
    userId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment> {
    const assignment = await this.assignmentRepository.findOne({
      where: { userId, vehicleId },
    });
    if (!assignment) {
      throw new NotFoundException(
        `No existe una asignación para el propietario '${userId}' y el vehículo '${vehicleId}'`,
      );
    }
    if (assignment.status === AssignmentStatus.INACTIVE) {
      throw new ConflictException(
        `La asignación de '${vehicleId}' a '${userId}' ya está inactiva`,
      );
    }
    return assignment;
  }

  private toPlain(
    assignment: VehicleAssignment,
  ): Record<string, unknown> {
    return {
      userId: assignment.userId,
      vehicleId: assignment.vehicleId,
      status: assignment.status,
      notes: assignment.notes,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
    };
  }
}
