import { Module } from '@nestjs/common';
import { SocialService } from './social.service.js';
import { SuggestionsService } from './suggestions.service.js';

@Module({
  providers: [SocialService, SuggestionsService],
  exports: [SocialService, SuggestionsService],
})
export class SocialModule {}

