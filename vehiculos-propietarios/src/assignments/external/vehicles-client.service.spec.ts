import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { VehiclesClientService } from './vehicles-client.service';

describe('VehiclesClientService', () => {
  let service: VehiclesClientService;
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    const configService = {
      get: jest.fn().mockReturnValue('http://vehicles:3000'),
    } as unknown as ConfigService;
    service = new VehiclesClientService(configService);
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the vehicle when the service responds with 200', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'vehicle-1',
        plate: 'ABC-1234',
        active: true,
        tipo: 'car',
        clasification: 'ELECTRIC',
      }),
    } as Response);

    await expect(service.findVehicleById('vehicle-1')).resolves.toEqual({
      id: 'vehicle-1',
      plate: 'ABC-1234',
      active: true,
      tipo: 'car',
      clasification: 'ELECTRIC',
    });
  });

  it('returns null when the service responds with 404', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 404 } as Response);
    await expect(service.findVehicleById('missing')).resolves.toBeNull();
  });

  it('throws ServiceUnavailableException when fetch fails', async () => {
    fetchSpy.mockRejectedValue(new Error('network down'));
    await expect(service.findVehicleById('vehicle-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws ServiceUnavailableException when service responds with a non-404 error', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as Response);
    await expect(service.findVehicleById('vehicle-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('uses the fallback URL when VEHICLES_SERVICE_URL is not configured', async () => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const fallbackService = new VehiclesClientService(configService);
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'vehicle-1',
        plate: 'ABC-1234',
        active: true,
        tipo: 'car',
        clasification: 'ELECTRIC',
      }),
    } as Response);

    await expect(fallbackService.findVehicleById('vehicle-1')).resolves.toBeDefined();
  });
});
