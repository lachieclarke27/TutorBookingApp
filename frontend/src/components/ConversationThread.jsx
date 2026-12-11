// 'useEffect' runs code when something changes, 'useState' remembers things, and 'useRef' lets us point at an element on the page.
import { useEffect, useRef, useState } from 'react';
// 'axiosInstance' is the project's ready-made tool for calling our backend.
import axiosInstance from '../axiosConfig';
// 'useAuth' tells us who's logged in (and gives us their login token).
import { useAuth } from '../context/AuthContext';

// This shows the WHOLE conversation between the logged-in user and one other person (TBA-41), oldest message first.
// Students and tutors both use it.
// 'userId' is the id of the other person.
// 'refreshKey' is a number the Messages page bumps up after a message is sent, which makes the history load again.
const ConversationThread = ({ userId, refreshKey = 0 }) => {
    // Get the logged-in user. 'user.token' proves to the backend who we are.
    const { user } = useAuth();

    // 'history' is what comes back from the backend: the other person plus all the messages.
    // It starts as null, which means "still loading".
    const [history, setHistory] = useState(null);

    // 'error' holds an error message to show in red (empty means no error).
    const [error, setError] = useState('');

    // 'listRef' points at the scrolling box that holds the messages, so we can scroll it to the bottom.
    const listRef = useRef(null);

    // This runs when we switch to a different person. It clears out the old conversation,
    // so we never show one person's messages under another person's name while the new ones load.
    useEffect(() => {
        // Go back to the "still loading" state.
        setHistory(null);
        // Wipe any old error text.
        setError('');
    }, [userId]); // Only run again when the other person changes.

    // This runs when the conversation first shows up, and again whenever 'userId' or 'refreshKey' changes.
    useEffect(() => {
        // A function that asks the backend for the conversation.
        const loadHistory = async () => {
            // 'try' = have a go at this, and if it fails jump down to 'catch'.
            try {
                // Ask the backend for every message between us and this person with a GET request.
                const response = await axiosInstance.get(
                    // The address of the backend endpoint we built. The other person's id is part of the address.
                    `/api/messages/${userId}`,
                    // The login token goes in the headers so the backend knows who we are.
                    { headers: { Authorization: `Bearer ${user.token}` } }
                );

                // Save the conversation so the page shows it.
                setHistory(response.data);
                // Wipe any old error text.
                setError('');
            } catch (err) { // This part runs if the request failed.
                // Show the backend's error text if it sent one, or a general one if not.
                setError(err.response?.data?.message || 'Failed to load the conversation.');
            }
        };

        // Actually run the function we just made.
        loadHistory();
    }, [userId, user.token, refreshKey]); // Run again if any of these change.

    // This runs whenever the messages change. It scrolls the box down so the newest message is in view.
    useEffect(() => {
        // Only do it once the box exists on the page.
        if (listRef.current) {
            // Scroll to the very bottom of the box.
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
    }, [history]); // Run again whenever the history changes.

    // If something went wrong, show the error in red and stop here.
    if (error) {
        // The red error text.
        return <p className="text-red-600 mb-4">{error}</p>;
    }

    // If the conversation hasn't come back yet, show a loading message and stop here.
    if (history === null) {
        // The loading text.
        return <p className="text-gray-600 mb-4">Loading the conversation...</p>;
    }

    // Otherwise we have the conversation, so show it.
    return (
        // The outer box, with a bit of space underneath before the send form.
        <div className="mb-4">
            {/* The heading says who the conversation is with. */}
            <h2 className="text-xl font-bold mb-3">Conversation with {history.user.name}</h2>

            {/* The scrolling box that holds all the messages. 'ref' lets us scroll it to the bottom. */}
            <div ref={listRef} className="border rounded-lg p-4 h-96 overflow-y-auto space-y-3 bg-gray-50">
                {/* If there are no messages yet, say so (the person just hasn't started chatting). */}
                {history.messages.length === 0 && (
                    // The friendly hint, in the middle of the box.
                    <p className="text-center text-gray-500">No messages yet. Say hello below!</p>
                )}

                {/* Go through the messages one at a time (they're already oldest first) and make a bubble for each. */}
                {history.messages.map((message) => (
                    // A row for this message. Every row in a list needs a unique 'key', and the message id is perfect.
                    // My messages go on the right and theirs go on the left.
                    <div key={message._id} className={message.sentByMe ? 'flex justify-end' : 'flex justify-start'}>
                        {/* The bubble. Mine are teal with white text, theirs are white with a border. */}
                        <div
                            // Tailwind styling: a rounded bubble that never gets too wide.
                            className={
                                'max-w-xs md:max-w-md rounded-lg px-3 py-2 ' +
                                (message.sentByMe ? 'bg-teal-600 text-white' : 'bg-white border')
                            }
                        >
                            {/* The text of the message. 'whitespace-pre-wrap' keeps any line breaks the sender typed. */}
                            <p className="whitespace-pre-wrap break-words">{message.content}</p>
                            {/* When the message was sent, turned into a date and time people can read. */}
                            <p className={'text-xs mt-1 ' + (message.sentByMe ? 'text-teal-100' : 'text-gray-500')}>
                                {new Date(message.createdAt).toLocaleString()}
                            </p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

// Export the component so the Messages page can use it.
export default ConversationThread;
