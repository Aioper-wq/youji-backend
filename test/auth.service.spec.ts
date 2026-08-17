import { ConflictException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus, type User } from '@prisma/client';

import { AuthService } from '../src/auth/auth.service';
import type { RedisService } from '../src/redis/redis.service';
import type { UserRepository } from '../src/users/repositories/user.repository';

const createUser = (overrides: Partial<User> = {}): User => ({
  id: '0e384cb5-8018-446d-9baa-1c2031d714b2',
  userId: 'YJ23AEF190B21991E1C',
  phone: '13800138000',
  email: null,
  passwordHash: '$argon2id$test',
  avatar: null,
  avatarMediaAssetId: null,
  nickname: '探索者8000',
  signature: null,
  status: UserStatus.ACTIVE,
  role: UserRole.USER,
  currentFamilyId: null,
  createdAt: new Date('2026-08-15T00:00:00.000Z'),
  updatedAt: new Date('2026-08-15T00:00:00.000Z'),
  lastLoginAt: null,
  ...overrides,
  deletedAt: overrides.deletedAt ?? null,
});

describe('AuthService', () => {
  const userRepository = {
    findByPhoneOrEmail: jest.fn(),
    findByUserId: jest.fn(),
    create: jest.fn(),
    findByAccount: jest.fn(),
    updateLastLogin: jest.fn(),
    findById: jest.fn(),
  } as unknown as UserRepository;
  const jwtService = {
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
  } as unknown as JwtService;
  const configService = {
    getOrThrow: jest.fn((key: string) => {
      const values: Record<string, string | number> = {
        JWT_SECRET: 'access-secret-that-is-long-enough-for-testing',
        JWT_REFRESH_SECRET: 'refresh-secret-that-is-long-enough-for-testing',
        JWT_EXPIRES_IN: 900,
        JWT_REFRESH_EXPIRES_IN: 2592000,
      };
      return values[key];
    }),
  } as unknown as ConfigService;
  const redisService = {
    client: {
      set: jest.fn(),
      get: jest.fn(),
      del: jest.fn(),
    },
  } as unknown as RedisService;
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(userRepository, jwtService, configService, redisService);
    jest
      .mocked(jwtService.signAsync)
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
  });

  it('registers a new user with a permanent user id and creates a Redis session', async () => {
    const user = createUser();
    jest.mocked(userRepository.findByPhoneOrEmail).mockResolvedValue(null);
    jest.mocked(userRepository.findByUserId).mockResolvedValue(null);
    jest.mocked(userRepository.create).mockResolvedValue(user);

    const result = await service.register({ phone: '13800138000', password: 'safe-password-123' });

    const createdUserInput = jest.mocked(userRepository.create).mock.calls[0]?.[0];
    expect(createdUserInput?.userId).toMatch(/^YJ[A-F0-9]{18}$/);
    expect(createdUserInput?.phone).toBe('13800138000');
    expect(createdUserInput?.nickname).toBe('探索者8000');
    expect(createdUserInput?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(redisService.client.set).toHaveBeenCalledWith(
      expect.stringMatching(/^auth:session:/),
      user.id,
      'EX',
      2592000,
    );
    expect(result).toEqual({
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      token_type: 'Bearer',
      expires_in: 900,
    });
  });

  it('rejects duplicate registration before creating a password hash', async () => {
    jest.mocked(userRepository.findByPhoneOrEmail).mockResolvedValue(createUser());

    await expect(
      service.register({ phone: '13800138000', password: 'safe-password-123' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(userRepository.create).not.toHaveBeenCalled();
  });

  it('rejects password login when the account does not exist', async () => {
    jest.mocked(userRepository.findByAccount).mockResolvedValue(null);

    await expect(
      service.login({ account: '13800138000', password: 'safe-password-123' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('removes the server-side session on logout', async () => {
    await expect(
      service.logout({ id: 'user-db-id', userId: 'YJTEST', sessionId: 'session-id' }),
    ).resolves.toEqual({ logged_out: true });
    expect(redisService.client.del).toHaveBeenCalledWith('auth:session:session-id');
  });
});
