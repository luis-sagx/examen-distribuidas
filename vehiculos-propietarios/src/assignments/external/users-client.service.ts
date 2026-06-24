import {
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserClientDto } from '../interfaces/external-services.interface';

@Injectable()
export class UsersClientService {
  constructor(private readonly configService: ConfigService) {}

  async findUserById(userId: string): Promise<UserClientDto | null> {
    return this.fetchJson<UserClientDto>(
      this.configService.get<string>('USERS_SERVICE_URL') ?? 'http://users:8000',
      `/users/${userId}`,
      'usuarios',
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
