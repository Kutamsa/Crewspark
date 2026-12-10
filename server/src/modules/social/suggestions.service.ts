import { Injectable } from '@nestjs/common';

@Injectable()
export class SuggestionsService {
  async getSuggestions(userId: string, limit = 10, page = 1) {
    return { users: [], total: 0 };
  }
}

