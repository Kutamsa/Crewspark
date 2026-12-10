import { Logger } from '@nestjs/common';
import { z } from 'zod';

/**
 * Zod schemas for structured AI outputs
 */
export const InterviewTurnSchema = z.object({
  cleanText: z.string().min(1),
  tags: z
    .object({
      phase: z.string().optional(),
      profile: z.record(z.string(), z.any()).optional(),
      completed: z.boolean().optional(),
      evaluations: z.array(z.string()).optional(),
    })
    .optional()
    .default({}),
});

export type ValidatedResponse = z.infer<typeof InterviewTurnSchema>;

export class ResponseValidator {
  private static readonly logger = new Logger(ResponseValidator.name);

  /**
   * Parse and sanitize raw AI response
   */
  static validate(rawText: string): ValidatedResponse {
    if (!rawText) {
      return {
        cleanText:
          "I'm sorry, I encountered an empty response. Let's try again.",
        tags: {},
      };
    }

    try {
      // 1. Sanitize: Remove markdown code blocks if AI wrapped it
      const cleanRaw = rawText.replace(/```json|```/g, '').trim();

      // 2. Extraction: Pull tags if present (e.g., [UPDATE_PROFILE: {...}])
      const tags: any = {};

      // Phase Change
      const phaseMatch = cleanRaw.match(/\[PHASE_CHANGE:\s*([^\]]+)\]/);
      if (phaseMatch) tags.phase = phaseMatch[1].trim();

      // Profile Update
      const profileMatch = cleanRaw.match(/\[UPDATE_PROFILE:\s*({[^\]]+})\]/);
      if (profileMatch) {
        try {
          tags.profile = JSON.parse(profileMatch[1]);
        } catch (e) {
          this.logger.warn('Failed to parse profile tag JSON');
        }
      }

      // Completed tag
      if (cleanRaw.includes('[COMPLETED]')) tags.completed = true;

      // 3. Clean Text Body: Remove the bracketed tags from user-facing text
      const userFacingText = cleanRaw
        .replace(/\[PHASE_CHANGE:[^\]]+\]/g, '')
        .replace(/\[UPDATE_PROFILE:[^\]]+\]/g, '')
        .replace(/\[COMPLETED\]/g, '')
        .trim();

      // 4. Validate with Zod
      return InterviewTurnSchema.parse({
        cleanText: userFacingText || "I'm sorry, could you repeat that?",
        tags,
      });
    } catch (error) {
      this.logger.error(
        `Validation Failed: ${error.message} | Raw: ${rawText.slice(0, 50)}...`,
      );
      // Fallback safety
      return {
        cleanText:
          "I'm having a bit of trouble processing that. Let's continue.",
        tags: {},
      };
    }
  }

  /**
   * Reject Prompt Leaks / System Instructions
   */
  static detectLeak(text: string): boolean {
    const triggers = [
      'SYSTEM:',
      'As an AI',
      'My instructions',
      'The rules I must follow',
    ];
    return triggers.some((t) => text.includes(t));
  }
}
