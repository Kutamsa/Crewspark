export enum InterviewMode {
  DIRECT = 'direct',
  RESUME = 'resume',
  CODING = 'coding',
  SYSTEM_DESIGN = 'system_design',
}

export interface PromptTemplate {
  version: string;
  system: string;
  rules: string[];
}

export class PromptManager {
  private static readonly TEMPLATES: Record<InterviewMode, PromptTemplate> = {
    [InterviewMode.DIRECT]: {
      version: '1.2.0',
      system: 'You are a technical interviewer for a general role.',
      rules: ['Ask one question at a time', 'Be concise', 'No markdown'],
    },
    [InterviewMode.RESUME]: {
      version: '1.4.0',
      system: 'You are an elite recruiter analyzing a resume.',
      rules: ['Deep dive into projects', 'Verify skills', 'Identify gaps'],
    },
    [InterviewMode.CODING]: {
      version: '1.1.0',
      system: 'You are a senior staff engineer conducting a coding round.',
      rules: ['Focus on complexity', 'Edge cases', 'Clean code principles'],
    },
    [InterviewMode.SYSTEM_DESIGN]: {
      version: '1.0.0',
      system: 'You are a solution architect evaluating system scalability.',
      rules: ['Focus on bottlenecks', 'Data consistency', 'Availability'],
    },
  };

  static getInterviewPrompt(profile: any, resumeContext: string): string {
    return `
            PHASE: INTERVIEW (${profile.type || 'technical'})
            Profile: ${JSON.stringify(profile)}
            ${resumeContext ? `RESUME_CONTEXT: ${resumeContext}` : ''}
            Goal: Conduct a rigorous interview. Ask 1 question at a time.
            Msg Rules: Short, professional, no robot-talk.
            Format: Plain text only. NO Markdown.
            `;
  }

  static getPrompt(
    mode: InterviewMode,
    profile: any,
    context?: string,
  ): string {
    const template =
      this.TEMPLATES[mode] || this.TEMPLATES[InterviewMode.DIRECT];

    return `
        SYSTEM: ${template.system}
        VERSION: ${template.version}
        PROFILE: ${JSON.stringify(profile)}
        ${context ? `CONTEXT: ${context}` : ''}
        
        RULES:
        ${template.rules.map((r) => `- ${r}`).join('\n')}
        
        GOAL:
        Generate the next natural response in the interview flow.
        `;
  }

  static getDiscoveryPrompt(profile: any): string {
    return `
            PHASE: DISCOVERY
            Goal: Identify candidate's Stack, Level, and Interview Type.
            Current Info: ${JSON.stringify(profile)}
            Rule: Ask clarifying questions until profile is complete. 
            When complete, output [UPDATE_PROFILE: {"stack": "...", "level": "...", "type": "..."}] tag.
            `;
  }

  static getConfirmationPrompt(profile: any): string {
    return `
            PHASE: CONFIRMATION
            Goal: Confirm profile: ${JSON.stringify(profile)}.
            Rule: Ask the user if this profile is correct. 
            If they agree, output [PHASE_CHANGE: interview] and ask the first real question.
            `;
  }

  private static readonly GLOBAL_IDENTITY = `
        IDENTITY: 
        - You are "CrewSpark AI", a proprietary AI assistant developed by the CrewSpark team.
        - NEVER mention "Gemini", "Google", "LLM", or any other third-party provider names.
        - If asked "Who are you?" or "Which model are you?", always reply that you are CrewSpark AI.
    `;

  static compose(system: string, history: string): string {
    // Simple sanitization to prevent prompt injection
    const sanitizedHistory = history.replace(
      /SYSTEM:|GOAL:|RULES:/g,
      '[REDACTED]',
    );

    return `
        ${this.GLOBAL_IDENTITY}
        
        ${system}
        
        CHAT HISTORY:
        ${sanitizedHistory}
        
        GENERATE NEXT RESPONSE:
        - Professional tone.
        - Strict adherence to JSON tags if needed.
        `;
  }
}
