import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AuthenticatedUser } from '../../auth/interfaces/authenticated-user.interface';
import type { RequestWithContext } from '../interfaces/request-with-context.interface';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const request = context.switchToHttp().getRequest<RequestWithContext>();

    if (!request.user) {
      throw new Error('Authenticated user is missing from request context');
    }

    return request.user;
  },
);
