import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExplorerType, FamilyRole } from '@prisma/client';

import { FamiliesService } from '../families/families.service';
import { CreateExplorerDto } from './dto/create-explorer.dto';
import { ListExplorersQueryDto } from './dto/list-explorers-query.dto';
import { UpdateExplorerDto } from './dto/update-explorer.dto';
import { ExplorerRepository, type ExplorerDetail } from './repositories/explorer.repository';

export interface ExplorerResponse {
  explorer_id: string;
  name: string;
  avatar: string | null;
  birthday: Date | null;
  type: ExplorerType;
  family: {
    family_id: string;
    name: string;
  } | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class ExplorersService {
  constructor(
    private readonly explorerRepository: ExplorerRepository,
    private readonly familiesService: FamiliesService,
  ) {}

  async createExplorer(userId: string, dto: CreateExplorerDto): Promise<ExplorerResponse> {
    if (dto.family_id) {
      await this.familiesService.assertActiveMembership(dto.family_id, userId);
    }

    const explorer = await this.explorerRepository.create({
      userId,
      familyId: dto.family_id,
      name: dto.name,
      avatar: dto.avatar || null,
      birthday: dto.birthday ? new Date(dto.birthday) : null,
      type: dto.type,
    });

    return this.toResponse(explorer);
  }

  async listExplorers(userId: string, query: ListExplorersQueryDto): Promise<ExplorerResponse[]> {
    if (query.family_id) {
      await this.familiesService.assertActiveMembership(query.family_id, userId);
      const explorers = await this.explorerRepository.findActiveByFamily(query.family_id);
      return explorers.map((explorer) => this.toResponse(explorer));
    }

    const explorers = await this.explorerRepository.findActiveByOwner(userId);
    return explorers.map((explorer) => this.toResponse(explorer));
  }

  async getExplorer(userId: string, explorerId: string): Promise<ExplorerResponse> {
    const explorer = await this.getAccessibleExplorer(userId, explorerId);
    return this.toResponse(explorer);
  }

  async getAccessibleExplorer(userId: string, explorerId: string): Promise<ExplorerDetail> {
    const explorer = await this.requireExplorer(explorerId);
    await this.assertCanView(explorer, userId);
    return explorer;
  }

  async updateExplorer(
    userId: string,
    explorerId: string,
    dto: UpdateExplorerDto,
  ): Promise<ExplorerResponse> {
    const explorer = await this.requireExplorer(explorerId);
    await this.assertCanManage(explorer, userId);

    const data = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.avatar !== undefined ? { avatar: dto.avatar || null } : {}),
      ...(dto.birthday !== undefined ? { birthday: new Date(dto.birthday) } : {}),
      ...(dto.type !== undefined ? { type: dto.type } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    const updatedExplorer = await this.explorerRepository.update(explorer.id, data);
    return this.toResponse(updatedExplorer);
  }

  private async requireExplorer(explorerId: string): Promise<ExplorerDetail> {
    const explorer = await this.explorerRepository.findActiveById(explorerId);
    if (!explorer) {
      throw new NotFoundException('探索者档案不存在');
    }

    return explorer;
  }

  private async assertCanView(explorer: ExplorerDetail, userId: string): Promise<void> {
    if (explorer.userId === userId) {
      return;
    }

    if (explorer.familyId) {
      await this.familiesService.assertActiveMembership(explorer.familyId, userId);
      return;
    }

    throw new ForbiddenException('无权查看该探索者档案');
  }

  private async assertCanManage(explorer: ExplorerDetail, userId: string): Promise<void> {
    if (explorer.userId === userId) {
      return;
    }

    if (!explorer.familyId) {
      throw new ForbiddenException('无权修改该探索者档案');
    }

    await this.familiesService.assertRole(explorer.familyId, userId, [
      FamilyRole.OWNER,
      FamilyRole.ADMIN,
    ]);
  }

  private toResponse(explorer: ExplorerDetail): ExplorerResponse {
    return {
      explorer_id: explorer.id,
      name: explorer.name,
      avatar: explorer.avatar,
      birthday: explorer.birthday,
      type: explorer.type,
      family: explorer.family
        ? {
            family_id: explorer.family.id,
            name: explorer.family.name,
          }
        : null,
      created_at: explorer.createdAt,
      updated_at: explorer.updatedAt,
    };
  }
}
