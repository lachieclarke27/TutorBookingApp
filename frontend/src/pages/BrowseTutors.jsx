import { useState, useEffect } from 'react';
import axiosInstance from '../axiosConfig';
import { useAuth } from '../context/AuthContext';
import TutorCard from '../components/TutorCard';

const BrowseTutors = () => {
    const { user } = useAuth();

    const [tutors, setTutors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedSubject, setSelectedSubject] = useState('');
    const [subjects, setSubjects] = useState([]);
    const [minRate, setMinRate] = useState('');
    const [maxRate, setMaxRate] = useState('');

    // Search tutors using the backend API
   const handleSearch = async (subjectFilter = selectedSubject) => {
    try {
        setLoading(true);
        setError('');

        const response = await axiosInstance.get(
            `/api/tutor-profile/all?search=${encodeURIComponent(searchTerm)}&subject=${encodeURIComponent(subjectFilter)}&minRate=${encodeURIComponent(minRate)}&maxRate=${encodeURIComponent(maxRate)}`,
            {
                headers: {
                    Authorization: `Bearer ${user.token}`
                }
            }
        );

        setTutors(response.data.tutorProfiles);

    } catch (error) {
        setError(
            error.response?.data?.message ||
            'Failed to search tutor profiles.'
        );
    } finally {
        setLoading(false);
    }};

    // Retrieve all tutor profiles
    useEffect(() => {
        const fetchTutors = async () => {
            try {
                const response = await axiosInstance.get(
                    '/api/tutor-profile/all',
                    {
                        headers: {
                            Authorization: `Bearer ${user.token}`
                        }
                    }
                );

                setTutors(response.data.tutorProfiles);
                const subjectsResponse = await axiosInstance.get(
                    '/api/tutor-profile/subjects',
                    {
                        headers: {
                            Authorization: `Bearer ${user.token}`
                        }
                    }
                );

setSubjects(subjectsResponse.data.subjects);

            } catch (error) {
                setError(
                    error.response?.data?.message ||
                    'Failed to retrieve tutor profiles.'
                );
            } finally {
                setLoading(false);
            }
        };

        if (user?.token) {
            fetchTutors();
        } else {
            setError('You must be logged in to browse tutors.');
            setLoading(false);
        }
    }, [user]);

    if (loading) {
        return <p className="text-center mt-10">Loading tutors...</p>;
    }

    if (error) {
        return <p className="text-center mt-10 text-red-600">{error}</p>;
    }

    return (
        <div className="container mx-auto p-6">
            <h1 className="text-3xl font-bold mb-6">Browse Tutors</h1>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    handleSearch();
                }}
                className="mb-6 flex gap-2"
            >
                <input
                    type="text"
                    placeholder="Search tutors by name, subject, or description..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <button
                    type="submit"
                    className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    Search
                </button>
            </form>
            <div className="mb-6 flex flex-col md:flex-row gap-4 items-end">
            {/* Subject Filter */}
            <div className="w-full md:w-64">
                <label
                    htmlFor="subjectFilter"
                    className="block text-sm font-medium text-gray-700 mb-2"
                >
                    Filter by Subject
                </label>

                <select
                    id="subjectFilter"
                    value={selectedSubject}
                    onChange={(e) => {
                        const subject = e.target.value;
                        setSelectedSubject(subject);
                        handleSearch(subject);
                    }}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                    <option value="">All Subjects</option>

                    {subjects.map((subject) => (
                        <option key={subject} value={subject}>
                            {subject}
                        </option>
                    ))}
                </select>
            </div>

            {/* Minimum Rate Filter */}
            <div className="w-full md:w-48">
                <label
                    htmlFor="minRate"
                    className="block text-sm font-medium text-gray-700 mb-2"
                >
                    Minimum Hourly Rate ($)
                </label>

                <input
                    type="number"
                    id="minRate"
                    min="0"
                    placeholder="e.g. 30"
                    value={minRate}
                    onChange={(e) => setMinRate(e.target.value)}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>

            {/* Maximum Rate Filter */}
            <div className="w-full md:w-48">
                <label
                    htmlFor="maxRate"
                    className="block text-sm font-medium text-gray-700 mb-2"
                >
                    Maximum Hourly Rate ($)
                </label>

                <input
                    type="number"
                    id="maxRate"
                    min="0"
                    placeholder="e.g. 60"
                    value={maxRate}
                    onChange={(e) => setMaxRate(e.target.value)}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>
        </div>

            {tutors.length === 0 ? (
                <p className="text-gray-500 text-center mt-8">
                    No tutor profiles are currently available.
                </p>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {tutors.map((tutor) => (
                        <TutorCard key={tutor._id} tutor={tutor} />
                    ))}
                </div>
            )}
        </div>
    );
};
export default BrowseTutors;