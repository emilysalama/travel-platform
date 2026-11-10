import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

// Error shape: { statusCode, message, errors?: [{ field, message }], path, timestamp }
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string = 'Internal server error';
    let errors: { field: string; message: string }[] | undefined;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else {
        const b = body as any;
        message = Array.isArray(b.message) ? b.message.join(', ') : (b.message ?? exception.message);
        errors = b.errors;
      }
    } else if (exception?.code === 11000) {
      statusCode = HttpStatus.CONFLICT;
      const fields = Object.keys(exception.keyPattern ?? exception.keyValue ?? {});
      message = `Duplicate value for: ${fields.join(', ') || 'unique field'}`;
      errors = fields.map((field) => ({ field, message: `${field} already exists` }));
    } else if (exception?.name === 'CastError') {
      statusCode = HttpStatus.BAD_REQUEST;
      message = `Invalid value for ${exception.path}`;
    } else if (exception?.name === 'ValidationError' && exception.errors) {
      statusCode = HttpStatus.BAD_REQUEST;
      message = 'Validation failed';
      errors = Object.values<any>(exception.errors).map((e) => ({
        field: e.path,
        message: e.message,
      }));
    } else {
      this.logger.error(exception?.stack ?? String(exception));
    }

    const payload: Record<string, unknown> = { statusCode, message };
    if (errors?.length) payload.errors = errors;
    payload.path = req.url;
    payload.timestamp = new Date().toISOString();
    res.status(statusCode).json(payload);
  }
}
