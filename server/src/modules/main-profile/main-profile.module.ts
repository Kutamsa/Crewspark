import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MainProfileService } from './main-profile.service.js';
import { User, UserSchema } from '../../database/schemas/user.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [MainProfileService],
  exports: [MainProfileService],
})
export class MainProfileModule {}

