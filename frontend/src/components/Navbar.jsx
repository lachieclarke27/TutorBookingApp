import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="bg-teal-600 text-white p-4 flex justify-between items-center">
      <Link to="/" className="text-2xl font-bold">TutorLink</Link>
      <div className="flex items-center">
        {user ? (
          <>
            <Link to="/browse-tutors" className="mr-4 bg-purple-700 px-3 py-2 rounded hover:bg-purple-500">Browse Tutors</Link>
            {/* Links specific for Students */}
            {user.role === 'student' && (
            <Link to="/my-bookings" className="mr-4">
                My Bookings
            </Link>
            )}

            {/* The Messages page (TBA-18 and TBA-25). Students and tutors both see this link. */}
            <Link to="/messages" className="mr-4">Messages</Link>
            <Link to="/notifications" className="mr-4">Notifications</Link>

            {/* Links specific for Tutors */}
            {user.role === 'tutor' && (
              <>
            <Link to="/tutor-availability" className="mr-4">Bookings & Availability</Link>
            <Link to="/tutor-profile" className="mr-4">Tutor Profile</Link>
            </>
            )}
            <Link to="/my-account" className="mr-4">My Account</Link>
        {/* User role badge */}
        <span className={`mr-4 px-3 py-2 rounded-full text-sm font-bold ${
          user.role === 'student'
            ? 'bg-green-500 text-white'
            : 'bg-purple-500 text-white'
            }`}>
          {user.role?.toUpperCase()}
        </span>

            <button
              onClick={handleLogout}
              className="bg-red-500 px-4 py-2 rounded hover:bg-red-700"
            >
              Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="mr-4">Login</Link>
            <Link
              to="/register"
              className="bg-green-500 px-4 py-2 rounded hover:bg-green-700"
            >
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
