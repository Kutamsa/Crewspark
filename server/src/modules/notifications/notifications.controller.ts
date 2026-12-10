import {
  Controller,
  Post,
  Delete,
  Body,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';
import { RegisterTokenDto } from './dto/register-token.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Throttle } from '@nestjs/throttler';
import { UnauthorizedException, Logger } from '@nestjs/common';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  /**
   * POST /notifications/register-token
   * Store FCM token mapped to the authenticated user.
   */
  @Post('register-token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ short: { limit: 10, ttl: 60000 } }) // Max 10 registrations per minute per user
  async registerToken(@Body() dto: RegisterTokenDto, @Req() req: any) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    if (!userId) {
      new Logger('NotificationsController').warn(
        `Registration failed: user context missing. req.user: ${JSON.stringify(req.user)}`,
      );
      throw new UnauthorizedException(
        'User not authenticated for notification registration',
      );
    }
    return this.notificationsService.registerToken(userId, dto);
  }

  /**
   * DELETE /notifications/token
   * Remove a specific FCM token (on logout or token refresh).
   */
  @Delete('token')
  @HttpCode(HttpStatus.OK)
  async removeToken(@Body() body: { token: string }, @Req() req: any) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    await this.notificationsService.removeToken(userId, body.token);
    return { success: true };
  }

  /**
   * DELETE /notifications/tokens
   * Remove all FCM tokens for the user (full logout).
   */
  @Delete('tokens')
  @HttpCode(HttpStatus.OK)
  async removeAllTokens(@Req() req: any) {
    const userId =
      req.user?.userId || req.user?.id || req.user?._id || req.user?.sub;
    await this.notificationsService.removeAllTokensForUser(userId);
    return { success: true };
  }
}
