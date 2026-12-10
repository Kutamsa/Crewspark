import { Controller, Post, Body, Res, Sse } from '@nestjs/common';
import { CommunicationService } from './communication.service.js';
import { AiService } from '../ai/ai.service.js';
import { Observable, from, map } from 'rxjs';

@Controller('communication')
export class CommunicationController {
  constructor(
    private readonly communicationService: CommunicationService,
    private readonly aiService: AiService,
  ) {}

  @Post('practice')
  async analyzePractice(@Body() body: { prompt: string; response: string }) {
    return this.aiService.analyzePracticeResponse(body.prompt, body.response);
  }

  @Post('shadowing')
  async scoreShadowing(@Body() body: { target: string; userText: string }) {
    return this.aiService.scoreShadowing(body.target, body.userText);
  }

  @Post('presentation')
  async analyzePresentation(@Body() body: { text: string }) {
    return this.aiService.analyzePresentation(body.text);
  }

  @Post('roleplay/chat')
  async roleplayChat(
    @Body()
    body: {
      persona: string;
      context: string;
      userText: string;
      history: any[];
    },
  ) {
    // For simplicity, we are not streaming here yet, just returning the full text.
    // If streaming is needed, we'd use @Sse or response stream.
    // Given "HTTP requests" preference, a simple POST returning JSON is safest for now.
    // We'll gather the stream from AI service.

    let aiResponse = '';
    const stream = this.aiService.generateRoleplayResponseStream(
      { roleType: body.persona || 'custom', customPrompt: body.context },
      body.userText,
      body.history,
    );

    for await (const chunk of stream) {
      aiResponse += chunk;
    }

    return { role: body.persona, text: aiResponse };
  }
}
