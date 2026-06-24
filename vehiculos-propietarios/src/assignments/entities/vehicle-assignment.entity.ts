import { Column, Entity, PrimaryColumn } from 'typeorm';
import { AssignmentStatus } from '../enums/assignment-status.enum';

@Entity({ name: 'vehicle_assignments' })
export class VehicleAssignment {
  @PrimaryColumn({ type: 'varchar' })
  userId!: string;

  @PrimaryColumn({ type: 'varchar' })
  vehicleId!: string;

  @Column({ type: 'enum', enum: AssignmentStatus })
  status!: AssignmentStatus;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  notes!: string | null;

  @Column({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  updatedAt!: Date;
}
