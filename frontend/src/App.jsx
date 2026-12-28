import {
	BrowserRouter,
	Routes,
	Route,
} from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import AuthLayout from "./layouts/AuthLayout";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Signup from "./pages/Signup";
import Create from "./pages/Create";
import ProtectedRoute from "./components/ProtectedRoute";
import Profile from "./pages/Profile";
import NotificationsPage from "./pages/NotificationsPage";
import Search from "./pages/Search";
import SavedPosts from "./pages/SavedPosts";

const App = () => {
	return (
		<BrowserRouter>
			<Routes>
				{/* Protected Routees */}
				<Route element={<ProtectedRoute />}>
					<Route element={<MainLayout />}>
						<Route path="/" element={<Home />} />
						<Route path="/create" element={<Create />} />
						<Route path="/profile/:username" element={<Profile />} />
						<Route path="/notifications" element={<NotificationsPage />}/>
						<Route path="/saved" element={<SavedPosts />} />
						<Route path="/search" element={<Search />} />
					</Route>
				</Route>

				{/* public routes */}
				<Route element={<AuthLayout />}>
					<Route path="/login" element={<Login />} />
					<Route path="/signup" element={<Signup />} />
				</Route>

				{/* Fallback */}
				<Route path="*" element={<NotFound />} />
			</Routes>
		</BrowserRouter>
	);
};

export default App;