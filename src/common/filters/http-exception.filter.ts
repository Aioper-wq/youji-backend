import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

import type { RequestWithContext } from '../interfaces/request-with-context.interface';

interface ExceptionBody {
  message?: string | string[];
  code?: number;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const httpContext = host.switchToHttp();
    const response = httpContext.getResponse<Response>();
    const request = httpContext.getRequest<RequestWithContext>();
    const isHttpException = exception instanceof HttpException;
    const isPrismaKnownError = exception instanceof Prisma.PrismaClientKnownRequestError;
    const status = isHttpException
      ? exception.getStatus()
      : this.getPrismaStatus(exception, isPrismaKnownError);
    const body = isHttpException ? exception.getResponse() : undefined;
    const exceptionBody = typeof body === 'object' && body !== null ? (body as ExceptionBody) : {};
    const message = isPrismaKnownError
      ? this.getPrismaMessage(exception)
      : this.getMessage(body, status);
    const code = exceptionBody.code ?? this.getBusinessCode(status);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error({
        requestId: request.requestId,
        method: request.method,
        path: request.originalUrl,
        status,
        error: exception instanceof Error ? exception.stack : String(exception),
      });
    } else {
      this.logger.warn({
        requestId: request.requestId,
        method: request.method,
        path: request.originalUrl,
        status,
        message,
      });
    }

    response.status(status).json({
      code,
      message,
      data: null,
      request_id: request.requestId,
    });
  }

  private getMessage(body: string | object | undefined, status: number): string | string[] {
    if (typeof body === 'string') {
      return body;
    }

    if (body && typeof body === 'object' && 'message' in body) {
      const message = (body as ExceptionBody).message;
      if (message) {
        return message;
      }
    }

    return status >= HttpStatus.INTERNAL_SERVER_ERROR ? '服务器内部错误' : '请求失败';
  }

  private getBusinessCode(status: number): number {
    const codes: Record<number, number> = {
      [HttpStatus.BAD_REQUEST]: 40001,
      [HttpStatus.UNAUTHORIZED]: 40101,
      [HttpStatus.FORBIDDEN]: 40301,
      [HttpStatus.NOT_FOUND]: 40401,
      [HttpStatus.CONFLICT]: 40901,
      [HttpStatus.TOO_MANY_REQUESTS]: 42901,
    };

    return codes[status] ?? 50000;
  }

  private getPrismaStatus(exception: unknown, isPrismaKnownError: boolean): number {
    if (!isPrismaKnownError) {
      return HttpStatus.INTERNAL_SERVER_ERROR;
    }

    const prismaError = exception as Prisma.PrismaClientKnownRequestError;
    if (prismaError.code === 'P2002') {
      return HttpStatus.CONFLICT;
    }

    if (prismaError.code === 'P2025') {
      return HttpStatus.NOT_FOUND;
    }

    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private getPrismaMessage(exception: Prisma.PrismaClientKnownRequestError): string {
    if (exception.code === 'P2002') {
      return '数据已存在，不能重复创建';
    }

    if (exception.code === 'P2025') {
      return '请求的数据不存在或已失效';
    }

    return '数据库操作失败';
  }
}
