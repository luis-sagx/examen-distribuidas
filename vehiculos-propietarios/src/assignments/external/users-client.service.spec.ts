import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { UsersClientService } from './users-client.service';

describe('UsersClientService', () => {
  let service: UsersClientService;
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeEach(() => {
    const configService = {
      get: jest.fn().mockReturnValue('http://users:8000'),
    } as unknown as ConfigService;
    service = new UsersClientService(configService);
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the user when the service responds with 200', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        id_person: 'user-1',
        username: 'jdoe',
        active: true,
      }),
    } as Response);

    await expect(service.findUserById('user-1')).resolves.toEqual({
      id_person: 'user-1',
      username: 'jdoe',
      active: true,
    });
  });

  it('returns null when the service responds with 404', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 404 } as Response);
    await expect(service.findUserById('missing')).resolves.toBeNull();
  });

  it('throws ServiceUnavailableException when fetch fails', async () => {
    fetchSpy.mockRejectedValue(new Error('network down'));
    await expect(service.findUserById('user-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('throws ServiceUnavailableException when service responds with a non-404 error', async () => {
    fetchSpy.mockResolvedValue({ ok: false, status: 500 } as Response);
    await expect(service.findUserById('user-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('uses the fallback URL when USERS_SERVICE_URL is not configured', async () => {
    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;
    const fallbackService = new UsersClientService(configService);
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id_person: 'user-1', username: 'jdoe', active: true }),
    } as Response);

    await expect(fallbackService.findUserById('user-1')).resolves.toBeDefined();
  });
});
