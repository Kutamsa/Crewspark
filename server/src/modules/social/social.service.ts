import { Injectable } from '@nestjs/common';

@Injectable()
export class SocialService {
  async getCounts(userId: string) {
    return { followers: 0, following: 0 };
  }

  async isFollowing(requesterId: string, targetId: string) {
    return false;
  }

  async isFollowPending(requesterId: string, targetId: string) {
    return false;
  }
}

