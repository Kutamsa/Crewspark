import { Controller, Get, UseGuards, Req, Logger } from '@nestjs/common';
import {
  ProfileInsightsService,
  ProfileInsights,
} from './profile-insights.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { SkipThrottle } from '@nestjs/throttler';

@Controller('profile-insights')
@UseGuards(JwtAuthGuard)
export class ProfileInsightsController {
  private readonly logger = new Logger(ProfileInsightsController.name);

  constructor(private readonly insightsService: ProfileInsightsService) {}

  @Get()
  @SkipThrottle()
  async getInsights(@Req() req) {
    try {
      return await this.insightsService.computeInsights(req.user.userId);
    } catch (error) {
      this.logger.error('Failed to compute profile insights:', error);
      return {
        profileCompletion: 0,
        resumeScore: 0,
        resumeUploaded: false,
        careerMatch: { role: 'Not enough data', percent: 0 },
        missingSkills: [],
        name: 'User',
        fullName: 'User',
        professional: {
          skills: [],
          jobTitle: '',
          company: '',
          yearsOfExp: '',
          employmentType: '',
        },
        recentApplications: [],
        upcomingInterview: null,
      };
    }
  }
}
