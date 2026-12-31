import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import RoomPage from './pages/RoomPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import MonitorPage from './admin/MonitorPage.jsx';
import AlertsPage from './admin/AlertsPage.jsx';
import ReportsPage from './admin/ReportsPage.jsx';
import SettingsPage from './admin/SettingsPage.jsx';
import LoginPage from './admin/LoginPage.jsx';
import { RequireAuth } from './admin/auth.jsx';
import ServerWaking from './components/ServerWaking.jsx';

export default function App() {
  return (
    <>
    <ServerWaking />
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/r/:roomId" element={<RoomPage />} />
      <Route path="/r/:roomId/report" element={<ReportPage />} />
      <Route path="/admin/login" element={<LoginPage />} />
      <Route path="/admin" element={<RequireAuth><MonitorPage /></RequireAuth>} />
      <Route path="/admin/alerts" element={<RequireAuth><AlertsPage /></RequireAuth>} />
      <Route path="/admin/reports" element={<RequireAuth><ReportsPage /></RequireAuth>} />
      <Route path="/admin/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
      <Route path="*" element={<Home />} />
    </Routes>
    </>
  );
}
