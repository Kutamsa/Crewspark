import fs from 'fs';
import path from 'path';

const filePath = 'd:/CrewSpark-web/crewspark/backend/src/modules/live-streams/live-streams.service.ts';
const content = fs.readFileSync(filePath, 'utf-8');
const lines = content.split('\n');

lines.forEach((line, index) => {
    if (line.includes('mux') || line.includes('Mux') || line.includes('stream') || line.includes('Stream')) {
        if (line.includes('create') || line.includes('post') || line.includes('save')) {
            console.log(`${index + 1}: ${line.trim()}`);
        }
    }
});
