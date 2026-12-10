import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { MonitorService } from './monitor.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ReqUser } from '../auth/decorators/user.decorator.js';

import { TicketFiltersDto, UpdateTicketStatusDto, ReplyToTicketDto } from './dto/ticket-filters.dto.js';
import { ReportFiltersDto, ReportActionDto } from './dto/report-action.dto.js';
import { VerificationFiltersDto, ApproveVerificationDto, RejectVerificationDto } from './dto/verification-action.dto.js';
import { GigReportFiltersDto, CourseReportFiltersDto } from './dto/monitor-overview.dto.js';
import { AnalyticsTimeseriesDto } from './dto/analytics.dto.js';

@Controller('monitor')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'ADMIN', 'SUPER_ADMIN', 'monitor')
export class MonitorController {
  constructor(private readonly monitorService: MonitorService) {}

  // ━━━━━━━━━━━━━━━━━━━━
  // OVERVIEW STATS
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('overview-stats')
  async getOverviewStats() {
    return this.monitorService.getOverviewStats();
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // ANALYTICS TIMESERIES
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('analytics-timeseries')
  async getAnalyticsTimeseries(
    @Query(new ValidationPipe({ transform: true })) dto: AnalyticsTimeseriesDto,
  ) {
    return this.monitorService.getAnalyticsTimeseries(dto.months ?? 6);
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // DASHBOARD QUEUE
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('dashboard-queue')
  async getDashboardQueue() {
    return this.monitorService.getDashboardQueue();
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // SUPPORT TICKETS
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('support-tickets')
  async getTickets(@Query(new ValidationPipe({ transform: true })) filters: TicketFiltersDto) {
    return this.monitorService.getTickets(filters);
  }

  @Get('support-tickets/:id')
  async getTicketById(@Param('id') id: string) {
    return this.monitorService.getTicketById(id);
  }

  @Patch('support-tickets/:id/status')
  async updateTicketStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTicketStatusDto,
    @ReqUser() user: any,
  ) {
    return this.monitorService.updateTicketStatus(id, dto.status, user.userId || user._id, dto.note);
  }

  @Post('support-tickets/:id/reply')
  async replyToTicket(
    @Param('id') id: string,
    @Body() dto: ReplyToTicketDto,
    @ReqUser() user: any,
  ) {
    return this.monitorService.replyToTicket(id, dto.message, user.userId || user._id);
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // CONTENT MODERATION (REPORTS)
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('reports')
  async getReports(@Query(new ValidationPipe({ transform: true })) filters: ReportFiltersDto) {
    return this.monitorService.getReports(filters);
  }

  @Patch('reports/:id/action')
  async handleReportAction(
    @Param('id') id: string,
    @Body() dto: ReportActionDto,
    @ReqUser() user: any,
  ) {
    return this.monitorService.handleReportAction(id, dto.action, user.userId || user._id, dto.reason);
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // VERIFICATION CENTER
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('verifications')
  async getVerifications(@Query(new ValidationPipe({ transform: true })) filters: VerificationFiltersDto) {
    return this.monitorService.getVerifications(filters);
  }

  @Get('verifications/:id/timeline')
  async getVerificationTimeline(@Param('id') id: string) {
    return this.monitorService.getVerificationTimeline(id);
  }

  @Patch('verifications/:id/approve')
  async approveVerification(
    @Param('id') id: string,
    @Body() dto: ApproveVerificationDto,
    @ReqUser() user: any,
  ) {
    return this.monitorService.approveVerification(id, user.userId || user._id, dto.note, dto.type);
  }

  @Patch('verifications/:id/reject')
  async rejectVerification(
    @Param('id') id: string,
    @Body() dto: RejectVerificationDto,
    @ReqUser() user: any,
  ) {
    return this.monitorService.rejectVerification(id, dto.reason, user.userId || user._id, dto.type);
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // REPORTED GIGS
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('reported-gigs')
  async getReportedGigs(@Query(new ValidationPipe({ transform: true })) filters: GigReportFiltersDto) {
    return this.monitorService.getReportedGigs(filters);
  }

  @Patch('reported-gigs/:id/action')
  async handleGigAction(
    @Param('id') id: string,
    @Body('action') action: string,
    @ReqUser() user: any,
  ) {
    return this.monitorService.handleGigAction(id, action, user.userId || user._id);
  }

  // ━━━━━━━━━━━━━━━━━━━━
  // REPORTED COURSES
  // ━━━━━━━━━━━━━━━━━━━━
  @Get('reported-courses')
  async getReportedCourses(@Query(new ValidationPipe({ transform: true })) filters: CourseReportFiltersDto) {
    return this.monitorService.getReportedCourses(filters);
  }

  @Patch('reported-courses/:id/action')
  async handleCourseAction(
    @Param('id') id: string,
    @Body('action') action: string,
    @ReqUser() user: any,
  ) {
    return this.monitorService.handleCourseAction(id, action, user.userId || user._id);
  }
}
