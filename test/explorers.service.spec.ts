import { ExplorerStatus, ExplorerType, FamilyRole } from '@prisma/client';

import type { FamiliesService } from '../src/families/families.service';
import { ExplorersService } from '../src/explorers/explorers.service';
import type {
  ExplorerDetail,
  ExplorerRepository,
} from '../src/explorers/repositories/explorer.repository';

const ownerUserId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const familyId = 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73';

const explorerDetail = (overrides: Partial<ExplorerDetail> = {}): ExplorerDetail =>
  ({
    id: 'e390c452-91d1-467a-9303-452a488a4a39',
    userId: ownerUserId,
    familyId,
    name: '小鹿',
    avatar: null,
    birthday: new Date('2018-05-01T00:00:00.000Z'),
    type: ExplorerType.CHILD,
    status: ExplorerStatus.ACTIVE,
    createdAt: new Date('2026-08-16T00:00:00.000Z'),
    updatedAt: new Date('2026-08-16T00:00:00.000Z'),
    deletedAt: null,
    family: {
      id: familyId,
      name: '小鹿探索小队',
    },
    ...overrides,
  }) as ExplorerDetail;

describe('ExplorersService', () => {
  const explorerRepository = {
    create: jest.fn(),
    findActiveById: jest.fn(),
    findActiveByOwner: jest.fn(),
    findActiveByFamily: jest.fn(),
    update: jest.fn(),
  } as unknown as ExplorerRepository;
  const familiesService = {
    assertActiveMembership: jest.fn(),
    assertRole: jest.fn(),
  } as unknown as FamiliesService;
  let service: ExplorersService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ExplorersService(explorerRepository, familiesService);
  });

  it('creates a child profile without requiring a child user account', async () => {
    jest.mocked(explorerRepository.create).mockResolvedValue(explorerDetail());

    const result = await service.createExplorer(ownerUserId, {
      name: '小鹿',
      type: ExplorerType.CHILD,
      family_id: familyId,
      birthday: '2018-05-01',
    });

    expect(familiesService.assertActiveMembership).toHaveBeenCalledWith(familyId, ownerUserId);
    expect(explorerRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ownerUserId,
        familyId,
        type: ExplorerType.CHILD,
      }),
    );
    expect(result.type).toBe(ExplorerType.CHILD);
    expect(result.family?.family_id).toBe(familyId);
  });

  it('allows a family admin to update an explorer profile owned by another member', async () => {
    jest.mocked(explorerRepository.findActiveById).mockResolvedValue(explorerDetail());
    jest.mocked(explorerRepository.update).mockResolvedValue({
      ...explorerDetail(),
      name: '小鹿同学',
    });

    const result = await service.updateExplorer(
      'cfb70f5e-f765-449c-8d34-b4e24b8bc025',
      'e390c452-91d1-467a-9303-452a488a4a39',
      { name: '小鹿同学' },
    );

    expect(familiesService.assertRole).toHaveBeenCalledWith(
      familyId,
      'cfb70f5e-f765-449c-8d34-b4e24b8bc025',
      [FamilyRole.OWNER, FamilyRole.ADMIN],
    );
    expect(result.name).toBe('小鹿同学');
  });
});
