import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { GameProvider } from './context/GameContext';
import { GamePage } from './pages/GamePage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { TeamPage } from './pages/TeamPage';
import { ProfilePage } from './pages/ProfilePage';
import { HistoryPage } from './pages/HistoryPage';
import { CompliancePage } from './pages/CompliancePage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminPaymentsPage } from './pages/AdminPaymentsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminImportPage } from './pages/AdminImportPage';
import {
  AdminAuditLogsPage,
  AdminDatasetsPage,
  AdminGameVersionsPage,
  AdminSerialResultsPage,
} from './pages/AdminDataPages';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <GameProvider>
          <Routes>
            <Route path="/" element={<GamePage />} />
            <Route path="/game-Real" element={<GamePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/dashboard" element={<Navigate to="/profile" replace />} />
            <Route path="/deposit" element={<DashboardPage mode="deposit" />} />
            <Route path="/withdrawal" element={<DashboardPage mode="withdrawal" />} />
            <Route path="/team" element={<TeamPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/compliance" element={<CompliancePage />} />
            <Route path="/settings" element={<SettingsPage />} />

            {/* Admin Console Routes */}
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/payments" element={<AdminPaymentsPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/import-history" element={<AdminImportPage />} />
            <Route path="/admin/datasets" element={<AdminDatasetsPage />} />
            <Route path="/admin/serial-results" element={<AdminSerialResultsPage />} />
            <Route path="/admin/game-versions" element={<AdminGameVersionsPage />} />
            <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </GameProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
