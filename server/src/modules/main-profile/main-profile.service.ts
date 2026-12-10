import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../database/schemas/user.schema.js';

@Injectable()
export class MainProfileService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) { }

  async getMyProfile(userId: string): Promise<UserDocument> {
    const user = await this.userModel.findById(userId).select('+email +phoneNumber');
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updateProfile(userId: string, updateData: any, ...args: any[]): Promise<UserDocument> {
    const updated = await this.userModel.findByIdAndUpdate(userId, { $set: updateData }, { new: true });
    if (!updated) {
      throw new NotFoundException('User not found');
    }
    return updated;
  }
}
