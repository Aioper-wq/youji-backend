import { ForbiddenException } from '@nestjs/common';
import { ExplorerType } from '@prisma/client';

import type { FamiliesService } from '../src/families/families.service';
import { RecordsService } from '../src/records/records.service';
import type { RecordDetail, RecordRepository } from '../src/records/repositories/record.repository';

const ownerUserId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const otherUserId = '1e384cb5-8018-446d-9baa-1c2031d714b2';

const recordDetail = (overrides: Partial<RecordDetail> = {}): RecordDetail =>
  ({
    id: 'record-db-id',
    recordId: 'record_1234567890ABCDEF',
    userId: ownerUserId,
    familyId: null,
    explorerId: 'e390c452-91d1-467a-9303-452a488a4a39',
    tripTaskId: 'b0e384cb5-8018-446d-9baa-1c2031d714b2',
    taskId: 'f0e384cb5-8018-446d-9baa-1c2031d714b2',
    placeId: 'a0e384cb5-8018-446d-9baa-1c2031d714b2',
    title: '湖北省博物馆探索',
    summary: null,
    completedDate: new Date('2026-08-16T00:00:00.000Z'),
    createdBy: ownerUserId,
    createdAt: new Date('2026-08-16T08:00:00.000Z'),
    updatedAt: new Date('2026-08-16T08:00:00.000Z'),
    deletedAt: null,
    user: { userId: 'YJOWNER' },
    family: null,
    explorer: {
      id: 'e390c452-91d1-467a-9303-452a488a4a39',
      name: '小鹿',
      type: ExplorerType.PERSONAL,
    },
    task: { taskId: 'task_1234567890ABCDEF12', title: '湖北省博物馆探索' },
    place: { placeId: 'place_1234567890ABCDEF1', name: '湖北省博物馆' },
    creator: { userId: 'YJOWNER' },
    answers: [],
    notes: [],
    media: [],
    ticket: null,
    ...overrides,
  }) as RecordDetail;

describe('RecordsService', () => {
  const recordRepository = {
    findActiveByRecordId: jest.fn(),
    listAccessibleForUser: jest.fn(),
    update: jest.fn(),
  } as unknown as RecordRepository;
  const familiesService = { assertActiveMembership: jest.fn() } as unknown as FamiliesService;
  let service: RecordsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new RecordsService(recordRepository, familiesService);
  });

  it('does not expose a private record to another user', async () => {
    jest.mocked(recordRepository.findActiveByRecordId).mockResolvedValue(recordDetail());

    await expect(service.getRecord(otherUserId, 'record_1234567890ABCDEF')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('returns a family record to an active family member', async () => {
    const familyRecord = recordDetail({
      familyId: 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
      family: { id: 'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73', name: '小鹿家庭' },
    });
    jest.mocked(recordRepository.findActiveByRecordId).mockResolvedValue(familyRecord);
    jest.mocked(familiesService.assertActiveMembership).mockResolvedValue({} as never);

    const result = await service.getRecord(otherUserId, 'record_1234567890ABCDEF');

    expect(familiesService.assertActiveMembership).toHaveBeenCalledWith(
      'e927ca81-14e1-4f8f-9cd2-1c76a70f5d73',
      otherUserId,
    );
    expect(result.family?.name).toBe('小鹿家庭');
  });
});
