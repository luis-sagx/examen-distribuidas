import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AssignmentsClientService {
  private readonly logger = new Logger(AssignmentsClientService.name);

  constructor(private readonly configService: ConfigService) {}

  async vehicleHasActiveAssignment(vehicleId: string): Promise<boolean> {
    const baseUrl =
      this.configService.get<string>('ASSIGNMENTS_SERVICE_URL') ??
      'http://vehiculos-propietarios:3003';

    const url = new URL(`/assignments/vehicle/${vehicleId}/has-active`, baseUrl).toString();

    let response: Response;
    try {
      response = await fetch(url);
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      this.logger.error(`No se pudo contactar el servicio de asignaciones en ${url}: ${reason}`);
      throw new ServiceUnavailableException(
        `No se pudo verificar asignaciones del vehículo '${vehicleId}': el servicio de asignaciones no está disponible (${url})`,
      );
    }

    if (!response.ok) {
      this.logger.error(`Assignments service respondió ${response.status} para ${url}`);
      throw new ServiceUnavailableException(
        `El servicio de asignaciones respondió con error ${response.status} al verificar el vehículo '${vehicleId}'`,
      );
    }

    const body = (await response.json()) as { hasActive: boolean };
    return body.hasActive;
  }
}
