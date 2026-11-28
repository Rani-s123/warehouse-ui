import { Box, CircularProgress } from '@mui/material';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { can, useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import Forbidden from './components/Forbidden';
import LoginPage from './pages/LoginPage';
import MapPage from './pages/MapPage';
import PalletsPage from './pages/PalletsPage';
import ShuttlePage from './pages/ShuttlePage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import type { ReactElement } from 'react';

function Protected({ allowed, children }: { allowed?: boolean; children: ReactElement }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (allowed === false) return <Forbidden />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const perms = can(user?.role);
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<MapPage />} />
        <Route path="pallets" element={<PalletsPage />} />
        <Route path="shuttle" element={<ShuttlePage />} />
        <Route path="dashboard" element={<Protected allowed={perms.viewDashboard}><DashboardPage /></Protected>} />
        <Route path="users" element={<Protected allowed={perms.manageUsers}><UsersPage /></Protected>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
