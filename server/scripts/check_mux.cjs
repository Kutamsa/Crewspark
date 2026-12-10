const mongoose = require('mongoose');

async function checkMuxUsage() {
    const uri = 'mongodb+srv://rahulsatvik_db_user:rahul@cluster0.xpdfbvk.mongodb.net/test';
    try {
        await mongoose.connect(uri);
        const Course = mongoose.model('Course', new mongoose.Schema({}, { strict: false }), 'courses');

        const muxCourses = await Course.find({
            $or: [
                { muxPlaybackId: { $exists: true, $ne: null } },
                { 'curriculum.lectures.muxPlaybackId': { $exists: true, $ne: null } }
            ]
        }).limit(5);

        console.log('Courses using Mux:', muxCourses.length);
        muxCourses.forEach(c => {
            console.log(`- ${c.title} (${c._id})`);
        });

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await mongoose.disconnect();
    }
}

checkMuxUsage();
