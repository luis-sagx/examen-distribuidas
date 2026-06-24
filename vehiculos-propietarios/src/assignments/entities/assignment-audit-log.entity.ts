import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { AuditAction } from '../enums/audit-action.enum';

@Entity({ name: 'assignment_audit_logs' })
export class AssignmentAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar' })
  userId!: string;

  @Column({ type: 'varchar' })
  vehicleId!: string;

  @Column({ type: 'enum', enum: AuditAction })
  action!: AuditAction;

  @Column({ type: 'timestamptz' })
  timestamp!: Date;

  @Column({ type: 'jsonb', nullable: true })
  previousData!: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  newData!: Record<string, unknown> | null;
}
