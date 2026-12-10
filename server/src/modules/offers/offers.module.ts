import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OffersService } from './offers.service.js';
import { OffersController } from './offers.controller.js';
import { Offer, OfferSchema } from '../../database/schemas/offer.schema.js';
import { Course, CourseSchema } from '../../database/schemas/course.schema.js';
import { Order, OrderSchema } from '../../database/schemas/order.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Offer.name, schema: OfferSchema },
      { name: Course.name, schema: CourseSchema },
      { name: Order.name, schema: OrderSchema },
    ]),
  ],
  controllers: [OffersController],
  providers: [OffersService],
  exports: [OffersService],
})
export class OffersModule {}
