import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../.env') });

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
    console.error("❌ MONGODB_URI is not set in .env");
    process.exit(1);
}

async function main() {
    console.log("Connecting to MongoDB:", MONGODB_URI.split("@")[1] || MONGODB_URI);
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log("✅ Connected to MongoDB");

    const db = client.db("crewspark");
    const col = db.collection("livestreams");

    const streams = await col.find({}).sort({ createdAt: -1 }).limit(10).toArray();
    console.log(`\nFound ${streams.length} recent streams in MongoDB:\n`);
    
    for (const stream of streams) {
        console.log(`- ID: ${stream._id}`);
        console.log(`  Title: "${stream.title}"`);
        console.log(`  Status: ${stream.status}`);
        console.log(`  Host ID: ${stream.hostId}`);
        console.log(`  Host Name: ${stream.hostName}`);
        console.log(`  liveStartedAt: ${stream.liveStartedAt}`);
        console.log(`  liveEndedAt: ${stream.liveEndedAt}`);
        console.log(`  isFinished: ${stream.isFinished}`);
        console.log(`  allowReplay: ${stream.allowReplay}`);
        console.log(`  muxLiveStreamId: ${stream.muxLiveStreamId}`);
        console.log(`  createdAt: ${stream.createdAt}`);
        console.log("------------------------------------------");
    }

    await client.close();
}

main().catch(err => {
    console.error("❌ Error:", err);
    process.exit(1);
});
