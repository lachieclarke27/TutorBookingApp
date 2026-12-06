// 'useState' lets this page remember things (like what the user has typed).
import { useState } from 'react';
// 'useSearchParams' lets us read the bit of the web address after the '?'.
import { useSearchParams } from 'react-router-dom';
// 'axiosInstance' is the project's ready-made tool for calling our backend.
import axiosInstance from '../axiosConfig';
// 'useAuth' tells us who's logged in (and gives us their login token).
import { useAuth } from '../context/AuthContext';

// This is the Messages page. It's got a form for sending a message, and both students (TBA-5)
// and tutors (TBA-13) use it. The person we're writing to comes from the web address.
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
            // ...and empty the text box ready for the next message.
            setDraft('');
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

            {/* Only show the red error text if there's an error. */}
            {error && <p className="text-red-600 mb-4">{error}</p>}

            {/* Only show the green success text if there's a notice. */}
            {notice && <p className="text-green-700 mb-4">{notice}</p>}

            {/* If we don't know who to message, show some help text instead of the form. */}
            {!recipientId ? (
                // The help text, shown when nobody has been picked yet.
                <p className="text-gray-600">
                    Pick someone to message. Add ?with=USER_ID to the web address to try it.
                </p>
            ) : (
                // Otherwise show the send form. 'onSubmit' runs handleSend.
                <form onSubmit={handleSend} className="border rounded-lg p-4 shadow">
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
            )}
        </div>
    );
};

// Export the page so App.js can use it.
export default Messages;
