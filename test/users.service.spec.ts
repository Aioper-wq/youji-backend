import { BadRequestException, NotFoundException } from '@nestjs/common';
import { UserRole, UserStatus, type User } from '@prisma/client';

import type { UserRepository } from '../src/users/repositories/user.repository';
import { UsersService } from '../src/users/users.service';

const user: User = {
  id: '0e384cb5-8018-446d-9baa-1c2031d714b2',
  userId: 'YJ23AEF190B21991E1C',
  phone: '13800138000',
  email: null,
  passwordHash: '$argon2id$test',
  avatar: null,
  nickname: '原昵称',
  signature: null,
  status: UserStatus.ACTIVE,
  role: UserRole.USER,
  currentFamilyId: null,
  createdAt: new Date('2026-08-15T00:00:00.000Z'),
  updatedAt: new Date('2026-08-15T00:00:00.000Z'),
  lastLoginAt: null,
  deletedAt: null,
};

describe('UsersService', () => {
  const userRepository = {
    findById: jest.fn(),
    updateProfile: jest.fn(),
  } as unknown as UserRepository;
  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new UsersService(userRepository);
  });

  it('returns the current profile without password hash or internal id', async () => {
    jest.mocked(userRepository.findById).mockResolvedValue(user);

    await expect(service.getCurrentUser(user.id)).resolves.toEqual({
      user_id: user.userId,
      phone: user.phone,
      email: user.email,
      avatar: user.avatar,
      nickname: user.nickname,
      signature: user.signature,
      current_family_id: null,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
      last_login_at: null,
    });
  });

  it('rejects an empty profile update', async () => {
    await expect(service.updateCurrentUser(user.id, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('returns not found when the current user no longer exists', async () => {
    jest.mocked(userRepository.findById).mockResolvedValue(null);

    await expect(service.getCurrentUser(user.id)).rejects.toBeInstanceOf(NotFoundException);
  });
});
