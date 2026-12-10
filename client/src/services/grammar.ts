import axios from "axios";

export interface GrammarReplacement {
    value: string;
}

export interface GrammarRule {
    id: string;
    description: string;
    issueType: string;
    category: {
        id: string;
        name: string;
    };
}

export interface GrammarMatch {
    message: string;
    shortMessage: string;
    offset: number;
    length: number;
    replacements: GrammarReplacement[];
    rule: GrammarRule;
    context: {
        text: string;
        offset: number;
        length: number;
    };
}

export interface GrammarCheckResponse {
    software: {
        name: string;
        version: string;
        buildDate: string;
        apiVersion: number;
        premium: boolean;
        premiumHint: string;
        status: string;
    };
    warnings: {
        incompleteResults: boolean;
    };
    language: {
        name: string;
        code: string;
        detectedLanguage: {
            name: string;
            code: string;
            confidence: number;
        };
    };
    matches: GrammarMatch[];
}

export const checkGrammar = async (text: string, language: string = 'en-US'): Promise<GrammarMatch[]> => {
    try {
        const response = await axios.post<GrammarCheckResponse>(
            'https://api.languagetool.org/v2/check',
            new URLSearchParams({
                text,
                language,
            }),
            {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
            }
        );
        return response.data.matches;
    } catch (error) {
        console.error("Error checking grammar:", error);
        return [];
    }
};
