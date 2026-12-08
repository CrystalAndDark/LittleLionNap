import { HashRouter as Router, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import { RequireAuth, RequirePage } from "./components/guards";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import PendingPage from "./pages/PendingPage";
import DashboardPage from "./pages/DashboardPage";
import AdminApplicationsPage from "./pages/AdminApplicationsPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import ForbiddenPage from "./pages/ForbiddenPage";

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
          <Navbar />
          <main className="grow">
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route element={<RequireAuth />}>
                <Route path="/pending" element={<PendingPage />} />
                <Route path="/forbidden" element={<ForbiddenPage />} />
                <Route
                  path="/"
                  element={
                    <RequirePage page="web.dashboard">
                      <DashboardPage />
                    </RequirePage>
                  }
                />
                <Route
                  path="/admin/applications"
                  element={
                    <RequirePage page="web.admin.applications">
                      <AdminApplicationsPage />
                    </RequirePage>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <RequirePage page="web.admin.users">
                      <AdminUsersPage />
                    </RequirePage>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
