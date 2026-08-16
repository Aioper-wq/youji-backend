import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import type { RequestWithContext } from '../interfaces/request-with-context.interface';
import { UserRepository } from '../../users/repositories/user.repository';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly userRepository: UserRepository) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const userId = request.user?.id;
    if (!userId) {
      throw new ForbiddenException('需要管理员权限');
    }

    const user = await this.userRepository.findById(userId);
    if (!user || user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('需要管理员权限');
    }

    return true;
  }
}
