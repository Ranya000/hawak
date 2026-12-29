import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import RoomPage from './pages/RoomPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import MonitorPage from './admin/MonitorPage.jsx';
import AlertsPage from './admin/AlertsPage.jsx';
import ReportsPage from './admin/ReportsPage.jsx';
import SettingsPage from './admin/SettingsPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/r/:roomId" element={<RoomPage />} />
      <Route path="/r/:roomId/report" element={<ReportPage />} />
      <Route path="/admin" element={<MonitorPage />} />
      <Route path="/admin/alerts" element={<AlertsPage />} />
      <Route path="/admin/reports" element={<ReportsPage />} />
      <Route path="/admin/settings" element={<SettingsPage />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
