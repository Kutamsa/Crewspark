import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { DoodleService } from './doodle.service.js';
import { JwtAuthGuard } from '../../modules/auth/guards/jwt-auth.guard.js';

@Controller('doodle')
@UseGuards(JwtAuthGuard)
export class DoodleController {
  constructor(private readonly doodleService: DoodleService) {}

  @Get(':canvasId')
  async getCanvas(@Param('canvasId') canvasId: string) {
    return this.doodleService.getCanvas(canvasId);
  }

  @Get('message/:messageId')
  async getCanvasByMessage(@Param('messageId') messageId: string) {
    return this.doodleService.getCanvasByMessageId(messageId);
  }
}
