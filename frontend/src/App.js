import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Register from './pages/Register';
import MyAccount from './pages/my-account';
import TutorProfile from './pages/TutorProfile';
import Home from './pages/Home';
import ProtectedRoute from './components/ProtectedRoute';
import BrowseTutors from './pages/BrowseTutors';
import TutorProfilePage from './pages/TutorProfilePage';
import TutorAvailability from './pages/TutorAvailability';
import MyBookings from './pages/MyBookings';
// Bring in the Messages page so we can use it as a route.
import Messages from './pages/Messages';
import Notifications from './pages/Notifications';

function App() {
  return (
    <Router>
      <Navbar />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/my-account" element={<MyAccount />} />
        <Route path="/" element={<Home/>} />
        <Route path="/browse-tutors" element={<BrowseTutors/>} />
        <Route path="/tutors/:id" element={
        <ProtectedRoute requiredRole="student">
            <TutorProfilePage />
        </ProtectedRoute>
         } />
        <Route path="/tutor-profile" element={
          <ProtectedRoute requiredRole="tutor">
            <TutorProfile />
        </ProtectedRoute>
        } />
        <Route path="/tutor-availability"element={
        <ProtectedRoute requiredRole="tutor">
            <TutorAvailability />
        </ProtectedRoute>
        } />
        <Route path="/my-bookings" element={
        <ProtectedRoute requiredRole="student">
            <MyBookings />
        </ProtectedRoute>
    }
/>      {/* Show the Messages page at /messages, but only for logged-in users. */}
        <Route path="/messages" element={
            // 'ProtectedRoute' sends anyone who isn't logged in to the login page.
            <ProtectedRoute>
                {/* The page that has the send form. */}
                <Messages />
            </ProtectedRoute>
        } />
        <Route path="/notifications" element={
            <ProtectedRoute>
                <Notifications />
            </ProtectedRoute>
        } />
      </Routes>
    </Router>
  );
}

export default App;
