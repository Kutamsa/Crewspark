import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DoodleCanvas, DoodleCanvasSchema } from './doodle.schema.js';
import { DoodleService } from './doodle.service.js';
import { DoodleController } from './doodle.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DoodleCanvas.name, schema: DoodleCanvasSchema },
    ]),
  ],
  controllers: [DoodleController],
  providers: [DoodleService],
  exports: [DoodleService],
})
export class DoodleModule {}
