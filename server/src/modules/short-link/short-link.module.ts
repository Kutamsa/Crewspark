import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ShortLinkController } from './short-link.controller.js';
import { ShortLinkService } from './short-link.service.js';
import { ShortLink, ShortLinkSchema } from './schemas/short-link.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ShortLink.name, schema: ShortLinkSchema },
    ]),
  ],
  controllers: [ShortLinkController],
  providers: [ShortLinkService],
  exports: [ShortLinkService],
})
export class ShortLinkModule {}
