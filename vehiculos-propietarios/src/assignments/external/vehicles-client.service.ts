import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VehicleClientDto } from '../interfaces/external-services.interface';

@Injectable()
export class VehiclesClientService {
  constructor(private readonly configService: ConfigService) {}

  async findVehicleById(vehicleId: string): Promise<VehicleClientDto | null> {
    return this.fetchJson<VehicleClientDto>(
      this.configService.get<string>('VEHICLES_SERVICE_URL') ??
        'http://vehicles:3000',
      `/vehicles/${vehicleId}`,
      'vehículos',
    );
  }

  private async fetchJson<T>(
    baseUrl: string,
    path: string,
    serviceName: string,
  ): Promise<T | null> {
    let response: Response;
    try {
      response = await fetch(new URL(path, baseUrl));
    } catch {
      throw new ServiceUnavailableException(
        `El servicio de ${serviceName} no está disponible`,
      );
    }

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `El servicio de ${serviceName} respondió con error`,
      );
    }

    return (await response.json()) as T;
  }
}
