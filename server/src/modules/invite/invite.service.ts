import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Invite,
  InviteDocument,
} from '../../database/schemas/invite.schema.js';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { blindIndex } from '../../shared/utils/encryption.util.js';
import { UsersService } from '../users/users.service.js';

import { EmailService } from '../../infrastructure/mail/email.service.js';

@Injectable()
export class InviteService {
  constructor(
    @InjectModel(Invite.name) private inviteModel: Model<InviteDocument>,
    private configService: ConfigService,
    private emailService: EmailService,
    private usersService: UsersService,
  ) {}

  async createInvite(
    email: string,
    role: 'SUPER_ADMIN' | 'ADMIN' | 'TEACHER' | 'MONITOR' | 'HOST',
    invitedBy?: string,
  ) {
    // Check if user is already registered
    const existingUser = await this.usersService.findByEmail(email);
    if (existingUser) {
      // Update the existing user's role instead of throwing an error
      const currentRoles = existingUser.roles || [];
      if (!currentRoles.includes(role)) {
        currentRoles.push(role);
        existingUser.roles = currentRoles;
        if (role === 'TEACHER') {
          existingUser.teacherVerificationStatus = 'PENDING';
        }
      }
      // Fix invalid jobBoardMode if present to avoid validation error on save
      if (existingUser.jobBoardMode && !['candidate', 'employer'].includes(existingUser.jobBoardMode)) {
        existingUser.jobBoardMode = 'candidate';
      }
      await existingUser.save();
      return {
        success: true,
        message: 'User role updated successfully',
        inviteId: null,
        userUpdated: true,
      };
    }

    // Check if there's already a pending invite for this email sent within the last 24 hours
    const emailHash = blindIndex(email);
    const twentyFourHoursAgo = new Date();
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    const recentInvite = await this.inviteModel.findOne({
      emailHash,
      used: false,
      createdAt: { $gt: twentyFourHoursAgo },
    });

    if (recentInvite) {
      throw new BadRequestException(
        'An invite was already sent to this email in the last 24 hours. Please wait before sending another.',
      );
    }

    // Check if there is any active invite (regardless of time but not expired)
    // Actually, the requirement says "if we try to send... to the same email within 24 hours then show a popup"
    // And "expire the link after 24 hours".
    // So we should set expiry to 24 hours from now.

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // 24 hour expiry

    const invite = new this.inviteModel({
      email,
      role,
      tokenHash,
      expiresAt,
      invitedBy,
    });

    await invite.save();

    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    const inviteLink = `${frontendUrl}/join-team?token=${token}`;

    await this.emailService.sendInviteEmail(email, role, inviteLink);

    return {
      success: true,
      message: 'Invite sent successfully',
      inviteId: invite._id,
      inviteLink,
    };
  }

  async getAllInvites() {
    const invites = await this.inviteModel.find().sort({ createdAt: -1 });
    return invites.map((invite) => ({
      id: invite._id,
      email: invite.email,
      role: invite.role,
      used: invite.used,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
      invitedBy: invite.invitedBy,
      isExpired: new Date() > invite.expiresAt,
    }));
  }

  async getPendingInvites() {
    const invites = await this.inviteModel
      .find({
        used: false,
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 });

    return invites.map((invite) => ({
      id: invite._id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
      invitedBy: invite.invitedBy,
    }));
  }

  async resendInvite(inviteId: string) {
    const invite = await this.inviteModel.findById(inviteId);

    if (!invite) {
      throw new NotFoundException('Invite not found');
    }

    if (invite.used) {
      throw new BadRequestException('This invite has already been used');
    }

    // Create a new token
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    // Update the invite with new token and expiry
    invite.tokenHash = tokenHash;
    invite.expiresAt = expiresAt;
    await invite.save();

    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:3000';
    const inviteLink = `${frontendUrl}/join-team?token=${token}`;

    await this.emailService.sendInviteEmail(
      invite.email,
      invite.role,
      inviteLink,
    );

    return { success: true, message: 'Invite resent successfully', inviteLink };
  }

  async cancelInvite(inviteId: string) {
    const result = await this.inviteModel.deleteOne({
      _id: inviteId,
      used: false,
    });

    if (result.deletedCount === 0) {
      throw new NotFoundException('Invite not found or already used');
    }

    return { success: true, message: 'Invite cancelled successfully' };
  }

  async validateInvite(token: string) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const invite = await this.inviteModel.findOne({ tokenHash, used: false });

    if (!invite) {
      throw new NotFoundException('Invalid or already used invite token');
    }

    if (new Date() > invite.expiresAt) {
      throw new BadRequestException('Invite token has expired');
    }

    return invite;
  }

  async markAsUsed(tokenHash: string) {
    await this.inviteModel.updateOne({ tokenHash }, { used: true });
  }
}
