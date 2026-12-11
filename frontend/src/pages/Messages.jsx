// 'useState' lets this page remember things (like what the user has typed),
// and 'useEffect' lets it run code when something changes.
import { useEffect, useState } from 'react';
// 'useSearchParams' lets us read the bit of the web address after the '?', and 'Link' makes a clickable link.
import { Link, useSearchParams } from 'react-router-dom';
// 'axiosInstance' is the project's ready-made tool for calling our backend.
import axiosInstance from '../axiosConfig';
// 'useAuth' tells us who's logged in (and gives us their login token).
import { useAuth } from '../context/AuthContext';
// The list of conversations (TBA-18 for students, TBA-25 for tutors).
import ConversationList from '../components/ConversationList';
// The full history of one conversation (TBA-41).
import ConversationThread from '../components/ConversationThread';

// This is the Messages page, and students and tutors both use it.
// With no person picked it shows the list of conversations (TBA-18 for students, TBA-25 for tutors).
// When a person is picked (the web address has '?with=') it shows the full conversation with them (TBA-41),
// with the form for sending a message underneath (TBA-5 for students, TBA-13 for tutors),
// and a link takes you back to the full list.
const Messages = () => {
    // Get the logged-in user. 'user.token' proves to the backend who we are.
    const { user } = useAuth();

    // Read the options in the web address. Example: /messages?with=12345 gives us the id '12345'.
    const [searchParams] = useSearchParams();

    // The id of the person we're writing to. It's empty (null) if the address has no '?with='.
    const recipientId = searchParams.get('with');

    // 'draft' is the text the user is typing. 'setDraft' changes it. It starts off empty.
    const [draft, setDraft] = useState('');

    // 'sending' is true while we wait for the backend, so people can't double click Send.
    const [sending, setSending] = useState(false);

    // 'error' holds an error message to show in red (empty means no error).
    const [error, setError] = useState('');

    // 'notice' holds a success message to show in green (empty means nothing to show).
    const [notice, setNotice] = useState('');

    // 'refreshKey' is a number that goes up by one each time a message is sent.
    // The conversation watches it, so it loads again and shows the new message along with all the old ones.
    const [refreshKey, setRefreshKey] = useState(0);

    // This runs whenever we switch to a different person (or back to the full list).
    // It clears the box and the messages, so a half-written message to one person can't end up sent to someone else.
    useEffect(() => {
        // Empty the text box.
        setDraft('');
        // Wipe any old error text.
        setError('');
        // Wipe any old success text.
        setNotice('');
    }, [recipientId]); // Only run again when the person we're writing to changes.

    // This function runs when the user hits the Send button.
    const handleSend = async (event) => {
        // Stop the browser from reloading the page when the form is submitted.
        event.preventDefault();

        // Cut the extra spaces off the start and end of what the user typed.
        const content = draft.trim();

        // Do nothing if the message is empty or we're already sending one.
        if (!content || sending) {
            // Stop here, because there's nothing to send.
            return;
        }

        // Show that we're busy and clear any old messages on screen.
        // Switch on the busy flag so the Send button gets disabled.
        setSending(true);
        // Wipe any old error text.
        setError('');
        // Wipe any old success text.
        setNotice('');

        // 'try' = have a go at this, and if it fails jump down to 'catch'.
        try {
            // Send the message to the backend with a POST request.
            await axiosInstance.post(
                // The address of the backend endpoint we built.
                '/api/messages',
                // The data we send: who it's for and what it says.
                { recipientId, content },
                // The login token goes in the headers so the backend knows who we are.
                { headers: { Authorization: `Bearer ${user.token}` } }
            );

            // It worked, so tell the user...
            setNotice('Message sent.');
            // ...empty the text box ready for the next message...
            setDraft('');
            // ...and bump the number up by one so the full conversation loads again.
            setRefreshKey((current) => current + 1);
        } catch (err) { // This part runs if the request failed.
            // It failed, so show the backend's error text if it sent one, or a general one if not.
            setError(err.response?.data?.message || 'Failed to send message.');
        } finally { // This part always runs, whether it worked or not.
            // Whether it worked or failed, we're not busy any more.
            setSending(false);
        }
    };

    // Everything below is what shows up on the screen.
    return (
        // The outer box that centres the page. These class names come from Tailwind CSS.
        <div className="container mx-auto p-6">
            {/* The page heading. */}
            <h1 className="text-3xl font-bold mb-6">Messages</h1>

            {/* If a person is picked, show their conversation. Otherwise show the list of all conversations. */}
            {recipientId ? (
                // One person picked: a link back, then the full conversation, then the send form.
                <div>
                    {/* A link to /messages with no '?with=', which shows every conversation again. */}
                    <Link to="/messages" className="inline-block mb-4 text-teal-700 hover:underline">
                        {/* The link text. */}
                        ← Back to all conversations
                    </Link>

                    {/* The whole conversation with this person (TBA-41). It reloads whenever refreshKey changes. */}
                    <ConversationThread userId={recipientId} refreshKey={refreshKey} />

                    {/* Only show the red error text if there's an error. */}
                    {error && <p className="text-red-600 mb-4">{error}</p>}

                    {/* Only show the green success text if there's a notice. */}
                    {notice && <p className="text-green-700 mb-4">{notice}</p>}

                    {/* The send form. 'onSubmit' runs handleSend. */}
                    <form onSubmit={handleSend} className="border rounded-lg p-4 shadow mb-8">
                        {/* The box where the user types the message. */}
                        <textarea
                            // The box always shows whatever is stored in 'draft'.
                            value={draft}
                            // Each time the user types, save the new text into 'draft'.
                            onChange={(event) => setDraft(event.target.value)}
                            // The box is three lines tall.
                            rows={3}
                            // Grey hint text shown while the box is empty.
                            placeholder="Write a message..."
                            // Tailwind styling: full width with a border.
                            className="w-full border rounded p-2"
                        />

                        {/* The Send button. */}
                        <button
                            // 'submit' means pressing it submits the form.
                            type="submit"
                            // Disable the button while sending or while the box is empty.
                            disabled={sending || !draft.trim()}
                            // Tailwind styling: teal button that fades out when disabled.
                            className="mt-2 bg-teal-600 text-white px-4 py-2 rounded hover:bg-teal-700 disabled:opacity-50"
                        >
                            {/* Show 'Sending...' while busy, otherwise 'Send'. */}
                            {sending ? 'Sending...' : 'Send'}
                        </button>
                    </form>
                </div>
            ) : (
                // Nobody picked: the heading and the list of all conversations.
                <div>
                    {/* A heading for the list. */}
                    <h2 className="text-xl font-bold mb-3">Your conversations</h2>

                    {/* The list of conversations. Clicking a row opens the full conversation. */}
                    <ConversationList />
                </div>
            )}
        </div>
    );
};

// Export the page so App.js can use it.
export default Messages;
