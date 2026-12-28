import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import RoomPage from './pages/RoomPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import MonitorPage from './admin/MonitorPage.jsx';
import SoonPage from './admin/SoonPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/r/:roomId" element={<RoomPage />} />
      <Route path="/r/:roomId/report" element={<ReportPage />} />
      <Route path="/admin" element={<MonitorPage />} />
      <Route path="/admin/:section" element={<SoonPage />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
