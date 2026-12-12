import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axiosInstance from '../axiosConfig';
import { useAuth } from '../context/AuthContext';
import TutorCard from '../components/TutorCard';

const TutorProfilePage = () => {
    const { id } = useParams();
    const { user } = useAuth();

    const [tutorProfile, setTutorProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchTutorProfile = async () => {
            try {
                const response = await axiosInstance.get(
                    `/api/tutor-profile/${id}`,
                    {
                        headers: {
                            Authorization: `Bearer ${user.token}`
                        }
                    }
                );

                setTutorProfile(response.data.tutorProfile);

            } catch (error) {
                setError(
                    error.response?.data?.message ||
                    'Failed to retrieve tutor profile.'
                );
            } finally {
                setLoading(false);
            }
        };

        if (user?.token && id) {
            fetchTutorProfile();
        }
    }, [id, user?.token]);

    if (loading) {
        return <p className="p-6">Loading tutor profile...</p>;
    }

    if (error) {
        return (
            <div className="p-6">
                <p className="text-red-600 mb-4">{error}</p>

                <Link
                    to="/browse-tutors"
                    className="text-blue-600 hover:underline"
                >
                    Back to Browse Tutors
                </Link>
            </div>
        );
    }

    if (!tutorProfile) {
        return <p className="p-6">Tutor profile not found.</p>;
    }

    return (
        <div className="max-w-3xl mx-auto p-6">

            <Link
                to="/browse-tutors"
                className="text-blue-600 hover:underline"
            >
                ← Back to Browse Tutors
            </Link>

            <div className="mt-4">
                <TutorCard
                    tutor={{
                        ...tutorProfile,
                        tutor: {
                            _id: tutorProfile.tutor?._id,
                            name: tutorProfile.tutor?.name
                        }
                    }}
                />
            </div>
        </div>
    );
};

export default TutorProfilePage;