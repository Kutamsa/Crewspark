import { MongoClient } from 'mongodb';
import { GoogleGenAI } from '@google/genai';
import { TextToSpeechClient } from '@google-cloud/text-to-speech';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI!;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GOOGLE_KEY_PATH = path.join(process.cwd(), 'config/tts-key.json');

if (!MONGODB_URI || !GEMINI_API_KEY) {
    console.error('Missing MONGODB_URI or GEMINI_API_KEY in .env');
    process.exit(1);
}

const genAI = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
const ttsClient = new TextToSpeechClient({
    keyFilename: GOOGLE_KEY_PATH,
});

async function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateSentences(difficulty: string, count: number): Promise<string[]> {
    const topics = [
        'Business', 'Travel', 'Technology', 'Daily Life', 'Health',
        'Education', 'Environment', 'Social Media', 'Food', 'Culture',
        'Workplace', 'Hobbies', 'Transportation', 'Weather', 'Family'
    ];

    const sentences: string[] = [];
    const batchSize = Math.min(count, 10);

    for (let i = 0; i < count; i += batchSize) {
        const topic = topics[Math.floor(Math.random() * topics.length)];
        const prompt = `Generate ${batchSize} unique, clear English sentences for shadowing practice.
    Difficulty: ${difficulty}
    Topic: ${topic}
    
    Requirements:
    - Idiomatic and natural rhythm.
    - No quotes, no explanations.
    - One sentence per line.
    - Keep variety high.`;

        try {
            const result = await genAI.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
            });

            const text = result.text || '';
            const lines = text.split('\n')
                .map(l => l.trim().replace(/^\d+\.\s*/, '').replace(/^"|"$/g, ''))
                .filter(l => l.length > 5);

            sentences.push(...lines);
            console.log(`Generated ${sentences.length}/${count} for ${difficulty}...`);
            await sleep(1000); // Throttling Gemini
        } catch (e) {
            console.error(`Error generating batch:`, e.message);
        }
    }

    return sentences.slice(0, count);
}

async function generateAudio(text: string): Promise<string> {
    const request = {
        input: { text },
        voice: { languageCode: 'en-US', name: 'en-US-Journey-F' },
        audioConfig: { audioEncoding: 'MP3' as const, speakingRate: 1.05 },
    };

    const [response] = await ttsClient.synthesizeSpeech(request);
    return Buffer.from(response.audioContent as Uint8Array).toString('base64');
}

async function run() {
    const client = new MongoClient(MONGODB_URI);
    try {
        await client.connect();
        const db = client.db();
        const collection = db.collection('shadowingchallenges');

        const difficulties = ['easy', 'medium', 'hard'];
        const targetCount = 300;
        const initialBatchSize = 15;

        console.log('--- Phase 1: Rapid Fill (first 15 for each) ---');
        for (const diff of difficulties) {
            const currentCount = await collection.countDocuments({ difficulty: diff });
            if (currentCount < initialBatchSize) {
                const needed = initialBatchSize - currentCount;
                console.log(`\nFilling initial ${needed} for ${diff}...`);
                const sentences = await generateSentences(diff, needed);
                for (const text of sentences) {
                    try {
                        const audio = await generateAudio(text);
                        await collection.insertOne({
                            text,
                            audio,
                            difficulty: diff,
                            isActive: true,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        });
                        process.stdout.write('.');
                        await sleep(800); // Throttling TTS
                    } catch (e) {
                        if (e.message.includes('Resource has been exhausted')) {
                            console.log('\nTTS Quota hit. Sleeping for 20s...');
                            await sleep(20000);
                        } else {
                            console.error(`\nError generating audio:`, e.message);
                        }
                    }
                }
            } else {
                console.log(`${diff} already has ${currentCount} items. Skipping Phase 1.`);
            }
        }

        console.log('\n--- Phase 2: Complete Population (Target 300 each) ---');
        let allDone = false;
        while (!allDone) {
            allDone = true;
            for (const diff of difficulties) {
                const count = await collection.countDocuments({ difficulty: diff });
                if (count < targetCount) {
                    allDone = false;
                    console.log(`\nBatching 10 more for ${diff} (${count}/${targetCount})...`);
                    const sentences = await generateSentences(diff, 10);
                    for (const text of sentences) {
                        try {
                            const audio = await generateAudio(text);
                            await collection.insertOne({
                                text,
                                audio,
                                difficulty: diff,
                                isActive: true,
                                createdAt: new Date(),
                                updatedAt: new Date(),
                            });
                            process.stdout.write('+');
                            await sleep(1500); // Safer delay
                        } catch (e) {
                            if (e.message.includes('Resource has been exhausted')) {
                                console.log('\nTTS Quota hit. Sleeping for 30s...');
                                await sleep(30000);
                            } else {
                                console.error(`\nError:`, e.message);
                            }
                        }
                    }
                }
            }
        }

        console.log('\n--- Population successfully completed! ---');

    } finally {
        await client.close();
    }
}

run().catch(console.error);
