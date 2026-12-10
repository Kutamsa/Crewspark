import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, isValidObjectId } from 'mongoose';
import { User, UserDocument } from '../../database/schemas/user.schema.js';
import { Resume, ResumeDocument } from '../../database/schemas/resume.schema.js';
import { AiGatewayService } from '../ai/gateway/ai-gateway.service.js';

export interface ProfileInsights {
  profileCompletion: number;
  resumeScore: number;
  resumeUploaded: boolean;
  careerMatch: { role: string; percent: number };
  missingSkills: string[];
  name: string;
  fullName: string;
  professional: {
    skills: string[];
    jobTitle: string;
    company: string;
    yearsOfExp: string;
    employmentType: string;
    isFresher?: boolean;
  };
  recentApplications: any[];
  upcomingInterview: any | null;
  photo?: string;
  mobile?: string;
  currentLocation?: string;
  education?: {
    degree: string;
    university: string;
    fieldOfStudy: string;
    graduationYear: string;
    gpa: string;
  };
}

const TOTAL_FIELDS = 18;

function computeProfileCompletion(user: UserDocument): number {
  const cd = user.candidateData || {};
  const fields: boolean[] = [
    !!user.firstName,
    !!user.lastName,
    !!user.phoneNumber,
    !!user.email,
    !!user.avatar,
    !!user.bio,
    !!user.professionalHeadline,
    !!user.location,
    !!user.city,
    !!user.state,
    !!(cd.skills && cd.skills.length > 0),
    !!cd.degree,
    !!cd.university,
    !!cd.fieldOfStudy,
    !!cd.currentJobTitle,
    !!cd.currentCompany,
    !!cd.yearsOfExp,
    !!cd.resumeUrl,
  ];
  const filled = fields.filter(Boolean).length;
  return Math.round((filled / TOTAL_FIELDS) * 100);
}

@Injectable()
export class ProfileInsightsService {
  private readonly logger = new Logger(ProfileInsightsService.name);

  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    @InjectModel(Resume.name) private resumeModel: Model<ResumeDocument>,
    private aiGateway: AiGatewayService,
  ) { }

  private insightsCache = new Map<string, { timestamp: number, data: ProfileInsights }>();

  async computeInsights(userId: string): Promise<ProfileInsights> {
    if (!isValidObjectId(userId)) {
      return this.emptyFallback();
    }

    const cached = this.insightsCache.get(userId);
    if (cached && Date.now() - cached.timestamp < 1000 * 60 * 60) {
      return cached.data;
    }

    const user = await this.userModel.findById(userId).select('+phoneNumber').lean();
    if (!user) return this.emptyFallback();

    const cd = (user as any).candidateData || {};

    const name = user.firstName || 'User';
    const fullName =
      `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'User';

    const profileCompletion = computeProfileCompletion(user as UserDocument);

    const resume = await (this.resumeModel as any)
      .findOne({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean();
    const resumeData = resume?.data || null;
    const resumeUploaded = !!resume;

    const userSkills = Array.isArray(cd.skills) ? cd.skills : [];

    let aiResult = {
      resumeScore: 0,
      careerMatch: { role: '', percent: 0 },
      missingSkills: [] as string[],
    };

    try {
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('AI generation timed out (exceeded 3s)')), 3000)
      );
      aiResult = await Promise.race([
        this.analyzeWithAI(userId, user, resumeData),
        timeoutPromise as Promise<any>
      ]);
    } catch (err) {
      this.logger.warn('AI analysis failed or timed out, using fallback', err instanceof Error ? err.message : err);
      aiResult = this.fallbackAI(userSkills, cd.currentJobTitle || '', cd.fieldOfStudy || '', cd.degree || '');
    }

    const professional = {
      skills: userSkills,
      jobTitle: cd.currentJobTitle || '',
      company: cd.currentCompany || '',
      yearsOfExp: cd.yearsOfExp || '',
      employmentType: cd.employmentType || '',
      isFresher: cd.isFresher || false,
    };

    const result = {
      profileCompletion,
      resumeScore: aiResult.resumeScore,
      resumeUploaded,
      careerMatch: aiResult.careerMatch,
      missingSkills: aiResult.missingSkills,
      name,
      fullName,
      professional,
      recentApplications: [],
      upcomingInterview: null,
      photo: user.avatar || undefined,
      mobile: user.phoneNumber || undefined,
      currentLocation: user.location || user.city || undefined,
      education:
        cd.degree || cd.university
          ? {
            degree: cd.degree || '',
            university: cd.university || '',
            fieldOfStudy: cd.fieldOfStudy || '',
            graduationYear: cd.graduationYear || '',
            gpa: cd.gpa || '',
          }
          : undefined,
    };
    this.insightsCache.set(userId, { timestamp: Date.now(), data: result });
    return result;
  }

  private fallbackAI(
    skills: string[],
    jobTitle = '',
    fieldOfStudy = '',
    degree = '',
  ): {
    resumeScore: number;
    careerMatch: { role: string; percent: number };
    missingSkills: string[];
  } {
    const hasSkills = skills.length > 0;

    const skillPool: Record<string, string[]> = {
      frontend: [
        'TypeScript',
        'Next.js',
        'Tailwind CSS',
        'GraphQL',
        'Testing Library',
        'Storybook',
      ],
      backend: [
        'TypeScript',
        'PostgreSQL',
        'Redis',
        'Docker',
        'GraphQL',
        'AWS',
        'CI/CD',
      ],
      fullstack: [
        'TypeScript',
        'PostgreSQL',
        'Docker',
        'AWS',
        'GraphQL',
        'Redis',
        'Testing',
      ],
      'data science': [
        'Python',
        'SQL',
        'Machine Learning',
        'TensorFlow',
        'Pandas',
        'Docker',
      ],
      devops: [
        'Docker',
        'Kubernetes',
        'Terraform',
        'AWS',
        'CI/CD',
        'Linux',
        'Monitoring',
      ],
      mobile: [
        'React Native',
        'TypeScript',
        'Swift',
        'Kotlin',
        'Firebase',
        'App Store',
      ],
      design: [
        'Figma',
        'Design Systems',
        'Prototyping',
        'User Research',
        'HTML/CSS',
        'Motion',
      ],
      product: [
        'Product Strategy',
        'User Research',
        'Analytics',
        'A/B Testing',
        'Roadmapping',
      ],
      ai: ['Python', 'PyTorch', 'LLMs', 'RAG', 'MLOps', 'Docker', 'SQL'],
      cs: ['Algorithms', 'System Design', 'Python', 'SQL', 'Git', 'Linux'],
    };

    const titleLower = (jobTitle || '').toLowerCase();
    let category = 'fullstack';
    if (
      titleLower.includes('front') ||
      titleLower.includes('ui') ||
      titleLower.includes('react')
    )
      category = 'frontend';
    else if (
      titleLower.includes('back') ||
      titleLower.includes('api') ||
      titleLower.includes('server')
    )
      category = 'backend';
    else if (
      titleLower.includes('data') ||
      titleLower.includes('ml') ||
      titleLower.includes('ai')
    )
      category = 'data science';
    else if (
      titleLower.includes('devops') ||
      titleLower.includes('sre') ||
      titleLower.includes('infra')
    )
      category = 'devops';
    else if (
      titleLower.includes('mobile') ||
      titleLower.includes('ios') ||
      titleLower.includes('android')
    )
      category = 'mobile';
    else if (
      titleLower.includes('design') ||
      titleLower.includes('ux') ||
      titleLower.includes('ui')
    )
      category = 'design';
    else if (titleLower.includes('product') || titleLower.includes('pm'))
      category = 'product';

    const fieldLower = (fieldOfStudy || '').toLowerCase();
    if (
      category === 'fullstack' &&
      (fieldLower.includes('computer') ||
        fieldLower.includes('software') ||
        fieldLower.includes('cs'))
    ) {
      category = 'cs';
    }

    const relevantSkills = skillPool[category] || skillPool.fullstack;
    const missing = relevantSkills.filter(
      (s) =>
        !skills.some((existing) => existing.toLowerCase() === s.toLowerCase()),
    );

    const role =
      category === 'cs'
        ? 'Software Engineer'
        : category === 'frontend'
          ? 'Frontend Engineer'
          : category === 'backend'
            ? 'Backend Engineer'
            : category === 'data science'
              ? 'Data Scientist'
              : category === 'devops'
                ? 'DevOps Engineer'
                : category === 'mobile'
                  ? 'Mobile Developer'
                  : category === 'design'
                    ? 'Product Designer'
                    : category === 'product'
                      ? 'Product Manager'
                      : category === 'ai'
                        ? 'AI/ML Engineer'
                        : 'Full-Stack Developer';

    return {
      resumeScore: hasSkills ? 35 : 0,
      careerMatch: {
        role: hasSkills ? role : '',
        percent: hasSkills ? Math.min(50, 20 + skills.length * 3) : 0,
      },
      missingSkills: missing.slice(0, 8),
    };
  }

  private async analyzeWithAI(
    userId: string,
    user: any,
    resumeData: any,
  ): Promise<{
    resumeScore: number;
    careerMatch: { role: string; percent: number };
    missingSkills: string[];
  }> {
    const cd = user.candidateData || {};

    const profileSummary = JSON.stringify({
      firstName: user.firstName,
      lastName: user.lastName,
      bio: user.bio || '',
      professionalHeadline: user.professionalHeadline || '',
      location: user.location || '',
      skills: cd.skills || [],
      degree: cd.degree || '',
      university: cd.university || '',
      fieldOfStudy: cd.fieldOfStudy || '',
      graduationYear: cd.graduationYear || '',
      gpa: cd.gpa || '',
      currentJobTitle: cd.currentJobTitle || '',
      currentCompany: cd.currentCompany || '',
      yearsOfExp: cd.yearsOfExp || '',
      employmentType: cd.employmentType || '',
      isFresher: cd.isFresher || false,
    });

    const resumeText = resumeData
      ? JSON.stringify(resumeData).slice(0, 8000)
      : 'No resume uploaded';

    const prompt = `You are an AI career advisor analyzing a user's profile and resume. Return ONLY valid JSON with no markdown, no explanation.

Analyze this professional profile and resume data:

## Profile
${profileSummary}

## Resume Data
${resumeText}

Return a JSON object with exactly these fields:
{
  "resumeScore": <number 0-100>,
  "careerMatch": { "role": "<best fitting job title>", "percent": <number 0-100> },
  "missingSkills": ["<skill 1>", "<skill 2>", ...]
}

### Guidelines:
- **resumeScore**: Rate the resume/profile strength (completeness, relevance of skills, experience, education). 0 = no data, 100 = exceptional.
- **careerMatch.role**: Predict the single most suitable job role based on their skills, education, and experience.
- **careerMatch.percent**: How well their profile matches that role (0-100).
- **missingSkills**: List 3-8 important skills they should add to improve their profile for their target career path. Be specific and practical.
- If no resume exists, base analysis only on profile fields and skills. Score lower if limited data.`;

    const result = await this.aiGateway.generateTextSimple(
      userId,
      'profile-insights',
      prompt,
    );

    const text = result.cleanText.trim();
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd === -1) {
      return this.fallbackAI(
        cd.skills || [],
        cd.currentJobTitle || '',
        cd.fieldOfStudy || '',
        cd.degree || '',
      );
    }

    const parsed = JSON.parse(text.slice(jsonStart, jsonEnd + 1));

    return {
      resumeScore:
        typeof parsed.resumeScore === 'number'
          ? Math.max(0, Math.min(100, parsed.resumeScore))
          : 0,
      careerMatch: {
        role:
          typeof parsed.careerMatch?.role === 'string'
            ? parsed.careerMatch.role
            : '',
        percent:
          typeof parsed.careerMatch?.percent === 'number'
            ? Math.max(0, Math.min(100, parsed.careerMatch.percent))
            : 0,
      },
      missingSkills: Array.isArray(parsed.missingSkills)
        ? parsed.missingSkills.slice(0, 15)
        : [],
    };
  }

  private emptyFallback(): ProfileInsights {
    return {
      profileCompletion: 0,
      resumeScore: 0,
      resumeUploaded: false,
      careerMatch: { role: 'Not enough data', percent: 0 },
      missingSkills: [],
      name: 'User',
      fullName: 'User',
      professional: {
        skills: [],
        jobTitle: '',
        company: '',
        yearsOfExp: '',
        employmentType: '',
      },
      recentApplications: [],
      upcomingInterview: null,
    };
  }
}
