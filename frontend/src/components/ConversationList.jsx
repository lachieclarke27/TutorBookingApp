// 'useEffect' lets this component run code when it shows up, and 'useState' lets it remember things.
import { useEffect, useState } from 'react';
// 'Link' makes clickable links that move around the app without reloading the whole page.
import { Link } from 'react-router-dom';
// 'axiosInstance' is the project's ready-made tool for calling our backend.
import axiosInstance from '../axiosConfig';
// 'useAuth' tells us who's logged in (and gives us their login token).
import { useAuth } from '../context/AuthContext';

// This shows the list of conversations. Students use it (TBA-18) and tutors use it too (TBA-25).
// Each row is one person, plus the last message and when it was sent.
// 'refreshKey' is a number the Messages page bumps up after a message is sent, which makes the list load again.
// 'onlyWith' is the id of one person. If it's given, the list only shows the conversation with that person.
const ConversationList = ({ refreshKey = 0, onlyWith = null }) => {
    // Get the logged-in user. 'user.token' proves to the backend who we are.
    const { user } = useAuth();

    // 'conversations' is the list from the backend. It starts as null, which means "still loading".
    const [conversations, setConversations] = useState(null);

    // 'error' holds an error message to show in red (empty means no error).
    const [error, setError] = useState('');

    // This runs when the list first shows up, and again whenever 'refreshKey' changes.
    useEffect(() => {
        // A function that asks the backend for the list.
        const loadConversations = async () => {
            // 'try' = have a go at this, and if it fails jump down to 'catch'.
            try {
                // Ask the backend for the logged-in user's conversations with a GET request.
                const response = await axiosInstance.get(
                    // The address of the backend endpoint we built.
                    '/api/messages/conversations',
                    // The login token goes in the headers so the backend knows who we are.
                    { headers: { Authorization: `Bearer ${user.token}` } }
                );

                // Save the list so the page shows it.
                setConversations(response.data.conversations);
                // Wipe any old error text.
                setError('');
            } catch (err) { // This part runs if the request failed.
                // Show the backend's error text if it sent one, or a general one if not.
                setError(err.response?.data?.message || 'Failed to load your conversations.');
            }
        };

        // Actually run the function we just made.
        loadConversations();
    }, [user.token, refreshKey]); // Run again if the token or refreshKey changes.

    // If something went wrong, show the error in red and stop here.
    if (error) {
        // The red error text.
        return <p className="text-red-600">{error}</p>;
    }

    // If the list hasn't come back yet, show a loading message and stop here.
    if (conversations === null) {
        // The loading text.
        return <p className="text-gray-600">Loading your conversations...</p>;
    }

    // If 'onlyWith' was given, keep just that person's conversation. Otherwise keep all of them.
    // 'filter' makes a new list with only the rows that pass the test.
    const shown = onlyWith
        // Keep a row only if the other person's id matches the one we're looking for.
        ? conversations.filter((conversation) => conversation.user._id === onlyWith)
        // No 'onlyWith', so show every conversation.
        : conversations;

    // We're looking at one person but there are no messages with them yet, so say that and stop here.
    if (onlyWith && shown.length === 0) {
        // A dotted box with a short hint.
        return (
            // The same dotted box style as the empty message below.
            <div className="border border-dashed rounded-lg p-6 text-center text-gray-600">
                {/* Tell them to use the box above to write the first message. */}
                <p>You haven't sent any messages to this person yet. Write your first one above.</p>
            </div>
        );
    }

    // If the whole list came back empty, show a friendly message instead of a blank page and stop here.
    if (shown.length === 0) {
        // The friendly empty message.
        return (
            // A dotted box so it's obvious this is the "nothing here yet" spot.
            <div className="border border-dashed rounded-lg p-6 text-center text-gray-600">
                {/* The main message. */}
                <p className="mb-2">You don't have any messages yet.</p>
                {/* A second line saying what will happen. Tutors get different words (TBA-25) because they can't browse tutors. */}
                <p>
                    {user.role === 'tutor' // Is the logged-in user a tutor?
                        // The tutor's version of the message.
                        ? 'When a student messages you, or you message one of your students, the conversation will show up here.'
                        // The student's version of the message.
                        : 'Once you start chatting, your conversations will show up here.'}
                </p>
                {/* Only students get the link, because it takes them to the list of tutors. */}
                {user.role === 'student' && (
                    // A link to the Browse Tutors page so they know where to start.
                    <Link
                        // The Browse Tutors page.
                        to="/browse-tutors"
                        // Tailwind styling: a purple button.
                        className="inline-block mt-4 bg-purple-700 text-white px-4 py-2 rounded hover:bg-purple-500"
                    >
                        {/* The button text. */}
                        Browse Tutors
                    </Link>
                )}
                {/* Only tutors get this link, because the "Message student" button lives on their bookings page. */}
                {user.role === 'tutor' && (
                    // A link to the Bookings & Availability page so they know where to start.
                    <Link
                        // The tutor's bookings page.
                        to="/tutor-availability"
                        // Tailwind styling: a purple button, same as the student one.
                        className="inline-block mt-4 bg-purple-700 text-white px-4 py-2 rounded hover:bg-purple-500"
                    >
                        {/* The button text. */}
                        Go to Bookings & Availability
                    </Link>
                )}
            </div>
        );
    }

    // Otherwise there are conversations to show, so show them as a list.
    return (
        // A list with a little space between each row.
        <ul className="space-y-3">
            {/* Go through the conversations we're showing one at a time and make a row for each. */}
            {shown.map((conversation) => (
                // Every row in a list needs a unique 'key'. The other person's id is perfect.
                <li key={conversation.user._id}>
                    {/* The whole row is a link, so clicking it opens the message form for that person. */}
                    <Link
                        // '?with=' is how the Messages page knows who we're writing to.
                        to={`/messages?with=${conversation.user._id}`}
                        // Tailwind styling: a bordered box that turns light grey when hovered.
                        className="block border rounded-lg p-4 shadow hover:bg-gray-50"
                    >
                        {/* The top line: the name on the left and the time on the right. */}
                        <div className="flex justify-between">
                            {/* The other person's name. */}
                            <span className="font-bold">{conversation.user.name}</span>
                            {/* When the last message was sent, turned into a date and time people can read. */}
                            <span className="text-sm text-gray-500">
                                {new Date(conversation.lastMessage.createdAt).toLocaleString()}
                            </span>
                        </div>
                        {/* The last message. It says "You: " first if I was the one who sent it. */}
                        <p className="text-gray-700">
                            {conversation.lastMessage.sentByMe ? 'You: ' : ''}
                            {conversation.lastMessage.content}
                        </p>
                    </Link>
                </li>
            ))}
        </ul>
    );
};

// Export the component so the Messages page can use it.
export default ConversationList;
