import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

function buildHost(): {
  host: ArgumentsHost;
  statusMock: jest.Mock;
  jsonMock: jest.Mock;
} {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status: statusMock }) }),
  } as unknown as ArgumentsHost;
  return { host, statusMock, jsonMock };
}

describe('AllExceptionsFilter', () => {
  let filter: AllExceptionsFilter;

  beforeEach(() => {
    filter = new AllExceptionsFilter();
  });

  it('forwards the HttpException status and response body', () => {
    const { host, statusMock, jsonMock } = buildHost();
    const exception = new HttpException({ message: 'Not found' }, HttpStatus.NOT_FOUND);

    filter.catch(exception, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(jsonMock).toHaveBeenCalledWith(exception.getResponse());
  });

  it('returns 400 for a SyntaxError that carries status 400', () => {
    const { host, statusMock, jsonMock } = buildHost();
    const err = Object.assign(new SyntaxError('Unexpected token'), { status: 400 });

    filter.catch(err, host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: 'El cuerpo de la solicitud no es JSON válido',
      }),
    );
  });

  it('returns 500 for a SyntaxError without status 400', () => {
    const { host, statusMock } = buildHost();
    filter.catch(new SyntaxError('other syntax issue'), host);
    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
  });

  it('returns 500 for any unknown error', () => {
    const { host, statusMock, jsonMock } = buildHost();

    filter.catch(new Error('unexpected'), host);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 500, error: 'Internal Server Error' }),
    );
  });
});
