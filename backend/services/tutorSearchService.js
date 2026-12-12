const TutorProfile = require('../models/TutorProfile');
const User = require('../models/User');

// Facade for tutor searching and filtering
const searchTutorProfiles = async ({
    search,
    subject,
    minRate,
    maxRate
}) => {
    // Build the base query
    const query = {};

    // Filter by subject
    if (subject && subject.trim() !== '') {
        query.subjects = {
            $in: [new RegExp(`^${subject.trim()}$`, 'i')]
        };
    }

    // Filter by hourly rate
    if (minRate !== undefined && minRate !== '') {
        query.hourlyRate = {
            ...query.hourlyRate,
            $gte: Number(minRate)
        };
    }

    if (maxRate !== undefined && maxRate !== '') {
        query.hourlyRate = {
            ...query.hourlyRate,
            $lte: Number(maxRate)
        };
    }

    // Search tutor names, descriptions, and subjects
    if (search && search.trim() !== '') {
        const searchRegex = new RegExp(search.trim(), 'i');

        // Search descriptions and subjects
        const matchingProfiles = await TutorProfile.find({
            $and: [
                query,
                {
                    $or: [
                        { description: searchRegex },
                        { subjects: searchRegex }
                    ]
                }
            ]
        }).populate('tutor', 'name');

        // Search tutor names
        const matchingNames = await User.find({
            name: searchRegex,
            role: 'tutor'
        }).select('_id');

        const matchingTutorIds = matchingNames.map(user => user._id);

        const nameMatchingProfiles = await TutorProfile.find({
            tutor: { $in: matchingTutorIds }
        }).populate('tutor', 'name');

        // Combine results without duplicates
        const profileMap = new Map();

        matchingProfiles.forEach(profile => {
            profileMap.set(profile._id.toString(), profile);
        });

        nameMatchingProfiles.forEach(profile => {
            profileMap.set(profile._id.toString(), profile);
        });

        return Array.from(profileMap.values());
    }

    // Return all profiles matching the filters
    return await TutorProfile.find(query).populate('tutor', 'name');
};

module.exports = {
    searchTutorProfiles
};