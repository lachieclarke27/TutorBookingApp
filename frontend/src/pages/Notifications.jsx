import { useState, useEffect } from 'react';
import axiosInstance from '../axiosConfig';
import { useAuth } from '../context/AuthContext';

const Notifications = () => {
    const { user } = useAuth();

    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchNotifications = async () => {
            try {
                const response = await axiosInstance.get(
                    '/api/notifications',
                    {
                        headers: {
                            Authorization: `Bearer ${user.token}`
                        }
                    }
                );

                setNotifications(response.data.notifications || []);

            } catch (error) {
                setError(
                    error.response?.data?.message ||
                    'Failed to retrieve notifications.'
                );
            } finally {
                setLoading(false);
            }
        };

        if (user?.token) {
            fetchNotifications();
        } else {
            setError('Please log in to view your notifications.');
            setLoading(false);
        }
    }, [user]);

    const handleMarkAsRead = async (id) => {
        try {
            await axiosInstance.put(
                `/api/notifications/${id}/read`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${user.token}`
                    }
                }
            );

            setNotifications((previousNotifications) =>
                previousNotifications.map((notification) =>
                    notification._id === id
                        ? { ...notification, read: true }
                        : notification
                )
            );

        } catch (error) {
            setError(
                error.response?.data?.message ||
                'Failed to mark notification as read.'
            );
        }
    };

    if (loading) {
        return <p className="text-center mt-10">Loading...</p>;
    }

    return (
        <div className="container mx-auto p-6">
            <h1 className="text-3xl font-bold mb-6">
                Notifications
            </h1>

            {error && (
                <p className="text-red-600 mb-4">{error}</p>
            )}

            {notifications.length === 0 ? (
                <p className="text-gray-600">
                    You have no notifications.
                </p>
            ) : (
                <div className="space-y-4">
                    {notifications.map((notification) => (
                        <div
                            key={notification._id}
                            className={`border rounded-lg p-5 shadow ${
                                !notification.read ? 'bg-blue-50 font-bold' : 'bg-white'
                            }`}
                        >
                            <p className="mb-2">{notification.message}</p>

                            <div className="flex items-center justify-between gap-3">
                                <small className="text-gray-600">
                                    {new Date(notification.createdAt).toLocaleString()}
                                </small>

                                {!notification.read && (
                                    <button
                                        onClick={() => handleMarkAsRead(notification._id)}
                                        className="bg-blue-600 text-white px-3 py-2 rounded hover:bg-blue-700"
                                    >
                                        Mark as read
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default Notifications;