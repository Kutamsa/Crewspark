import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Param,
  Body,
  Request,
  UseGuards,
} from '@nestjs/common';
import { MeetingsService } from './meetings.service.js';
import { CreateMeetingDto } from './dto/create-meeting.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MeetingStatus } from './schemas/meeting.schema.js';

@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Post()
  create(@Request() req, @Body() dto: CreateMeetingDto) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.create(dto, userId);
  }

  @Get()
  getMine(@Request() req) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.getForUser(userId);
  }

  @Get('notifications')
  getNotifications(@Request() req) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.getNotifications(userId);
  }

  @Get('notifications/unread-count')
  getUnreadCount(@Request() req) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.getUnreadCount(userId);
  }

  @Patch('notifications/read-all')
  markAllRead(@Request() req) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.markAllNotificationsRead(userId);
  }

  @Patch('notifications/:id/read')
  markRead(@Param('id') id: string) {
    return this.meetingsService.markNotificationRead(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.meetingsService.findById(id);
  }

  @Delete(':id')
  cancel(@Param('id') id: string, @Request() req) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    return this.meetingsService.cancel(id, userId);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body('status') status: MeetingStatus) {
    return this.meetingsService.updateStatus(id, status);
  }
}
