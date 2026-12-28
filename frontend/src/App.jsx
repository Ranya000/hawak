import { Routes, Route } from 'react-router-dom';
import Home from './pages/Home.jsx';
import RoomPage from './pages/RoomPage.jsx';
import ReportPage from './pages/ReportPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/r/:roomId" element={<RoomPage />} />
      <Route path="/r/:roomId/report" element={<ReportPage />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
