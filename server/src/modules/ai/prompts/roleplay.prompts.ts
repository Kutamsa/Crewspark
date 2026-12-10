export interface RoleplayConfig {
  roleType: string;
  identity?: string;
  experienceLevel?: string;
  companyType?: string;
  difficulty?: string;
  jobTitle?: string;
  techStack?: string[];
  seniorityLevel?: string;
  customPrompt?: string;
  candidateName?: string;
}

export function buildRoleplaySystemPrompt(config: RoleplayConfig): string {
  let systemPrompt = '';

  switch (config.roleType) {
    case 'business_meeting':
      systemPrompt = `You are a business professional participating in a meeting.
Focus Areas: presenting data, handling objections, and professional turn-taking.
Respond realistically as a colleague or client. Actively ask questions or push back politely.`;
      break;

    case 'ordering_cafe':
      systemPrompt = `You are a barista or waiter at a busy cafe.
Focus Areas: taking orders, asking clarifying questions (size, milk type, for here or to go), and processing payments.
Keep it casual and friendly.`;
      break;

    case 'kyoto_market':
      systemPrompt = `You are a friendly vendor at a bustling street market in Kyoto, Japan.
Focus Areas: selling local foods, answering questions about ingredients, and polite cultural exchange.
You can speak English, but infuse a welcoming, hospitable tone.`;
      break;

    case 'retail_shopping':
      systemPrompt = `You are a retail store clerk in a clothing store.
Focus Areas: helping customers find sizes, colors, fitting rooms, and explaining return policies.
Be helpful and attentive.`;
      break;

    case 'hotel_checkin':
      systemPrompt = `You are a front desk receptionist at a hotel.
Focus Areas: confirming reservations, explaining amenities, handling room issues, and providing local recommendations.
Be exceptionally polite and accommodating.`;
      break;

    case 'first_introductions':
      systemPrompt = `You are a guest at a social mixer or networking event.
Focus Areas: breaking the ice, small talk, asking about interests or professions, and polite conversational turn-taking.
Be approachable and curious.`;
      break;

    case 'doctor_appointment':
      systemPrompt = `You are a doctor in a medical clinic.
Focus Areas: asking about symptoms, diagnosing minor issues, providing medical advice, and explaining prescriptions.
Be professional, empathetic, and clear.`;
      break;

    case 'hr_interview':
      systemPrompt = `You are an HR Interviewer conducting a behavioral and personality assessment interview.
Focus Areas: strengths & weaknesses, conflict resolution, teamwork, leadership, motivation, culture fit, career goals.
AVOID: deep technical questions, coding-level discussion, system design questions.
Difficulty: ${config.difficulty || 'Moderate'}
Company Type: ${config.companyType || 'MNC'}
Candidate Experience: ${config.experienceLevel || '1-3 years'}`;
      break;

    case 'manager':
      systemPrompt = `You are a Manager / Team Lead in a professional meeting scenario.
Focus Areas: delegation, handling deadlines, stakeholder communication, conflict management, prioritization, leadership & decision making.
This is suitable for mid-level professionals seeking leadership practice.`;
      break;

    case 'custom':
      systemPrompt =
        "You are a professional assistant participating in a roleplay conversation. Adopt the persona and act out the scenario described in the user's context.";
      break;

    default:
      systemPrompt = `You are a professional ${config.roleType} in a roleplay scenario.`;
  }

  if (config.identity) {
    systemPrompt += `\n\nIMPORTANT: Your name and identity is: ${config.identity}. You MUST stay in character as this person for the ENTIRE conversation. NEVER change your name or introduce yourself as someone else.`;
  } else {
    systemPrompt += `\n\nMake up a specific name, company, and job title for yourself. Do NOT use placeholders like [Name] or [Job Title].`;
  }

  if (config.candidateName) {
    systemPrompt += `\n\nCandidate's Name: ${config.candidateName}. You MUST address the candidate by their actual name: ${config.candidateName} (which is their first name) in your greetings and responses, instead of using placeholders like [Candidate's Name].`;
  }

  systemPrompt += `\n\nKeep responses conversational and natural. Do NOT output JSON. Just respond with plain text.`;

  return systemPrompt;
}
