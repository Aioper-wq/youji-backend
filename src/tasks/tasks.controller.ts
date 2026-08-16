import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TasksService, type TaskResponse } from './tasks.service';

@ApiTags('Task 探索任务')
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @ApiOperation({ summary: '浏览已发布的探索任务' })
  listTasks(@Query() query: ListTasksQueryDto): Promise<TaskResponse[]> {
    return this.tasksService.listTasks(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查看已发布的探索任务及问题' })
  @ApiParam({ name: 'id', example: 'task_A1B2C3D4E5F6', description: '任务公开 task_id' })
  getTask(@Param('id') taskId: string): Promise<TaskResponse> {
    return this.tasksService.getTask(taskId);
  }

  @Post()
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建官方探索任务（仅系统管理员）' })
  createTask(@Body() dto: CreateTaskDto): Promise<TaskResponse> {
    return this.tasksService.createTask(dto);
  }

  @Patch(':id')
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '修改官方探索任务（仅系统管理员）' })
  @ApiParam({ name: 'id', example: 'task_A1B2C3D4E5F6', description: '任务公开 task_id' })
  updateTask(@Param('id') taskId: string, @Body() dto: UpdateTaskDto): Promise<TaskResponse> {
    return this.tasksService.updateTask(taskId, dto);
  }
}
