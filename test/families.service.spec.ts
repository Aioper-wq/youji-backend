import { ForbiddenException } from '@nestjs/common';
import {
  FamilyMemberStatus,
  FamilyRole,
  FamilyStatus,
  UserRole,
  UserStatus,
  type User,
} from '@prisma/client';

import type { UserRepository } from '../src/users/repositories/user.repository';
import { FamiliesService } from '../src/families/families.service';
import type {
  FamilyDetail,
  FamilyRepository,
} from '../src/families/repositories/family.repository';

const owner: User = {
  id: '0e384cb5-8018-446d-9baa-1c2031d714b2',
  userId: 'YJ23AEF190B21991E1C',
  phone: '13800138000',
  email: null,
  passwordHash: '$argon2id$test',
  avatar: null,
  avatarMediaAssetId: null,
  nickname: '家庭所有者',
  signature: null,
  status: UserStatus.ACTIVE,
  role: UserRole.USER,
  currentFamilyId: 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
  createdAt: new Date('2026-08-16T00:00:00.000Z'),
  updatedAt: new Date('2026-08-16T00:00:00.000Z'),
  lastLoginAt: null,
  deletedAt: null,
};

const familyDetail = (): FamilyDetail =>
  ({
    id: 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
    name: '小鹿探索小队',
    avatar: null,
    ownerUserId: owner.id,
    status: FamilyStatus.ACTIVE,
    createdAt: new Date('2026-08-16T00:00:00.000Z'),
    updatedAt: new Date('2026-08-16T00:00:00.000Z'),
    deletedAt: null,
    owner: {
      userId: owner.userId,
      nickname: owner.nickname,
      avatar: owner.avatar,
    },
    members: [
      {
        id: '234b920a-6f37-4c0d-ae7b-010cd708d053',
        familyId: 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
        userId: owner.id,
        role: FamilyRole.OWNER,
        status: FamilyMemberStatus.ACTIVE,
        joinedAt: new Date('2026-08-16T00:00:00.000Z'),
        createdAt: new Date('2026-08-16T00:00:00.000Z'),
        updatedAt: new Date('2026-08-16T00:00:00.000Z'),
        deletedAt: null,
        user: {
          userId: owner.userId,
          nickname: owner.nickname,
          avatar: owner.avatar,
        },
      },
    ],
  }) as FamilyDetail;

describe('FamiliesService', () => {
  const familyRepository = {
    createWithOwner: jest.fn(),
    findCurrentByUserId: jest.fn(),
    findActiveMembership: jest.fn(),
    updateFamily: jest.fn(),
    addMember: jest.fn(),
  } as unknown as FamilyRepository;
  const userRepository = {
    findActiveByUserId: jest.fn(),
  } as unknown as UserRepository;
  const chatService = {
    publishFamilyMemberJoined: jest.fn(),
    publishFamilyMemberLeft: jest.fn(),
  };
  let service: FamiliesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FamiliesService(familyRepository, userRepository, chatService as never);
  });

  it('creates a family with the requesting user as owner', async () => {
    jest.mocked(familyRepository.createWithOwner).mockResolvedValue(familyDetail());

    const result = await service.createFamily(owner.id, { name: '小鹿探索小队' });

    expect(familyRepository.createWithOwner).toHaveBeenCalledWith({
      ownerUserId: owner.id,
      name: '小鹿探索小队',
      avatar: undefined,
    });
    expect(result.owner_user_id).toBe(owner.userId);
    expect(result.members).toHaveLength(1);
    expect(result.members[0]?.role).toBe(FamilyRole.OWNER);
  });

  it('allows owner to update family details', async () => {
    jest.mocked(familyRepository.findCurrentByUserId).mockResolvedValue(familyDetail());
    jest
      .mocked(familyRepository.findActiveMembership)
      .mockResolvedValue(familyDetail().members[0] ?? null);
    jest.mocked(familyRepository.updateFamily).mockResolvedValue({
      ...familyDetail(),
      name: '更新后的家庭名称',
    });

    const result = await service.updateCurrentFamily(owner.id, { name: '更新后的家庭名称' });

    expect(familyRepository.updateFamily).toHaveBeenCalledWith(
      'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
      { name: '更新后的家庭名称' },
    );
    expect(result.name).toBe('更新后的家庭名称');
  });

  it('does not let an admin add another admin', async () => {
    const adminMembership = {
      ...familyDetail().members[0],
      role: FamilyRole.ADMIN,
    };
    jest.mocked(familyRepository.findCurrentByUserId).mockResolvedValue(familyDetail());
    jest.mocked(familyRepository.findActiveMembership).mockResolvedValue(adminMembership);

    await expect(
      service.addMemberToCurrentFamily(owner.id, {
        user_id: 'YJ23AEF190B21991E1C',
        role: FamilyRole.ADMIN,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
