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

async function generateQuestions(topic: string, count: number): Promise<string[]> {
    const questions: string[] = [];
    const batchSize = Math.min(count, 10);

    for (let i = 0; i < count; i += batchSize) {
        const prompt = `Generate ${batchSize} unique, engaging English conversation starters or interview questions.
    Topic: ${topic}
    
    Requirements:
    - Clear and concise English.
    - Open-ended enough for a 30-second answer.
    - No intro text, no quotes.
    - One question per line.
    - Variety should be extremely high.`;

        try {
            const result = await genAI.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
            });

            const text = result.text || '';
            const lines = text.split('\n')
                .map(l => l.trim().replace(/^\d+\.\s*/, '').replace(/^"|"$/g, ''))
                .filter(l => l.length > 10); // Longer than shadowing sentences

            questions.push(...lines);
            console.log(`Generated ${questions.length}/${count} for ${topic}...`);
            await sleep(1000);
        } catch (e) {
            console.error(`Error generating batch:`, e.message);
        }
    }

    return questions.slice(0, count);
}

async function generateAudio(text: string): Promise<string> {
    const request = {
        input: { text },
        voice: { languageCode: 'en-US', name: 'en-US-Journey-F' },
        audioConfig: { audioEncoding: 'MP3' as const, speakingRate: 1.0 },
    };

    const [response] = await ttsClient.synthesizeSpeech(request);
    return Buffer.from(response.audioContent as Uint8Array).toString('base64');
}

async function run() {
    const client = new MongoClient(MONGODB_URI);
    try {
        await client.connect();
        const db = client.db();
        const collection = db.collection('practicechallenges');

        const topics = ['General', 'Technology', 'Business', 'Life Experience', 'Behavioral'];
        const targetCountPerTopic = 50; // 250 total questions initially

        console.log('--- Rapid Fill Phase (10 per topic) ---');
        for (const topic of topics) {
            const count = await collection.countDocuments({ topic });
            if (count < 10) {
                const needed = 10 - count;
                console.log(`\nInitial fill for ${topic}...`);
                const questions = await generateQuestions(topic, needed);
                for (const text of questions) {
                    try {
                        const audio = await generateAudio(text);
                        await collection.insertOne({
                            question: text,
                            audio,
                            topic,
                            isActive: true,
                            createdAt: new Date(),
                            updatedAt: new Date(),
                        });
                        process.stdout.write('.');
                        await sleep(800);
                    } catch (e) {
                        console.error(`\nError:`, e.message);
                    }
                }
            }
        }

        console.log('\n--- Full Population Phase ---');
        let allDone = false;
        while (!allDone) {
            allDone = true;
            for (const topic of topics) {
                const count = await collection.countDocuments({ topic });
                if (count < targetCountPerTopic) {
                    allDone = false;
                    console.log(`\nBatching 10 more for ${topic} (${count}/${targetCountPerTopic})...`);
                    const batch = await generateQuestions(topic, 10);
                    for (const text of batch) {
                        try {
                            const audio = await generateAudio(text);
                            await collection.insertOne({
                                question: text,
                                audio,
                                topic,
                                isActive: true,
                                createdAt: new Date(),
                                updatedAt: new Date(),
                            });
                            process.stdout.write('+');
                            await sleep(1500);
                        } catch (e) {
                            console.error(`\nError:`, e.message);
                            if (e.message.includes('Resource has been exhausted')) await sleep(30000);
                        }
                    }
                }
            }
        }

    } finally {
        await client.close();
    }
}

run().catch(console.error);
