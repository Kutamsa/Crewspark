import {
  Controller,
  Post,
  Body,
  Get,
  Param,
  Res,
  HttpStatus,
} from '@nestjs/common';
import { ShortLinkService } from './short-link.service.js';
import type { FastifyReply } from 'fastify';

@Controller()
export class ShortLinkController {
  constructor(private readonly shortLinkService: ShortLinkService) {}

  @Post('short-link')
  async createShortLink(@Body('url') url: string) {
    return this.shortLinkService.createShortLink(url);
  }

  @Get('s/:code')
  async redirect(@Param('code') code: string, @Res() res: FastifyReply) {
    const url = await this.shortLinkService.getOriginalUrl(code);
    return res.redirect(url);
  }
}
