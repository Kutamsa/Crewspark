import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { OffersService } from './offers.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ReqUser } from '../auth/decorators/user.decorator.js';

@Controller('offers')
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Get('active')
  async getActive() {
    return this.offersService.findActive();
  }

  @Get('by-page')
  async getByPage(@Param('page') page: string) {
    return this.offersService.findByPage(page);
  }

  @Get('all')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'TEACHER')
  async getAll(@ReqUser() user: any) {
    return this.offersService.findAll(user.userId, user.role);
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    return this.offersService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'TEACHER')
  async create(@Body() data: any, @ReqUser() user: any) {
    return this.offersService.create(data, user.userId, user.role);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'TEACHER')
  async update(
    @Param('id') id: string,
    @Body() data: any,
    @ReqUser() user: any,
  ) {
    return this.offersService.update(id, data, user.userId, user.role);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN', 'TEACHER')
  async delete(@Param('id') id: string, @ReqUser() user: any) {
    return this.offersService.delete(id, user.userId, user.role);
  }

  @Post('claim/:offerId')
  @UseGuards(JwtAuthGuard)
  async claimOffer(@Req() req: any, @Param('offerId') offerId: string) {
    const userId = req.user.userId;
    return this.offersService.createOfferOrder(userId, offerId);
  }
}
