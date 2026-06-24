# Microservicio `vehiculos-propietarios` — Diseño

## Contexto

El proyecto tiene tres microservicios existentes detrás de un gateway Kong:

- **users** (FastAPI/Python): personas, usuarios, roles. `GET /users/{id}` devuelve el usuario.
- **vehicles** (NestJS/TypeORM): vehículos con herencia de tabla (Car, Motorcycle, PickupTruck), placa única, `clasification` (ELECTRIC, HYBRID, GASOLINE, DIESEL). `GET /vehicles/{id}` devuelve el vehículo con su `tipo` (getter) y `clasification`.
- **zones** (Spring Boot/JPA): no participa en este microservicio.

No existe ningún concepto de "propietario de vehículo". Este documento define un nuevo microservicio, `vehiculos-propietarios`, que asocia vehículos a propietarios (usuarios) y mantiene un historial de auditoría de esas asociaciones, según el documento de evaluación "Evaluación Conjunta - Aplicaciones Distribuidas".

## Objetivo

Crear el microservicio `vehiculos-propietarios` en NestJS + TypeORM que:

1. Permite asociar uno o varios vehículos a un propietario (RF1), con persistencia basada en clave compuesta `(userId, vehicleId)`.
2. Garantiza que un vehículo solo esté asignado a un propietario activo a la vez.
3. Registra automáticamente trazabilidad/auditoría (RF2) de cada creación, modificación y eliminación de asignación, en una entidad separada, desacoplada mediante eventos de dominio.
4. Expone una consulta de flota por propietario (RF3), agregando datos del microservicio `vehicles`.

## Stack y convenciones

- NestJS 11 + TypeORM + PostgreSQL — mismo stack que `vehicles`.
- Estructura de carpetas como `tickets-nest`: `src/assignments/` con `entities`, `dto`, `enums`, `external` (clientes HTTP), `listeners` (auditoría).
- Validación de DTOs con `class-validator`.
- Cliente HTTP con `fetch` + `ConfigService`, mismo patrón que `VehiclesClientService` de `tickets-nest`.
- Eventos de dominio con `@nestjs/event-emitter`.

## Entidades

### `VehicleAssignment` (tabla `vehicle_assignments`)

| Campo | Tipo | Notas |
|---|---|---|
| userId | varchar | **PK compuesta** (1/2) — UUID del propietario, validado contra `users` |
| vehicleId | varchar | **PK compuesta** (2/2) — UUID del vehículo, validado contra `vehicles` |
| status | enum `AssignmentStatus` (`ACTIVE`, `INACTIVE`) | Solo puede existir un registro `ACTIVE` por `vehicleId` en toda la tabla |
| notes | varchar nullable | Único campo de negocio editable vía modificación |
| createdAt | timestamptz | |
| updatedAt | timestamptz | |

Implementación TypeORM: `@PrimaryColumn() userId` y `@PrimaryColumn() vehicleId` sobre la misma entidad (clave compuesta nativa).

### `AssignmentAuditLog` (tabla `assignment_audit_logs`)

| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| userId | varchar | parte de la clave compuesta afectada |
| vehicleId | varchar | parte de la clave compuesta afectada |
| action | enum `AuditAction` (`CREACION`, `MODIFICACION`, `ELIMINACION`) | |
| timestamp | timestamptz | `now()`, con zona horaria |
| previousData | jsonb nullable | snapshot antes del cambio (null en `CREACION`) |
| newData | jsonb nullable | snapshot después del cambio (null en `ELIMINACION`) |

## Trazabilidad vía eventos de dominio

`AssignmentsService` no escribe auditoría directamente. Tras persistir un cambio exitoso, emite un evento vía `EventEmitter2`:

- `assignment.created` → `{ userId, vehicleId, newData }`
- `assignment.updated` → `{ userId, vehicleId, previousData, newData }` (incluye reactivaciones)
- `assignment.deleted` → `{ userId, vehicleId, previousData }`

Un `AuditListener` (`@OnEvent('assignment.created')`, etc.) persiste el `AssignmentAuditLog` correspondiente. Si la persistencia de auditoría falla, se loggea el error pero no revierte la operación de negocio (la auditoría es best-effort, desacoplada).

## Flujos

### Crear/reactivar asignaciones — `POST /assignments`

Request: `{ userId: string, vehicleIds: string[] }`.

Dentro de una transacción de base de datos, para cada `vehicleId`:

1. `GET` a **users** `/users/{userId}` → 404 si no existe (se valida una sola vez para todo el lote).
2. `GET` a **vehicles** `/vehicles/{vehicleId}` → 404 si no existe; 409 si `active = false`.
3. Verificar que no exista otra fila con ese `vehicleId` en estado `ACTIVE` (de cualquier `userId`) → 409 "Vehículo ya asignado a un propietario activo" si la hay.
4. Si existe fila `(userId, vehicleId)` en estado `INACTIVE`: actualizar a `ACTIVE`, emitir `assignment.updated` (acción resultante `MODIFICACION`).
5. Si no existe fila: insertar nueva con `status = ACTIVE`, emitir `assignment.created` (acción `CREACION`).

Si cualquier vehículo del lote falla una validación, se aborta toda la petición sin persistir cambios (todo o nada). Responde `201` con las asignaciones creadas/reactivadas.

### Modificar asignación — `PATCH /assignments/{userId}/{vehicleId}`

Request: `{ notes?: string }`.

1. Buscar fila por clave compuesta; 404 si no existe; 409 si `status = INACTIVE`.
2. Actualizar `notes`, emitir `assignment.updated` (`MODIFICACION`) con snapshot antes/después.
3. Responder `200`.

### Eliminar asignación — `DELETE /assignments/{userId}/{vehicleId}`

1. Buscar fila por clave compuesta; 404 si no existe; 409 si ya está `INACTIVE`.
2. Marcar `status = INACTIVE`, emitir `assignment.deleted` (`ELIMINACION`) con snapshot previo.
3. Responder `200`.

### Consulta de flota por propietario — `GET /assignments/owner/{userId}` (RF3)

1. Buscar todas las filas `ACTIVE` con ese `userId`.
2. Para cada una, `GET` a **vehicles** `/vehicles/{vehicleId}` para obtener `tipo` y `clasification`.
3. Responder `200` con lista `{ vehicleId, tipo, clasification, assignedAt }`. Si una llamada a `vehicles` falla para un vehículo puntual, se excluye ese ítem del resultado y se loggea (no se rompe toda la consulta).

### Consulta de auditoría — `GET /assignments/{userId}/{vehicleId}/audit`

Devuelve el historial de `AssignmentAuditLog` para esa clave compuesta, ordenado por `timestamp` descendente.

## Integración con otros servicios

- Cliente HTTP (`fetch` nativo) hacia:
  - `users`: `http://users:8000` (Docker) / configurable por `USERS_SERVICE_URL`.
  - `vehicles`: `http://vehicles:3000` (Docker) / configurable por `VEHICLES_SERVICE_URL`.
- Respuestas 404 de esos servicios se traducen a `NotFoundException` con mensaje en español. Si el servicio remoto no responde, se traduce a `ServiceUnavailableException` (503).

## Infraestructura

- Nuevo servicio `vehiculos-propietarios-db` en `docker-compose.yml`: Postgres, puerto `5435`, DB `vehiculos_propietarios_db`, healthcheck igual a los demás.
- Nuevo servicio `vehiculos-propietarios`: build desde `./vehiculos-propietarios`, puerto `3003`, variables `DB_HOST/DB_PORT/DB_USUARIO/DB_CONTRASENA/DB_NOMBRE/PORT`, además de `USERS_SERVICE_URL` y `VEHICLES_SERVICE_URL`. `depends_on` su DB (healthy) + `users`/`vehicles` (started).
- Nueva ruta en `gateway/kong.yml`: `vehiculos-propietarios-service` → `http://vehiculos-propietarios:3003`, ruta `/vehiculos-propietarios`, **sin plugin jwt** (consistente con el resto de rutas de este gateway, que tampoco lo tienen configurado).
- Agregar entrada `Vehiculos Propietarios` a la lista `URLS` de `swagger-ui` (`/vehiculos-propietarios/api-json`).
- `Dockerfile` para `vehiculos-propietarios` siguiendo el patrón de `vehicles/Dockerfile`.

## Testing

- Tests unitarios de `AssignmentsService` con mocks de repositorio, `UsersClientService`, `VehiclesClientService` y `EventEmitter2`. Casos clave: creación exitosa (lote de 1 y varios vehículos), usuario no encontrado, vehículo no encontrado, vehículo inactivo, vehículo ya asignado activamente a otro usuario, reactivación de par inactivo, modificación exitosa, modificación sobre par inactivo (409), eliminación exitosa, eliminación sobre par ya inactivo (409), consulta de flota con éxito y con vehículo no disponible.
- Test unitario de `AuditListener`: verifica que cada evento (`created`/`updated`/`deleted`) persiste el `AssignmentAuditLog` con la acción y los snapshots correctos.
- Tests de controller (specs) verificando el mapeo HTTP correcto a los métodos del servicio.

## Fuera de alcance (MVP)

- Transacciones distribuidas / compensación SAGA entre `vehiculos-propietarios` y `users`/`vehicles`.
- Paginación de la consulta de auditoría.
- Mensajería asíncrona (no hay broker en el repo; la integración es HTTP síncrono).
- Autenticación JWT en la nueva ruta del gateway (el gateway actual no la tiene configurada en ninguna ruta).
