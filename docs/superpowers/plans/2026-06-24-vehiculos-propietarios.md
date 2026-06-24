# Microservicio `vehiculos-propietarios` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a new NestJS + TypeORM microservicio `vehiculos-propietarios` that assigns vehicles to owners via a composite key, tracks every change in a decoupled audit trail (domain events), and exposes a fleet-by-owner query that aggregates data from the existing `vehicles` service.

**Architecture:** Single NestJS service, one `assignments` feature module containing the `VehicleAssignment` (composite PK `userId`+`vehicleId`) and `AssignmentAuditLog` entities, two external HTTP clients (`users`, `vehicles`), and an `EventEmitter2`-based audit pipeline where the service emits `assignment.created`/`updated`/`deleted` and a separate `AuditListener` persists the log.

**Tech Stack:** NestJS 11, TypeORM 0.3, PostgreSQL 16, `@nestjs/event-emitter`, `class-validator`/`class-transformer`, Jest + `ts-jest`.

## Global Constraints

- Clave compuesta `(userId, vehicleId)` en `VehicleAssignment` — obligatoria, ningún `id` sustituto (spec RF1).
- Un `vehicleId` solo puede tener una fila `ACTIVE` en toda la tabla a la vez (spec RF1).
- Eliminar = soft delete (`status = INACTIVE`); nunca borrar físicamente la fila de asignación (spec, decisión confirmada con el usuario).
- La auditoría se persiste exclusivamente vía un listener separado reaccionando a eventos de dominio (`assignment.created`/`updated`/`deleted`) — el `AssignmentsService` nunca llama directamente al repositorio de auditoría (spec RF2).
- El registro de auditoría debe incluir: ID del evento, clave compuesta afectada, tipo de acción (`CREACION`/`MODIFICACION`/`ELIMINACION`), timestamp con zona horaria, y `previousData`/`newData` (spec RF2).
- RF3 (`GET /assignments/owner/:userId`) requiere agregar datos de `vehicles` (tipo + clasificación) por cada vehículo asignado activo.
- Validar existencia de usuario (`users` service) y vehículo activo (`vehicles` service) antes de crear o reactivar una asignación.
- Sin plugin JWT en la nueva ruta de Kong — el resto de rutas en este `gateway/kong.yml` tampoco lo tiene.
- Mismo stack/convenciones que `vehicles` y `tickets-nest`: NestJS 11, `class-validator`, filtro global de excepciones, Swagger montado en `/api`.

---

## Task 1: Scaffold del proyecto NestJS

**Files:**
- Create: `vehiculos-propietarios/package.json`
- Create: `vehiculos-propietarios/nest-cli.json`
- Create: `vehiculos-propietarios/tsconfig.json`
- Create: `vehiculos-propietarios/tsconfig.build.json`
- Create: `vehiculos-propietarios/eslint.config.mjs`
- Create: `vehiculos-propietarios/.gitignore`
- Create: `vehiculos-propietarios/Dockerfile`
- Create: `vehiculos-propietarios/src/main.ts`
- Create: `vehiculos-propietarios/src/app.module.ts`
- Create: `vehiculos-propietarios/src/common/all-exceptions.filter.ts`

**Interfaces:**
- Produces: `AppModule` (empty `imports: []` for now, populated in Task 2) that `main.ts` boots; `AllExceptionsFilter` reused by every later task as-is.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "vehiculos-propietarios",
  "version": "0.0.1",
  "description": "",
  "author": "",
  "private": true,
  "license": "UNLICENSED",
  "scripts": {
    "build": "nest build",
    "format": "prettier --write \"src/**/*.ts\" \"test/**/*.ts\"",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:debug": "nest start --debug --watch",
    "start:prod": "node dist/main",
    "lint": "eslint \"{src,apps,libs,test}/**/*.ts\" --fix",
    "test": "jest --runInBand",
    "test:watch": "jest --watch",
    "test:cov": "jest --coverage",
    "test:debug": "node --inspect-brk -r tsconfig-paths/register -r ts-node/register node_modules/.bin/jest --runInBand"
  },
  "dependencies": {
    "@nestjs/common": "^11.0.1",
    "@nestjs/config": "^4.0.4",
    "@nestjs/core": "^11.0.1",
    "@nestjs/event-emitter": "^3.0.1",
    "@nestjs/mapped-types": "*",
    "@nestjs/platform-express": "^11.0.1",
    "@nestjs/swagger": "^11.0.0",
    "@nestjs/typeorm": "^11.0.1",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.15.1",
    "pg": "^8.21.0",
    "reflect-metadata": "^0.2.2",
    "rxjs": "^7.8.1",
    "swagger-ui-express": "^5.0.1",
    "typeorm": "^0.3.25"
  },
  "devDependencies": {
    "@eslint/eslintrc": "^3.2.0",
    "@eslint/js": "^9.18.0",
    "@nestjs/cli": "^11.0.0",
    "@nestjs/schematics": "^11.0.0",
    "@nestjs/testing": "^11.0.1",
    "@types/express": "^5.0.0",
    "@types/jest": "^30.0.0",
    "@types/node": "^24.0.0",
    "eslint": "^9.18.0",
    "eslint-config-prettier": "^10.0.1",
    "eslint-plugin-prettier": "^5.2.2",
    "globals": "^17.0.0",
    "jest": "^30.0.0",
    "prettier": "^3.4.2",
    "source-map-support": "^0.5.21",
    "ts-jest": "^29.2.5",
    "ts-loader": "^9.5.2",
    "ts-node": "^10.9.2",
    "tsconfig-paths": "^4.2.0",
    "typescript": "^5.7.3",
    "typescript-eslint": "^8.20.0"
  },
  "jest": {
    "moduleFileExtensions": ["js", "json", "ts"],
    "rootDir": "src",
    "testRegex": ".*\\.spec\\.ts$",
    "transform": {
      "^.+\\.(t|j)s$": "ts-jest"
    },
    "collectCoverageFrom": ["**/*.(t|j)s"],
    "coverageDirectory": "../coverage",
    "testEnvironment": "node"
  }
}
```

- [ ] **Step 2: Create `nest-cli.json`**

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

- [ ] **Step 3: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "resolvePackageJsonExports": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2023",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strictNullChecks": true,
    "forceConsistentCasingInFileNames": true,
    "noImplicitAny": false,
    "strictBindCallApply": false,
    "noFallthroughCasesInSwitch": false
  }
}
```

- [ ] **Step 4: Create `tsconfig.build.json`**

```json
{
  "extends": "./tsconfig.json",
  "exclude": ["node_modules", "dist", "**/*spec.ts"]
}
```

- [ ] **Step 5: Create `eslint.config.mjs`**

```js
// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['eslint.config.mjs'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
);
```

- [ ] **Step 6: Create `.gitignore`** (copy of `vehicles/.gitignore`)

```gitignore
# compiled output
/dist
/node_modules
/build

# Logs
logs
*.log
npm-debug.log*
pnpm-debug.log*
yarn-debug.log*
yarn-error.log*
lerna-debug.log*

# OS
.DS_Store

# Tests
/coverage
/.nyc_output

# IDEs and editors
/.idea
.project
.classpath
.c9/
*.launch
.settings/
*.sublime-workspace

# IDE - VSCode
.vscode/*
!.vscode/settings.json
!.vscode/tasks.json
!.vscode/launch.json
!.vscode/extensions.json

# dotenv environment variable files
.env
.env.development.local
.env.test.local
.env.production.local
.env.local

# temp directory
.temp
.tmp

# Runtime data
pids
*.pid
*.seed
*.pid.lock

# Diagnostic reports (https://nodejs.org/api/report.html)
report.[0-9]*.[0-9]*.[0-9]*.[0-9]*.json
```

- [ ] **Step 7: Create `Dockerfile`**

```dockerfile
FROM node:22-alpine AS builder

WORKDIR /app

ENV CI=true

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN node_modules/.bin/nest build

FROM node:22-alpine

WORKDIR /app

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 3003

CMD ["node", "dist/main"]
```

- [ ] **Step 8: Create `src/common/all-exceptions.filter.ts`**

```ts
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof HttpException) {
      return response.status(exception.getStatus()).json(exception.getResponse());
    }

    if (
      exception instanceof SyntaxError &&
      (exception as SyntaxError & { status?: number }).status === 400
    ) {
      return response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: 400,
        error: 'Bad Request',
        message: 'El cuerpo de la solicitud no es JSON válido',
      });
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Error interno del servidor',
    });
  }
}
```

- [ ] **Step 9: Create `src/app.module.ts`** (placeholder, populated in Task 2)

```ts
import { Module } from '@nestjs/common';

@Module({
  imports: [],
})
export class AppModule {}
```

- [ ] **Step 10: Create `src/main.ts`**

```ts
import {
  BadRequestException,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors: ValidationError[]) => {
        const messages = errors.flatMap((error) =>
          Object.values(error.constraints ?? {}).concat(
            (error.children ?? []).flatMap((child) =>
              Object.values(child.constraints ?? {}),
            ),
          ),
        );
        return new BadRequestException({
          statusCode: 400,
          error: 'Bad Request',
          message: messages,
        });
      },
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('Vehiculos Propietarios Service')
    .setDescription('Asignación de vehículos a propietarios y trazabilidad')
    .setVersion('1.0.0')
    .addServer('/vehiculos-propietarios', 'API Gateway')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document);

  await app.listen(process.env.PORT ?? 3003);
}

void bootstrap();
```

- [ ] **Step 11: Install dependencies**

Run: `cd /Users/jeffersonyepez/examen-distribuidas/vehiculos-propietarios && npm install`
Expected: completes, creates `package-lock.json` and `node_modules/`.

- [ ] **Step 12: Verify the project builds**

Run: `npm run build`
Expected: `dist/main.js` and `dist/app.module.js` produced, no TypeScript errors.

- [ ] **Step 13: Commit**

```bash
git add vehiculos-propietarios
git commit -m "chore: scaffold vehiculos-propietarios NestJS service"
```

---

## Task 2: Enums, entidades y wiring de `AppModule`

**Files:**
- Create: `vehiculos-propietarios/src/assignments/enums/assignment-status.enum.ts`
- Create: `vehiculos-propietarios/src/assignments/enums/audit-action.enum.ts`
- Create: `vehiculos-propietarios/src/assignments/entities/vehicle-assignment.entity.ts`
- Create: `vehiculos-propietarios/src/assignments/entities/assignment-audit-log.entity.ts`
- Modify: `vehiculos-propietarios/src/app.module.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks beyond the scaffold.
- Produces: `AssignmentStatus` (`ACTIVE`/`INACTIVE`), `AuditAction` (`CREACION`/`MODIFICACION`/`ELIMINACION`), `VehicleAssignment` entity (fields: `userId: string`, `vehicleId: string`, `status: AssignmentStatus`, `notes: string | null`, `createdAt: Date`, `updatedAt: Date`), `AssignmentAuditLog` entity (fields: `id: string`, `userId: string`, `vehicleId: string`, `action: AuditAction`, `timestamp: Date`, `previousData: Record<string, unknown> | null`, `newData: Record<string, unknown> | null`) — every later task imports these from these exact paths.

- [ ] **Step 1: Create `src/assignments/enums/assignment-status.enum.ts`**

```ts
export enum AssignmentStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}
```

- [ ] **Step 2: Create `src/assignments/enums/audit-action.enum.ts`**

```ts
export enum AuditAction {
  CREACION = 'CREACION',
  MODIFICACION = 'MODIFICACION',
  ELIMINACION = 'ELIMINACION',
}
```

- [ ] **Step 3: Create `src/assignments/entities/vehicle-assignment.entity.ts`**

```ts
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

  @Column({ type: 'varchar', nullable: true })
  notes!: string | null;

  @Column({ type: 'timestamptz' })
  createdAt!: Date;

  @Column({ type: 'timestamptz' })
  updatedAt!: Date;
}
```

- [ ] **Step 4: Create `src/assignments/entities/assignment-audit-log.entity.ts`**

```ts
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
```

- [ ] **Step 5: Wire `src/app.module.ts`**

```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssignmentAuditLog } from './assignments/entities/assignment-audit-log.entity';
import { VehicleAssignment } from './assignments/entities/vehicle-assignment.entity';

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
  ],
})
export class AppModule {}
```

- [ ] **Step 6: Verify build**

Run: `npm run build`
Expected: compiles with no errors.

- [ ] **Step 7: Commit**

```bash
git add src
git commit -m "feat: add VehicleAssignment and AssignmentAuditLog entities"
```

---

## Task 3: Clientes HTTP externos (`users`, `vehicles`)

**Files:**
- Create: `vehiculos-propietarios/src/assignments/interfaces/external-services.interface.ts`
- Create: `vehiculos-propietarios/src/assignments/external/users-client.service.ts`
- Create: `vehiculos-propietarios/src/assignments/external/users-client.service.spec.ts`
- Create: `vehiculos-propietarios/src/assignments/external/vehicles-client.service.ts`
- Create: `vehiculos-propietarios/src/assignments/external/vehicles-client.service.spec.ts`

**Interfaces:**
- Consumes: nothing new.
- Produces: `UserClientDto { id_person: string; username: string; active: boolean }`, `VehicleClientDto { id: string; plate: string; active: boolean; tipo: string; clasification: string }`, `UsersClientService.findUserById(userId: string): Promise<UserClientDto | null>`, `VehiclesClientService.findVehicleById(vehicleId: string): Promise<VehicleClientDto | null>` — `AssignmentsService` (Tasks 5-7) depends on these exact method names and return types.

- [ ] **Step 1: Create `src/assignments/interfaces/external-services.interface.ts`**

```ts
export interface UserClientDto {
  id_person: string;
  username: string;
  active: boolean;
}

export interface VehicleClientDto {
  id: string;
  plate: string;
  active: boolean;
  tipo: string;
  clasification: string;
}
```

- [ ] **Step 2: Write the failing test for `UsersClientService`**

```ts
// src/assignments/external/users-client.service.spec.ts
import { ConfigService } from '@nestjs/config';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { UsersClientService } from './users-client.service';

describe('UsersClientService', () => {
  let service: UsersClientService;
  let configService: ConfigService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    configService = {
      get: jest.fn().mockReturnValue('http://users:8000'),
    } as unknown as ConfigService;
    service = new UsersClientService(configService);
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the user when the users service responds with 200', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({ id_person: 'user-1', username: 'jdoe', active: true }),
    } as Response);

    const result = await service.findUserById('user-1');

    expect(result).toEqual({ id_person: 'user-1', username: 'jdoe', active: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      new URL('/users/user-1', 'http://users:8000'),
    );
  });

  it('returns null when the users service responds with 404', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 404 } as Response);

    const result = await service.findUserById('missing-user');

    expect(result).toBeNull();
  });

  it('throws ServiceUnavailableException when fetch rejects', async () => {
    fetchSpy.mockRejectedValue(new Error('network down'));

    await expect(service.findUserById('user-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws an error for non-404 error responses', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as Response);

    await expect(service.findUserById('user-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm test -- users-client.service.spec.ts`
Expected: FAIL — `Cannot find module './users-client.service'`.

- [ ] **Step 4: Implement `UsersClientService`**

```ts
// src/assignments/external/users-client.service.ts
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserClientDto } from '../interfaces/external-services.interface';

@Injectable()
export class UsersClientService {
  constructor(private readonly configService: ConfigService) {}

  async findUserById(userId: string): Promise<UserClientDto | null> {
    const baseUrl =
      this.configService.get<string>('USERS_SERVICE_URL') ??
      'http://localhost:8000';
    const url = new URL(`/users/${userId}`, baseUrl);

    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new ServiceUnavailableException(
        'El servicio de usuarios no está disponible',
      );
    }

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new NotFoundException('El servicio de usuarios respondió con error');
    }

    return (await response.json()) as UserClientDto;
  }
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm test -- users-client.service.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Write the failing test for `VehiclesClientService`**

```ts
// src/assignments/external/vehicles-client.service.spec.ts
import { ConfigService } from '@nestjs/config';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { VehiclesClientService } from './vehicles-client.service';

describe('VehiclesClientService', () => {
  let service: VehiclesClientService;
  let configService: ConfigService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    configService = {
      get: jest.fn().mockReturnValue('http://vehicles:3000'),
    } as unknown as ConfigService;
    service = new VehiclesClientService(configService);
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the vehicle when the vehicles service responds with 200', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          id: 'vehicle-1',
          plate: 'ABC-1234',
          active: true,
          tipo: 'car',
          clasification: 'ELECTRIC',
        }),
    } as Response);

    const result = await service.findVehicleById('vehicle-1');

    expect(result).toEqual({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    expect(fetchSpy).toHaveBeenCalledWith(
      new URL('/vehicles/vehicle-1', 'http://vehicles:3000'),
    );
  });

  it('returns null when the vehicles service responds with 404', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 404 } as Response);

    const result = await service.findVehicleById('missing-vehicle');

    expect(result).toBeNull();
  });

  it('throws ServiceUnavailableException when fetch rejects', async () => {
    fetchSpy.mockRejectedValue(new Error('network down'));

    await expect(service.findVehicleById('vehicle-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws an error for non-404 error responses', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as Response);

    await expect(service.findVehicleById('vehicle-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
```

- [ ] **Step 7: Run the test to verify it fails**

Run: `npm test -- vehicles-client.service.spec.ts`
Expected: FAIL — `Cannot find module './vehicles-client.service'`.

- [ ] **Step 8: Implement `VehiclesClientService`**

```ts
// src/assignments/external/vehicles-client.service.ts
import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VehicleClientDto } from '../interfaces/external-services.interface';

@Injectable()
export class VehiclesClientService {
  constructor(private readonly configService: ConfigService) {}

  async findVehicleById(vehicleId: string): Promise<VehicleClientDto | null> {
    const baseUrl =
      this.configService.get<string>('VEHICLES_SERVICE_URL') ??
      'http://localhost:3000';
    const url = new URL(`/vehicles/${vehicleId}`, baseUrl);

    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new ServiceUnavailableException(
        'El servicio de vehículos no está disponible',
      );
    }

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new NotFoundException('El servicio de vehículos respondió con error');
    }

    return (await response.json()) as VehicleClientDto;
  }
}
```

- [ ] **Step 9: Run the test to verify it passes**

Run: `npm test -- vehicles-client.service.spec.ts`
Expected: PASS (4 tests).

- [ ] **Step 10: Commit**

```bash
git add src
git commit -m "feat: add UsersClientService and VehiclesClientService"
```

---

## Task 4: Eventos de dominio y `AuditListener`

**Files:**
- Create: `vehiculos-propietarios/src/assignments/events/assignment-events.ts`
- Create: `vehiculos-propietarios/src/assignments/listeners/audit.listener.ts`
- Create: `vehiculos-propietarios/src/assignments/listeners/audit.listener.spec.ts`

**Interfaces:**
- Consumes: `AssignmentAuditLog` entity (Task 2).
- Produces: constants `ASSIGNMENT_CREATED_EVENT`, `ASSIGNMENT_UPDATED_EVENT`, `ASSIGNMENT_DELETED_EVENT`; classes `AssignmentCreatedEvent(userId, vehicleId, newData)`, `AssignmentUpdatedEvent(userId, vehicleId, previousData, newData)`, `AssignmentDeletedEvent(userId, vehicleId, previousData)`; `AuditListener` with methods `handleCreated`, `handleUpdated`, `handleDeleted` — `AssignmentsService` (Tasks 5-6) emits these exact event classes on these exact constants.

- [ ] **Step 1: Create `src/assignments/events/assignment-events.ts`**

```ts
export const ASSIGNMENT_CREATED_EVENT = 'assignment.created';
export const ASSIGNMENT_UPDATED_EVENT = 'assignment.updated';
export const ASSIGNMENT_DELETED_EVENT = 'assignment.deleted';

export class AssignmentCreatedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly newData: Record<string, unknown>,
  ) {}
}

export class AssignmentUpdatedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly previousData: Record<string, unknown>,
    public readonly newData: Record<string, unknown>,
  ) {}
}

export class AssignmentDeletedEvent {
  constructor(
    public readonly userId: string,
    public readonly vehicleId: string,
    public readonly previousData: Record<string, unknown>,
  ) {}
}
```

- [ ] **Step 2: Write the failing test for `AuditListener`**

```ts
// src/assignments/listeners/audit.listener.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AssignmentAuditLog } from '../entities/assignment-audit-log.entity';
import { AuditAction } from '../enums/audit-action.enum';
import {
  AssignmentCreatedEvent,
  AssignmentDeletedEvent,
  AssignmentUpdatedEvent,
} from '../events/assignment-events';
import { AuditListener } from './audit.listener';

describe('AuditListener', () => {
  let listener: AuditListener;
  let repository: Repository<AssignmentAuditLog>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditListener,
        {
          provide: getRepositoryToken(AssignmentAuditLog),
          useValue: { save: jest.fn() },
        },
      ],
    }).compile();

    listener = module.get<AuditListener>(AuditListener);
    repository = module.get<Repository<AssignmentAuditLog>>(
      getRepositoryToken(AssignmentAuditLog),
    );
  });

  it('persists a CREACION log on assignment.created', async () => {
    const event = new AssignmentCreatedEvent('user-1', 'vehicle-1', {
      status: 'ACTIVE',
    });

    await listener.handleCreated(event);

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        action: AuditAction.CREACION,
        previousData: null,
        newData: { status: 'ACTIVE' },
      }),
    );
  });

  it('persists a MODIFICACION log on assignment.updated', async () => {
    const event = new AssignmentUpdatedEvent(
      'user-1',
      'vehicle-1',
      { status: 'INACTIVE' },
      { status: 'ACTIVE' },
    );

    await listener.handleUpdated(event);

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        action: AuditAction.MODIFICACION,
        previousData: { status: 'INACTIVE' },
        newData: { status: 'ACTIVE' },
      }),
    );
  });

  it('persists an ELIMINACION log on assignment.deleted', async () => {
    const event = new AssignmentDeletedEvent('user-1', 'vehicle-1', {
      status: 'ACTIVE',
    });

    await listener.handleDeleted(event);

    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        action: AuditAction.ELIMINACION,
        previousData: { status: 'ACTIVE' },
        newData: null,
      }),
    );
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm test -- audit.listener.spec.ts`
Expected: FAIL — `Cannot find module './audit.listener'`.

- [ ] **Step 4: Implement `AuditListener`**

```ts
// src/assignments/listeners/audit.listener.ts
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
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npm test -- audit.listener.spec.ts`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat: add domain events and decoupled AuditListener"
```

---

## Task 5: `AssignmentsService` — creación y reactivación (RF1, POST)

**Files:**
- Create: `vehiculos-propietarios/src/assignments/dto/create-assignment.dto.ts`
- Create: `vehiculos-propietarios/src/assignments/assignments.service.ts`
- Create: `vehiculos-propietarios/src/assignments/assignments.service.spec.ts`

**Interfaces:**
- Consumes: `VehicleAssignment`, `AssignmentAuditLog` entities (Task 2); `UsersClientService.findUserById`, `VehiclesClientService.findVehicleById` (Task 3); `ASSIGNMENT_CREATED_EVENT`/`ASSIGNMENT_UPDATED_EVENT`, `AssignmentCreatedEvent`, `AssignmentUpdatedEvent` (Task 4).
- Produces: `AssignmentsService.createAssignments(dto: CreateAssignmentDto): Promise<VehicleAssignment[]>` — Tasks 6, 7, 8 build on this same service class.

- [ ] **Step 1: Create `src/assignments/dto/create-assignment.dto.ts`**

```ts
import { ArrayMinSize, ArrayUnique, IsArray, IsString } from 'class-validator';

export class CreateAssignmentDto {
  @IsString()
  userId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsString({ each: true })
  vehicleIds!: string[];
}
```

- [ ] **Step 2: Write the failing tests for `AssignmentsService.createAssignments`**

```ts
// src/assignments/assignments.service.spec.ts
import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AssignmentsService } from './assignments.service';
import { VehicleAssignment } from './entities/vehicle-assignment.entity';
import { AssignmentStatus } from './enums/assignment-status.enum';
import { UsersClientService } from './external/users-client.service';
import { VehiclesClientService } from './external/vehicles-client.service';

describe('AssignmentsService - createAssignments', () => {
  let service: AssignmentsService;
  let assignmentRepository: Repository<VehicleAssignment>;
  let usersClientService: UsersClientService;
  let vehiclesClientService: VehiclesClientService;
  let eventEmitter: EventEmitter2;

  const fakeManager = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssignmentsService,
        {
          provide: getRepositoryToken(VehicleAssignment),
          useValue: { find: jest.fn(), findOne: jest.fn() },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn((cb: (manager: typeof fakeManager) => unknown) =>
              cb(fakeManager),
            ),
          },
        },
        {
          provide: UsersClientService,
          useValue: { findUserById: jest.fn() },
        },
        {
          provide: VehiclesClientService,
          useValue: { findVehicleById: jest.fn() },
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<AssignmentsService>(AssignmentsService);
    assignmentRepository = module.get<Repository<VehicleAssignment>>(
      getRepositoryToken(VehicleAssignment),
    );
    usersClientService = module.get<UsersClientService>(UsersClientService);
    vehiclesClientService = module.get<VehiclesClientService>(
      VehiclesClientService,
    );
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
    fakeManager.findOne.mockReset();
    fakeManager.save.mockReset();
  });

  it('creates a new assignment when the pair does not exist', async () => {
    jest
      .spyOn(usersClientService, 'findUserById')
      .mockResolvedValue({ id_person: 'user-1', username: 'jdoe', active: true });
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([]);
    fakeManager.findOne.mockResolvedValue(null);
    fakeManager.save.mockImplementation((entity) => Promise.resolve(entity));

    const result = await service.createAssignments({
      userId: 'user-1',
      vehicleIds: ['vehicle-1'],
    });

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
    });
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'assignment.created',
      expect.objectContaining({ userId: 'user-1', vehicleId: 'vehicle-1' }),
    );
  });

  it('reactivates an existing INACTIVE pair instead of inserting a duplicate', async () => {
    jest
      .spyOn(usersClientService, 'findUserById')
      .mockResolvedValue({ id_person: 'user-1', username: 'jdoe', active: true });
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([]);
    fakeManager.findOne.mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.INACTIVE,
      notes: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    });
    fakeManager.save.mockImplementation((entity) => Promise.resolve(entity));

    const result = await service.createAssignments({
      userId: 'user-1',
      vehicleIds: ['vehicle-1'],
    });

    expect(result[0].status).toBe(AssignmentStatus.ACTIVE);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'assignment.updated',
      expect.objectContaining({ userId: 'user-1', vehicleId: 'vehicle-1' }),
    );
  });

  it('throws NotFoundException when the user does not exist', async () => {
    jest.spyOn(usersClientService, 'findUserById').mockResolvedValue(null);

    await expect(
      service.createAssignments({ userId: 'missing-user', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws NotFoundException when a vehicle does not exist', async () => {
    jest
      .spyOn(usersClientService, 'findUserById')
      .mockResolvedValue({ id_person: 'user-1', username: 'jdoe', active: true });
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue(null);

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['missing-vehicle'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ConflictException when a vehicle is inactive', async () => {
    jest
      .spyOn(usersClientService, 'findUserById')
      .mockResolvedValue({ id_person: 'user-1', username: 'jdoe', active: true });
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: false,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('throws ConflictException when the vehicle is already actively assigned to someone else', async () => {
    jest
      .spyOn(usersClientService, 'findUserById')
      .mockResolvedValue({ id_person: 'user-1', username: 'jdoe', active: true });
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'other-user',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    await expect(
      service.createAssignments({ userId: 'user-1', vehicleIds: ['vehicle-1'] }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- assignments.service.spec.ts`
Expected: FAIL — `Cannot find module './assignments.service'`.

- [ ] **Step 4: Implement `AssignmentsService` (createAssignments only)**

```ts
// src/assignments/assignments.service.ts
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { VehicleAssignment } from './entities/vehicle-assignment.entity';
import { AssignmentStatus } from './enums/assignment-status.enum';
import {
  ASSIGNMENT_CREATED_EVENT,
  ASSIGNMENT_UPDATED_EVENT,
  AssignmentCreatedEvent,
  AssignmentUpdatedEvent,
} from './events/assignment-events';
import { UsersClientService } from './external/users-client.service';
import { VehiclesClientService } from './external/vehicles-client.service';

@Injectable()
export class AssignmentsService {
  constructor(
    @InjectRepository(VehicleAssignment)
    private readonly assignmentRepository: Repository<VehicleAssignment>,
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

    for (const vehicleId of dto.vehicleIds) {
      const vehicle = await this.vehiclesClientService.findVehicleById(vehicleId);
      if (!vehicle) {
        throw new NotFoundException(
          `Vehículo con id '${vehicleId}' no encontrado`,
        );
      }
      if (!vehicle.active) {
        throw new ConflictException(
          `El vehículo '${vehicleId}' está inactivo y no puede asignarse`,
        );
      }

      const activeElsewhere = await this.assignmentRepository.find({
        where: { vehicleId, status: AssignmentStatus.ACTIVE },
      });
      if (activeElsewhere.length > 0) {
        throw new ConflictException(
          `El vehículo '${vehicleId}' ya está asignado a un propietario activo`,
        );
      }
    }

    return this.dataSource.transaction(async (manager: EntityManager) => {
      const results: VehicleAssignment[] = [];

      for (const vehicleId of dto.vehicleIds) {
        const existing = await manager.findOne(VehicleAssignment, {
          where: { userId: dto.userId, vehicleId },
        });

        if (existing) {
          const previousData = { ...existing };
          existing.status = AssignmentStatus.ACTIVE;
          existing.updatedAt = new Date();
          const saved = await manager.save(VehicleAssignment, existing);
          this.eventEmitter.emit(
            ASSIGNMENT_UPDATED_EVENT,
            new AssignmentUpdatedEvent(
              dto.userId,
              vehicleId,
              { ...previousData },
              { ...saved },
            ),
          );
          results.push(saved);
          continue;
        }

        const now = new Date();
        const created = await manager.save(VehicleAssignment, {
          userId: dto.userId,
          vehicleId,
          status: AssignmentStatus.ACTIVE,
          notes: null,
          createdAt: now,
          updatedAt: now,
        });
        this.eventEmitter.emit(
          ASSIGNMENT_CREATED_EVENT,
          new AssignmentCreatedEvent(dto.userId, vehicleId, { ...created }),
        );
        results.push(created);
      }

      return results;
    });
  }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- assignments.service.spec.ts`
Expected: PASS (6 tests).

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat: implement AssignmentsService.createAssignments with reactivation"
```

---

## Task 6: `AssignmentsService` — modificación y eliminación (PATCH, DELETE)

**Files:**
- Create: `vehiculos-propietarios/src/assignments/dto/update-assignment.dto.ts`
- Modify: `vehiculos-propietarios/src/assignments/assignments.service.ts`
- Modify: `vehiculos-propietarios/src/assignments/assignments.service.spec.ts`

**Interfaces:**
- Consumes: same as Task 5, plus `ASSIGNMENT_DELETED_EVENT`, `AssignmentDeletedEvent` (Task 4).
- Produces: `AssignmentsService.updateAssignment(userId: string, vehicleId: string, dto: UpdateAssignmentDto): Promise<VehicleAssignment>`, `AssignmentsService.deleteAssignment(userId: string, vehicleId: string): Promise<VehicleAssignment>` — Task 8 controller calls these exact names.

- [ ] **Step 1: Create `src/assignments/dto/update-assignment.dto.ts`**

```ts
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateAssignmentDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}
```

- [ ] **Step 2: Append the failing tests to `assignments.service.spec.ts`**

Add a new `describe` block in the same file, after the existing one:

```ts
describe('AssignmentsService - updateAssignment / deleteAssignment', () => {
  let service: AssignmentsService;
  let assignmentRepository: Repository<VehicleAssignment>;
  let eventEmitter: EventEmitter2;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssignmentsService,
        {
          provide: getRepositoryToken(VehicleAssignment),
          useValue: { find: jest.fn(), findOne: jest.fn(), save: jest.fn() },
        },
        { provide: DataSource, useValue: { transaction: jest.fn() } },
        { provide: UsersClientService, useValue: { findUserById: jest.fn() } },
        {
          provide: VehiclesClientService,
          useValue: { findVehicleById: jest.fn() },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<AssignmentsService>(AssignmentsService);
    assignmentRepository = module.get<Repository<VehicleAssignment>>(
      getRepositoryToken(VehicleAssignment),
    );
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
  });

  it('updates notes on an ACTIVE assignment', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    });
    jest
      .spyOn(assignmentRepository, 'save')
      .mockImplementation((entity) => Promise.resolve(entity as VehicleAssignment));

    const result = await service.updateAssignment('user-1', 'vehicle-1', {
      notes: 'Vehículo en mantenimiento programado',
    });

    expect(result.notes).toBe('Vehículo en mantenimiento programado');
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'assignment.updated',
      expect.objectContaining({ userId: 'user-1', vehicleId: 'vehicle-1' }),
    );
  });

  it('throws NotFoundException when updating a pair that does not exist', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(null);

    await expect(
      service.updateAssignment('user-1', 'vehicle-1', { notes: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ConflictException when updating an INACTIVE pair', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.INACTIVE,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.updateAssignment('user-1', 'vehicle-1', { notes: 'x' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('soft-deletes an ACTIVE assignment', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.ACTIVE,
      notes: null,
      createdAt: new Date('2026-01-01'),
      updatedAt: new Date('2026-01-01'),
    });
    jest
      .spyOn(assignmentRepository, 'save')
      .mockImplementation((entity) => Promise.resolve(entity as VehicleAssignment));

    const result = await service.deleteAssignment('user-1', 'vehicle-1');

    expect(result.status).toBe(AssignmentStatus.INACTIVE);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'assignment.deleted',
      expect.objectContaining({ userId: 'user-1', vehicleId: 'vehicle-1' }),
    );
  });

  it('throws NotFoundException when deleting a pair that does not exist', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue(null);

    await expect(
      service.deleteAssignment('user-1', 'vehicle-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ConflictException when deleting an already INACTIVE pair', async () => {
    jest.spyOn(assignmentRepository, 'findOne').mockResolvedValue({
      userId: 'user-1',
      vehicleId: 'vehicle-1',
      status: AssignmentStatus.INACTIVE,
      notes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(
      service.deleteAssignment('user-1', 'vehicle-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- assignments.service.spec.ts`
Expected: FAIL — `service.updateAssignment is not a function`.

- [ ] **Step 4: Add `updateAssignment` and `deleteAssignment` to `AssignmentsService`**

Add these two methods to the `AssignmentsService` class (after `createAssignments`), and add the import for the delete event types:

```ts
// add to the existing import from './events/assignment-events'
import {
  ASSIGNMENT_CREATED_EVENT,
  ASSIGNMENT_DELETED_EVENT,
  ASSIGNMENT_UPDATED_EVENT,
  AssignmentCreatedEvent,
  AssignmentDeletedEvent,
  AssignmentUpdatedEvent,
} from './events/assignment-events';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';
```

```ts
  async updateAssignment(
    userId: string,
    vehicleId: string,
    dto: UpdateAssignmentDto,
  ): Promise<VehicleAssignment> {
    const assignment = await this.findActiveOrThrow(userId, vehicleId);
    const previousData = { ...assignment };

    assignment.notes = dto.notes ?? assignment.notes;
    assignment.updatedAt = new Date();
    const saved = await this.assignmentRepository.save(assignment);

    this.eventEmitter.emit(
      ASSIGNMENT_UPDATED_EVENT,
      new AssignmentUpdatedEvent(userId, vehicleId, previousData, { ...saved }),
    );

    return saved;
  }

  async deleteAssignment(
    userId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment> {
    const assignment = await this.findActiveOrThrow(userId, vehicleId);
    const previousData = { ...assignment };

    assignment.status = AssignmentStatus.INACTIVE;
    assignment.updatedAt = new Date();
    const saved = await this.assignmentRepository.save(assignment);

    this.eventEmitter.emit(
      ASSIGNMENT_DELETED_EVENT,
      new AssignmentDeletedEvent(userId, vehicleId, previousData),
    );

    return saved;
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
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- assignments.service.spec.ts`
Expected: PASS (12 tests total).

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat: add update and soft-delete to AssignmentsService"
```

---

## Task 7: `AssignmentsService` — flota por propietario y consulta de auditoría (RF3)

**Files:**
- Create: `vehiculos-propietarios/src/assignments/dto/fleet-item-response.dto.ts`
- Modify: `vehiculos-propietarios/src/assignments/assignments.service.ts`
- Modify: `vehiculos-propietarios/src/assignments/assignments.service.spec.ts`

**Interfaces:**
- Consumes: `AssignmentAuditLog` entity (Task 2), `VehiclesClientService.findVehicleById` (Task 3).
- Produces: `AssignmentsService.getFleetByOwner(userId: string): Promise<FleetItemResponseDto[]>`, `AssignmentsService.getAuditTrail(userId: string, vehicleId: string): Promise<AssignmentAuditLog[]>` — Task 8 controller calls these exact names.

- [ ] **Step 1: Create `src/assignments/dto/fleet-item-response.dto.ts`**

```ts
export class FleetItemResponseDto {
  vehicleId!: string;
  tipo!: string;
  clasification!: string;
  assignedAt!: Date;
}
```

- [ ] **Step 2: Append the failing tests to `assignments.service.spec.ts`**

```ts
describe('AssignmentsService - getFleetByOwner / getAuditTrail', () => {
  let service: AssignmentsService;
  let assignmentRepository: Repository<VehicleAssignment>;
  let auditRepository: Repository<AssignmentAuditLog>;
  let vehiclesClientService: VehiclesClientService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssignmentsService,
        {
          provide: getRepositoryToken(VehicleAssignment),
          useValue: { find: jest.fn(), findOne: jest.fn(), save: jest.fn() },
        },
        {
          provide: getRepositoryToken(AssignmentAuditLog),
          useValue: { find: jest.fn() },
        },
        { provide: DataSource, useValue: { transaction: jest.fn() } },
        { provide: UsersClientService, useValue: { findUserById: jest.fn() } },
        {
          provide: VehiclesClientService,
          useValue: { findVehicleById: jest.fn() },
        },
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    service = module.get<AssignmentsService>(AssignmentsService);
    assignmentRepository = module.get<Repository<VehicleAssignment>>(
      getRepositoryToken(VehicleAssignment),
    );
    auditRepository = module.get<Repository<AssignmentAuditLog>>(
      getRepositoryToken(AssignmentAuditLog),
    );
    vehiclesClientService = module.get<VehiclesClientService>(
      VehiclesClientService,
    );
  });

  it('returns the active fleet of a owner enriched with vehicle data', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
    ]);
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });

    const result = await service.getFleetByOwner('user-1');

    expect(result).toEqual([
      {
        vehicleId: 'vehicle-1',
        tipo: 'car',
        clasification: 'ELECTRIC',
        assignedAt: new Date('2026-02-01'),
      },
    ]);
  });

  it('skips a vehicle when the vehicles service cannot find it', async () => {
    jest.spyOn(assignmentRepository, 'find').mockResolvedValue([
      {
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        status: AssignmentStatus.ACTIVE,
        notes: null,
        createdAt: new Date('2026-02-01'),
        updatedAt: new Date('2026-02-01'),
      },
    ]);
    jest.spyOn(vehiclesClientService, 'findVehicleById').mockResolvedValue(null);

    const result = await service.getFleetByOwner('user-1');

    expect(result).toEqual([]);
  });

  it('returns the audit trail for a composite key ordered by most recent first', async () => {
    const logs = [
      {
        id: 'log-2',
        userId: 'user-1',
        vehicleId: 'vehicle-1',
        action: 'MODIFICACION',
        timestamp: new Date('2026-02-02'),
        previousData: { status: 'ACTIVE' },
        newData: { status: 'ACTIVE', notes: 'x' },
      },
    ];
    jest.spyOn(auditRepository, 'find').mockResolvedValue(logs as never);

    const result = await service.getAuditTrail('user-1', 'vehicle-1');

    expect(result).toBe(logs);
    expect(auditRepository.find).toHaveBeenCalledWith({
      where: { userId: 'user-1', vehicleId: 'vehicle-1' },
      order: { timestamp: 'DESC' },
    });
  });
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `npm test -- assignments.service.spec.ts`
Expected: FAIL — `service.getFleetByOwner is not a function`.

- [ ] **Step 4: Add `getFleetByOwner` and `getAuditTrail` to `AssignmentsService`**

Inject the audit repository in the constructor (add the parameter):

```ts
    @InjectRepository(AssignmentAuditLog)
    private readonly auditRepository: Repository<AssignmentAuditLog>,
```

Add the import:

```ts
import { AssignmentAuditLog } from './entities/assignment-audit-log.entity';
import { FleetItemResponseDto } from './dto/fleet-item-response.dto';
```

Add the methods:

```ts
  async getFleetByOwner(userId: string): Promise<FleetItemResponseDto[]> {
    const activeAssignments = await this.assignmentRepository.find({
      where: { userId, status: AssignmentStatus.ACTIVE },
    });

    const fleet: FleetItemResponseDto[] = [];
    for (const assignment of activeAssignments) {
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
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npm test -- assignments.service.spec.ts`
Expected: PASS (15 tests total).

- [ ] **Step 6: Commit**

```bash
git add src
git commit -m "feat: add fleet-by-owner query and audit trail lookup"
```

---

## Task 8: DTOs de respuesta, `AssignmentsController` y `AssignmentsModule`

**Files:**
- Create: `vehiculos-propietarios/src/assignments/dto/assignment-response.dto.ts`
- Create: `vehiculos-propietarios/src/assignments/dto/audit-log-response.dto.ts`
- Create: `vehiculos-propietarios/src/assignments/assignments.controller.ts`
- Create: `vehiculos-propietarios/src/assignments/assignments.controller.spec.ts`
- Create: `vehiculos-propietarios/src/assignments/assignments.module.ts`
- Modify: `vehiculos-propietarios/src/app.module.ts`

**Interfaces:**
- Consumes: `AssignmentsService` (all public methods from Tasks 5-7), `CreateAssignmentDto`, `UpdateAssignmentDto`, `FleetItemResponseDto` (Tasks 5-7), `UsersClientService`, `VehiclesClientService` (Task 3), `AuditListener` (Task 4).
- Produces: fully wired `AssignmentsModule`, mounted in `AppModule`, exposing the HTTP surface defined in the spec.

- [ ] **Step 1: Create `src/assignments/dto/assignment-response.dto.ts`**

```ts
import { AssignmentStatus } from '../enums/assignment-status.enum';

export class AssignmentResponseDto {
  userId!: string;
  vehicleId!: string;
  status!: AssignmentStatus;
  notes!: string | null;
  createdAt!: Date;
  updatedAt!: Date;
}
```

- [ ] **Step 2: Create `src/assignments/dto/audit-log-response.dto.ts`**

```ts
import { AuditAction } from '../enums/audit-action.enum';

export class AuditLogResponseDto {
  id!: string;
  userId!: string;
  vehicleId!: string;
  action!: AuditAction;
  timestamp!: Date;
  previousData!: Record<string, unknown> | null;
  newData!: Record<string, unknown> | null;
}
```

- [ ] **Step 3: Write the failing controller test**

```ts
// src/assignments/assignments.controller.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { AssignmentsController } from './assignments.controller';
import { AssignmentsService } from './assignments.service';

describe('AssignmentsController', () => {
  let controller: AssignmentsController;
  let service: AssignmentsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AssignmentsController],
      providers: [
        {
          provide: AssignmentsService,
          useValue: {
            createAssignments: jest.fn(),
            updateAssignment: jest.fn(),
            deleteAssignment: jest.fn(),
            getFleetByOwner: jest.fn(),
            getAuditTrail: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<AssignmentsController>(AssignmentsController);
    service = module.get<AssignmentsService>(AssignmentsService);
  });

  it('delegates POST /assignments to createAssignments', async () => {
    const dto = { userId: 'user-1', vehicleIds: ['vehicle-1'] };
    await controller.create(dto);
    expect(service.createAssignments).toHaveBeenCalledWith(dto);
  });

  it('delegates PATCH /assignments/:userId/:vehicleId to updateAssignment', async () => {
    const dto = { notes: 'x' };
    await controller.update('user-1', 'vehicle-1', dto);
    expect(service.updateAssignment).toHaveBeenCalledWith(
      'user-1',
      'vehicle-1',
      dto,
    );
  });

  it('delegates DELETE /assignments/:userId/:vehicleId to deleteAssignment', async () => {
    await controller.remove('user-1', 'vehicle-1');
    expect(service.deleteAssignment).toHaveBeenCalledWith('user-1', 'vehicle-1');
  });

  it('delegates GET /assignments/owner/:userId to getFleetByOwner', async () => {
    await controller.getFleet('user-1');
    expect(service.getFleetByOwner).toHaveBeenCalledWith('user-1');
  });

  it('delegates GET /assignments/:userId/:vehicleId/audit to getAuditTrail', async () => {
    await controller.getAudit('user-1', 'vehicle-1');
    expect(service.getAuditTrail).toHaveBeenCalledWith('user-1', 'vehicle-1');
  });
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `npm test -- assignments.controller.spec.ts`
Expected: FAIL — `Cannot find module './assignments.controller'`.

- [ ] **Step 5: Implement `AssignmentsController`**

```ts
// src/assignments/assignments.controller.ts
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
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm test -- assignments.controller.spec.ts`
Expected: PASS (5 tests).

- [ ] **Step 7: Create `src/assignments/assignments.module.ts`**

```ts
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
```

- [ ] **Step 8: Wire `AssignmentsModule` into `src/app.module.ts`**

Add the import and add `AssignmentsModule` to the `imports` array, after `TypeOrmModule.forRootAsync(...)`:

```ts
import { AssignmentsModule } from './assignments/assignments.module';
```

```ts
    AssignmentsModule,
```

- [ ] **Step 9: Run the full test suite**

Run: `npm test`
Expected: PASS — all suites from Tasks 3-8 green.

- [ ] **Step 10: Run the build**

Run: `npm run build`
Expected: compiles with no errors.

- [ ] **Step 11: Commit**

```bash
git add src
git commit -m "feat: add AssignmentsController and wire AssignmentsModule into AppModule"
```

---

## Task 9: Infraestructura — `docker-compose.yml`, `gateway/kong.yml`, `swagger-ui`

**Files:**
- Modify: `/Users/jeffersonyepez/examen-distribuidas/docker-compose.yml`
- Modify: `/Users/jeffersonyepez/examen-distribuidas/gateway/kong.yml`

**Interfaces:**
- Consumes: the built `vehiculos-propietarios` image context (Task 1's `Dockerfile`).
- Produces: a running `vehiculos-propietarios` container reachable through Kong at `/vehiculos-propietarios`, verified end-to-end in Task 10.

- [ ] **Step 1: Add `vehiculos-propietarios-db` to `docker-compose.yml`**

Insert this service block right after the `zones-db` service (before the `# ─── Microservices ─` comment):

```yaml
  vehiculos-propietarios-db:
    image: postgres:16-alpine
    container_name: parras-vehiculos-propietarios-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: vehiculos_propietarios_db
    ports:
      - '5435:5432'
    volumes:
      - vehiculos_propietarios_db_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres -d vehiculos_propietarios_db']
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - parras_network
```

- [ ] **Step 2: Add the `vehiculos-propietarios` service to `docker-compose.yml`**

Insert this service block right after the `zones` service (still inside the `# ─── Microservices ─` section):

```yaml
  vehiculos-propietarios:
    build:
      context: ./vehiculos-propietarios
      dockerfile: Dockerfile
    container_name: parras-vehiculos-propietarios
    restart: unless-stopped
    environment:
      DB_HOST: vehiculos-propietarios-db
      DB_PORT: 5432
      DB_USUARIO: postgres
      DB_CONTRASENA: postgres
      DB_NOMBRE: vehiculos_propietarios_db
      PORT: 3003
      USERS_SERVICE_URL: http://users:8000
      VEHICLES_SERVICE_URL: http://vehicles:3000
    ports:
      - '3003:3003'
    depends_on:
      vehiculos-propietarios-db:
        condition: service_healthy
      users:
        condition: service_started
      vehicles:
        condition: service_started
    networks:
      - parras_network
```

- [ ] **Step 3: Add the new volume to `docker-compose.yml`**

In the top-level `volumes:` section, add:

```yaml
  vehiculos_propietarios_db_data:
```

- [ ] **Step 4: Add `vehiculos-propietarios` to Kong's `depends_on` and `swagger-ui` URLs**

In the `kong` service, add `- vehiculos-propietarios` to its `depends_on` list. In the `swagger-ui` service's `URLS` environment value, append `,{"url":"/vehiculos-propietarios/api-json","name":"Vehiculos Propietarios"}` right before the closing `]`.

- [ ] **Step 5: Add the new route to `gateway/kong.yml`**

Append this service block at the end of the `services:` list, before the `swagger-ui-service` block:

```yaml
  - name: vehiculos-propietarios-service
    url: http://vehiculos-propietarios:3003
    routes:
      - name: vehiculos-propietarios-route
        paths:
          - /vehiculos-propietarios
        strip_path: true
```

- [ ] **Step 6: Validate the compose file syntax**

Run: `cd /Users/jeffersonyepez/examen-distribuidas && docker compose config --quiet`
Expected: no output, exit code 0 (means the YAML is valid and resolves).

- [ ] **Step 7: Commit**

```bash
git add docker-compose.yml gateway/kong.yml
git commit -m "feat: wire vehiculos-propietarios into docker-compose and Kong gateway"
```

---

## Task 10: Verificación end-to-end con Docker Compose

**Files:** none (verification only).

**Interfaces:** none — this task only exercises the running system built in Tasks 1-9.

- [ ] **Step 1: Build and start the dependencies plus the new service**

Run: `cd /Users/jeffersonyepez/examen-distribuidas && docker compose up -d --build users-db vehicles-db vehiculos-propietarios-db users vehicles vehiculos-propietarios`
Expected: all containers report `Started`/`Healthy`, no build errors.

- [ ] **Step 2: Wait for health and check the service is up**

Run: `sleep 5 && curl -sf http://localhost:3003/api-json | head -c 200`
Expected: JSON output starting with `{"openapi":...` (Swagger doc is being served).

- [ ] **Step 3: Create a person + user in `users` to get a real `userId`**

Follow the existing `POST /users` flow documented in `API_GUIDE.md` (or the `users` service's own README) against `http://localhost:8000`, and capture the returned `id_person`.

- [ ] **Step 4: Create a vehicle in `vehicles` to get a real `vehicleId`**

Run:
```bash
curl -sf -X POST http://localhost:3000/vehicles \
  -H 'Content-Type: application/json' \
  -d '{"tipo":"car","datos":{"plate":"ZZZ-9999","brand":"Toyota","model":"Corolla","color":"Rojo","year":2024,"clasification":"GASOLINE","numberOfDoors":4,"trunkCapacity":400}}'
```
Expected: `201`, JSON body with a generated `id`. Capture that `id` as `<VEHICLE_ID>`.

- [ ] **Step 5: Create an assignment through the new service**

Run:
```bash
curl -sf -X POST http://localhost:3003/assignments \
  -H 'Content-Type: application/json' \
  -d '{"userId":"<USER_ID>","vehicleIds":["<VEHICLE_ID>"]}'
```
Expected: `201`, JSON array with one object `{ userId, vehicleId, status: "ACTIVE", ... }`.

- [ ] **Step 6: Verify the fleet query (RF3)**

Run: `curl -sf http://localhost:3003/assignments/owner/<USER_ID>`
Expected: JSON array with one item containing `vehicleId`, `tipo: "car"`, `clasification: "GASOLINE"`.

- [ ] **Step 7: Verify the audit trail was recorded (RF2)**

Run: `curl -sf "http://localhost:3003/assignments/<USER_ID>/<VEHICLE_ID>/audit"`
Expected: JSON array with one entry, `action: "CREACION"`, `previousData: null`, `newData` containing the assignment snapshot.

- [ ] **Step 8: Verify deletion and re-audit**

Run: `curl -sf -X DELETE http://localhost:3003/assignments/<USER_ID>/<VEHICLE_ID>`
Then: `curl -sf "http://localhost:3003/assignments/<USER_ID>/<VEHICLE_ID>/audit"`
Expected: the second call returns two entries, the newest one with `action: "ELIMINACION"`.

- [ ] **Step 9: Verify the Kong route**

Run: `curl -sf http://localhost:9000/vehiculos-propietarios/assignments/owner/<USER_ID>`
Expected: same JSON as Step 6 (proves the gateway route works with `strip_path: true`).

- [ ] **Step 10: Tear down**

Run: `docker compose down`
Expected: containers stopped and removed; no errors.

- [ ] **Step 11: No commit needed** (verification-only task; if Step 5 of Task 9 already committed the infra files, nothing changes here).
