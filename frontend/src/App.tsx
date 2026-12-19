import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { PublicLayout } from './components/layout/PublicLayout';
import { WorkspaceLayout } from './components/layout/WorkspaceLayout';
import { ToastProvider } from './components/ui/ToastProvider';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import { NotFoundPage } from './pages/NotFoundPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage';
import { LandingPage } from './pages/public/LandingPage';
import { BusinessDiscoveryPage } from './pages/public/BusinessDiscoveryPage';
import { BusinessDetailsPage } from './pages/public/BusinessDetailsPage';
import { PublicQueueInfoPage } from './pages/public/PublicQueueInfoPage';
import { QrQueueJoinPage } from './pages/public/QrQueueJoinPage';
import { CustomerDashboardPage } from './pages/customer/CustomerDashboardPage';
import { JoinQueuePage } from './pages/customer/JoinQueuePage';
import { DigitalTicketPage } from './pages/customer/DigitalTicketPage';
import { TicketHistoryPage } from './pages/customer/TicketHistoryPage';
import { StaffDashboardPage } from './pages/staff/StaffDashboardPage';
import { StaffQueueManagementPage } from './pages/staff/StaffQueueManagementPage';
import { WaitingListPage } from './pages/staff/WaitingListPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { BusinessManagementPage } from './pages/admin/BusinessManagementPage';
import { QueueManagementPage } from './pages/admin/QueueManagementPage';
import { QueueQrPrintPage } from './pages/admin/QueueQrPrintPage';
import { StaffManagementPage } from './pages/admin/StaffManagementPage';
import { AnalyticsDashboardPage } from './pages/admin/AnalyticsDashboardPage';

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <AuthProvider>
            <SocketProvider>
            <Routes>
            {/* Public Routes */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/businesses" element={<BusinessDiscoveryPage />} />
              <Route path="/businesses/:businessId" element={<BusinessDetailsPage />} />
              <Route path="/queues/:queueId" element={<PublicQueueInfoPage />} />
              <Route path="/q/:publicCode" element={<QrQueueJoinPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
            </Route>

            {/* Customer Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
              <Route path="/customer" element={<WorkspaceLayout portal="customer" />}>
                <Route index element={<CustomerDashboardPage />} />
                <Route path="join" element={<JoinQueuePage />} />
                <Route path="join/:queueId" element={<JoinQueuePage />} />
                <Route path="ticket" element={<DigitalTicketPage />} />
                <Route path="tickets/:ticketId" element={<DigitalTicketPage />} />
                <Route path="history" element={<TicketHistoryPage />} />
              </Route>
            </Route>

            {/* Staff Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['STAFF']} />}>
              <Route path="/staff" element={<WorkspaceLayout portal="staff" />}>
                <Route index element={<StaffDashboardPage />} />
                <Route path="queues" element={<StaffQueueManagementPage />} />
                <Route path="queues/:queueId" element={<StaffQueueManagementPage />} />
                <Route path="waiting" element={<WaitingListPage />} />
              </Route>
            </Route>

            {/* Admin Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="/admin/queues/:queueId/qr/print" element={<QueueQrPrintPage />} />
              <Route path="/admin" element={<WorkspaceLayout portal="admin" />}>
                <Route index element={<AdminOverviewPage />} />
                <Route path="businesses" element={<BusinessManagementPage />} />
                <Route path="queues" element={<QueueManagementPage />} />
                <Route path="staff" element={<StaffManagementPage />} />
                <Route path="analytics" element={<AnalyticsDashboardPage />} />
              </Route>
            </Route>

            {/* 404 Fallback */}
            <Route element={<PublicLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
            </SocketProvider>
          </AuthProvider>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
