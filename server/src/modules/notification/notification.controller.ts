import {
  Controller,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { NotificationService } from './notification.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  async getNotifications(
    @Request() req,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.notificationService.getUserNotifications(
      req.user.userId || req.user.id,
      page,
      limit,
    );
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Request() req) {
    return this.notificationService.markAsRead(
      id,
      req.user.userId || req.user.id,
    );
  }

  @Patch('read-all')
  async markAllAsRead(@Request() req) {
    return this.notificationService.markAllAsRead(
      req.user.userId || req.user.id,
    );
  }

  @Delete(':id')
  async deleteNotification(
    @Param('id') id: string,
    @Request() req,
  ): Promise<any> {
    return this.notificationService.delete(id, req.user.userId || req.user.id);
  }

  @Delete()
  async deleteAll(@Request() req): Promise<any> {
    return this.notificationService.deleteAll(req.user.userId || req.user.id);
  }
}
