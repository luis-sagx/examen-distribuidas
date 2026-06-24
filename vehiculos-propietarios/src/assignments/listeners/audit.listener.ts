import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssignmentAuditLog } from '../entities/assignment-audit-log.entity';
import { AuditAction } from '../enums/audit-action.enum';
import {
  ASSIGNMENT_CREATED_EVENT,
  ASSIGNMENT_DELETED_EVENT,
  ASSIGNMENT_UPDATED_EVENT,
  AssignmentCreatedEvent,
  AssignmentDeletedEvent,
  AssignmentUpdatedEvent,
} from '../events/assignment-events';

@Injectable()
export class AuditListener {
  private readonly logger = new Logger(AuditListener.name);

  constructor(
    @InjectRepository(AssignmentAuditLog)
    private readonly auditRepository: Repository<AssignmentAuditLog>,
  ) {}

  @OnEvent(ASSIGNMENT_CREATED_EVENT)
  async handleCreated(event: AssignmentCreatedEvent): Promise<void> {
    await this.persist({
      userId: event.userId,
      vehicleId: event.vehicleId,
      action: AuditAction.CREACION,
      previousData: null,
      newData: event.newData,
    });
  }

  @OnEvent(ASSIGNMENT_UPDATED_EVENT)
  async handleUpdated(event: AssignmentUpdatedEvent): Promise<void> {
    await this.persist({
      userId: event.userId,
      vehicleId: event.vehicleId,
      action: AuditAction.MODIFICACION,
      previousData: event.previousData,
      newData: event.newData,
    });
  }

  @OnEvent(ASSIGNMENT_DELETED_EVENT)
  async handleDeleted(event: AssignmentDeletedEvent): Promise<void> {
    await this.persist({
      userId: event.userId,
      vehicleId: event.vehicleId,
      action: AuditAction.ELIMINACION,
      previousData: event.previousData,
      newData: null,
    });
  }

  private async persist(data: {
    userId: string;
    vehicleId: string;
    action: AuditAction;
    previousData: Record<string, unknown> | null;
    newData: Record<string, unknown> | null;
  }): Promise<void> {
    try {
      await this.auditRepository.save({
        ...data,
        timestamp: new Date(),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar la auditoría para (${data.userId}, ${data.vehicleId})`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
