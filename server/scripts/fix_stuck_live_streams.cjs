/**
 * Fix Stuck Live Streams
 * 
 * Finds all streams that are:
 * 1. status: "live" AND have liveEndedAt set (host disconnected but DB wasn't updated)
 * 2. status: "live" AND isFinished: true
 * 
 * And marks them as status: "ended"
 */

const { MongoClient } = require("mongodb");

const MONGODB_URI = "mongodb+srv://dilshajinfotechit_db_user:GdPcQEoTS5sx3Jh4@cluster0.tbmz9i2.mongodb.net/crewspark";
const DB_NAME = "crewspark";
const COLLECTION = "livestreams";

async function main() {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log("✅ Connected to MongoDB");

    const db = client.db(DB_NAME);
    const col = db.collection(COLLECTION);

    // Find stuck streams first to preview
    const stuck = await col.find({
        status: "live",
        $or: [
            { liveEndedAt: { $exists: true, $ne: null } },
            { isFinished: true }
        ]
    }).toArray();

    if (stuck.length === 0) {
        console.log("✅ No stuck live streams found. DB is clean.");
        await client.close();
        return;
    }

    console.log(`\n⚠️  Found ${stuck.length} stuck stream(s):\n`);
    stuck.forEach(s => {
        console.log(`  - ID: ${s._id}  |  Title: "${s.title}"  |  liveEndedAt: ${s.liveEndedAt}  |  isFinished: ${s.isFinished}`);
    });

    // Update them all to ended
    const result = await col.updateMany(
        {
            status: "live",
            $or: [
                { liveEndedAt: { $exists: true, $ne: null } },
                { isFinished: true }
            ]
        },
        {
            $set: {
                status: "ended",
                isFinished: true,
                updatedAt: new Date()
            }
        }
    );

    console.log(`\n✅ Fixed ${result.modifiedCount} stuck stream(s). All set to status: "ended".`);
    await client.close();
}

main().catch(err => {
    console.error("❌ Error:", err);
    process.exit(1);
});
