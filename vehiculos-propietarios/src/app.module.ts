import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssignmentsModule } from './assignments/assignments.module';
import { AssignmentAuditLog } from './assignments/entities/assignment-audit-log.entity';
import { VehicleAssignment } from './assignments/entities/vehicle-assignment.entity';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.getOrThrow<string>('DB_HOST'),
        port: Number(configService.getOrThrow<string>('DB_PORT')),
        username: configService.getOrThrow<string>('DB_USUARIO'),
        password: configService.getOrThrow<string>('DB_CONTRASENA'),
        database: configService.getOrThrow<string>('DB_NOMBRE'),
        entities: [VehicleAssignment, AssignmentAuditLog],
        synchronize: true,
        logging: true,
      }),
      inject: [ConfigService],
    }),
    AssignmentsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
