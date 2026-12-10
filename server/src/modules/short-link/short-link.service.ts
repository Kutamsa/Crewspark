import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ShortLink, ShortLinkDocument } from './schemas/short-link.schema.js';
import * as crypto from 'crypto';

@Injectable()
export class ShortLinkService {
  constructor(
    @InjectModel(ShortLink.name)
    private shortLinkModel: Model<ShortLinkDocument>,
  ) {}

  private generateCode(length = 6): string {
    return crypto
      .randomBytes(Math.ceil(length * 0.75))
      .toString('base64')
      .replace(/[^a-zA-Z0-9]/g, '') // remove non-alphanumeric
      .substring(0, length);
  }

  async createShortLink(originalUrl: string): Promise<ShortLink> {
    // Check if URL already exists? Optional, but let's just make a new one for now to ensure uniqueness if intended for tracking.
    // Or we can return existing unique code.

    // For now, let's try to generate unique code
    let code = this.generateCode();
    let exists = await this.shortLinkModel.findOne({ code });
    while (exists) {
      code = this.generateCode();
      exists = await this.shortLinkModel.findOne({ code });
    }

    const shortLink = new this.shortLinkModel({
      code,
      originalUrl,
    });

    return shortLink.save();
  }

  async getOriginalUrl(code: string): Promise<string> {
    const link = await this.shortLinkModel.findOne({ code });
    if (!link) {
      throw new NotFoundException('Short link not found');
    }

    // Async increment visits (fire and forget or await)
    await this.shortLinkModel.updateOne(
      { _id: link._id },
      { $inc: { visits: 1 } },
    );

    return link.originalUrl;
  }
}
