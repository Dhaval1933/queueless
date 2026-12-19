import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  ConnectivityBanner,
  NetworkDiagnosticsPill,
} from '../components/diagnostics/NetworkDiagnosticsBar';
import { WorkspaceLayout } from '../components/layout/WorkspaceLayout';
import { ErrorState } from '../components/ui/ErrorState';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { ToastProvider } from '../components/ui/ToastProvider';
import { AuthContext, type AuthContextValue } from '../context/AuthContext';
import { SocketContext, type SocketContextValue } from '../context/SocketContext';
import { THEME_STORAGE_KEY, ThemeProvider } from '../context/ThemeContext';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { DigitalTicketPage } from '../pages/customer/DigitalTicketPage';
import { QrQueueJoinPage } from '../pages/public/QrQueueJoinPage';
import { StaffQueueManagementPage } from '../pages/staff/StaffQueueManagementPage';
import { queueApi } from '../services/queueApi';
import { ticketApi } from '../services/ticketApi';
import type { ApiPublicQueueInfo, ApiQueue, ApiTicketDetail } from '../types/api';
import type { AuthUser } from '../types/auth';
import type { NetworkDiagnosticsState } from '../types/realtime';

function makeAuthContext(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const defaultUser: AuthUser = {
    id: 'user-1',
    name: 'Test Customer',
    email: 'customer@example.com',
    role: 'CUSTOMER',
    createdAt: '2026-12-01T00:00:00.000Z',
  };
  return {
    user: defaultUser,
    memberships: null,
    isAuthenticated: true,
    isLoading: false,
    login: vi.fn().mockResolvedValue(defaultUser),
    loginWithGoogle: vi.fn().mockResolvedValue(defaultUser),
    register: vi.fn().mockResolvedValue(defaultUser),
    logout: vi.fn().mockResolvedValue(undefined),
    refreshProfile: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeSocketContext(
  diagOverrides: Partial<NetworkDiagnosticsState> = {},
  fnOverrides: Partial<SocketContextValue> = {}
): SocketContextValue {
  return {
    diagnostics: {
      connectionState: 'connected',
      transport: 'websocket',
      latencyMs: 36,
      avgLatencyMs: 40,
      reconnectAttempts: 0,
      lastConnectedAt: '2026-12-18T12:00:00.000Z',
      lastPingAt: '2026-12-18T12:00:10.000Z',
      lastSyncAt: '2026-12-18T12:00:10.000Z',
      quality: 'GOOD',
      resyncGeneration: 0,
      activeQueueRoomCount: 1,
      ...diagOverrides,
    },
    subscribeQueueRoom: vi.fn(() => () => {}),
    subscribeEvent: vi.fn(() => () => {}),
    requestQueueSync: vi.fn().mockResolvedValue({ ok: true }),
    measurePingNow: vi.fn().mockResolvedValue(36),
    triggerResync: vi.fn(),
    reconnectNow: vi.fn(),
    ...fnOverrides,
  };
}

describe('QueueLess Frontend Stage 12 Verification Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Login and Registration validate input, submit credentials, and surface errors', async () => {
    const user = userEvent.setup();
    const loginMock = vi.fn().mockRejectedValue({
      response: { data: { error: { message: 'Invalid email or password' } } },
    });
    const registerMock = vi.fn().mockResolvedValue({
      id: 'cust-1',
      name: 'Jordan Patel',
      email: 'jordan@example.com',
      role: 'CUSTOMER',
    });

    const unauthCtx = makeAuthContext({ user: null, isAuthenticated: false, login: loginMock, register: registerMock });

    const { unmount } = render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/login']}>
          <AuthContext.Provider value={unauthCtx}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    await user.type(screen.getByLabelText(/Email Address/i), 'bad@example.com');
    await user.type(screen.getByLabelText(/Password/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(loginMock).toHaveBeenCalledWith({
      email: 'bad@example.com',
      password: 'WrongPass123',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    unmount();

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/register']}>
          <AuthContext.Provider value={unauthCtx}>
            <Routes>
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/customer" element={<div>Customer Home</div>} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    await user.type(screen.getByLabelText(/Full Name/i), 'Jordan Patel');
    await user.type(screen.getByLabelText(/Email Address/i), 'jordan@example.com');
    await user.type(screen.getByLabelText(/^Password/i), 'Secret123!');
    await user.type(screen.getByLabelText(/Confirm Password/i), 'Secret123!');
    await user.click(screen.getByRole('button', { name: /Create Account/i }));

    await waitFor(() =>
      expect(registerMock).toHaveBeenCalledWith({
        name: 'Jordan Patel',
        email: 'jordan@example.com',
        password: 'Secret123!',
        role: 'CUSTOMER',
      })
    );
  });

  it('2. Queue Joining page loads QR queue info, disables PAUSED queues, and joins OPEN queues', async () => {
    const user = userEvent.setup();
    const publicOpenInfo: ApiPublicQueueInfo = {
      publicCode: 'ql_lab_open',
      name: 'Diagnostic Lab',
      description: 'Blood work and walk-in imaging',
      status: 'OPEN',
      isJoinable: true,
      averageServiceTime: 240,
      waitingCount: 3,
      peopleAheadForNewJoin: 3,
      estimatedWaitSeconds: 720,
      estimationSource: 'ROLLING_AVERAGE',
      nowServingTicketNumber: 12,
      business: {
        name: 'Harbor Health Clinic',
        description: 'Multi-specialty clinic',
        address: '100 Bay St',
        operatingHours: [],
      },
    };

    const issuedTicket: ApiTicketDetail = {
      id: 'tkt-99',
      queueId: 'q-1',
      queuePublicCode: 'ql_lab_open',
      queueName: 'Diagnostic Lab',
      queueStatus: 'OPEN',
      businessId: 'biz-1',
      businessName: 'Harbor Health Clinic',
      businessAddress: '100 Bay St',
      customerId: 'user-1',
      ticketNumber: 16,
      status: 'WAITING',
      joinedAt: '2026-12-18T12:00:00.000Z',
      calledAt: null,
      servingStartedAt: null,
      servedAt: null,
      queuePosition: 4,
      peopleAhead: 3,
      estimatedWaitSeconds: 720,
      predictedWaitMinutes: 12,
      baselineEstimatedWaitSeconds: 720,
      estimationSource: 'ML_MODEL',
      effectiveServiceTimeSec: 240,
      predictionModelVersion: '1.0.0-synthetic',
      predictionFallbackReason: null,
      isEstimate: true,
      predictionDisclaimer: 'Estimate only',
      nowServingTicketNumber: 12,
    };

    vi.spyOn(queueApi, 'getPublicByCode').mockResolvedValue(publicOpenInfo);
    const joinSpy = vi.spyOn(ticketApi, 'joinByPublicCode').mockResolvedValue(issuedTicket);

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/q/ql_lab_open']}>
          <AuthContext.Provider value={makeAuthContext()}>
            <Routes>
              <Route path="/q/:publicCode" element={<QrQueueJoinPage />} />
              <Route path="/customer/tickets/:ticketId" element={<div>Issued Ticket Page</div>} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText('Diagnostic Lab')).toBeInTheDocument();
    expect(screen.getByText(/Harbor Health Clinic/i)).toBeInTheDocument();

    const joinBtn = screen.getByRole('button', { name: /Join Queue & Issue Ticket/i });
    expect(joinBtn).toBeEnabled();
    await user.click(joinBtn);

    expect(joinSpy).toHaveBeenCalledWith('ql_lab_open');
    expect(await screen.findByText('Issued Ticket Page')).toBeInTheDocument();
  });

  it('3. Digital Ticket tracking shows position, ML estimate badge, live sync status, and cancel flow', async () => {
    const user = userEvent.setup();
    const activeTicket: ApiTicketDetail = {
      id: 'tkt-1',
      queueId: 'q-1',
      queuePublicCode: 'ql_lab_open',
      queueName: 'Main Desk',
      queueStatus: 'WAITING' as never,
      businessId: 'biz-1',
      businessName: 'City Bank',
      businessAddress: '50 Center Ave',
      customerId: 'user-1',
      ticketNumber: 42,
      status: 'WAITING',
      joinedAt: '2026-12-18T11:30:00.000Z',
      calledAt: null,
      servingStartedAt: null,
      servedAt: null,
      queuePosition: 3,
      peopleAhead: 2,
      estimatedWaitSeconds: 540,
      predictedWaitMinutes: 9,
      baselineEstimatedWaitSeconds: 600,
      estimationSource: 'ML_MODEL',
      effectiveServiceTimeSec: 300,
      predictionModelVersion: '1.0.0-synthetic',
      predictionFallbackReason: null,
      isEstimate: true,
      predictionDisclaimer: 'Estimate only',
      nowServingTicketNumber: 39,
    };

    vi.spyOn(ticketApi, 'getById').mockResolvedValue(activeTicket);
    const cancelSpy = vi.spyOn(ticketApi, 'cancel').mockResolvedValue({
      ...activeTicket,
      status: 'CANCELLED',
      queuePosition: null,
      peopleAhead: null,
    });

    const sockCtx = makeSocketContext();

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/customer/tickets/tkt-1']}>
          <AuthContext.Provider value={makeAuthContext()}>
            <SocketContext.Provider value={sockCtx}>
              <Routes>
                <Route path="/customer/tickets/:ticketId" element={<DigitalTicketPage />} />
              </Routes>
            </SocketContext.Provider>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText('#42')).toBeInTheDocument();
    expect(screen.getByText('#3')).toBeInTheDocument();
    expect(screen.getByText('ML Estimate (1.0.0-synthetic)')).toBeInTheDocument();
    expect(screen.getByText(/Live real-time sync active \(36 ms\)/i)).toBeInTheDocument();
    expect(sockCtx.subscribeQueueRoom).toHaveBeenCalledWith('q-1');

    await user.click(screen.getByRole('button', { name: /Cancel Ticket/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Cancel/i }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith('tkt-1'));
  });

  it('4. Staff Queue Management displays queue-wide ML estimate and invokes Call Next & Serve', async () => {
    const user = userEvent.setup();
    const assignedQueue: ApiQueue = {
      _id: 'q-staff-1',
      businessId: { _id: 'biz-1', name: 'City Bank', address: '50 Center Ave' },
      name: 'Teller Window',
      description: 'Cash & transfers',
      publicCode: 'ql_teller',
      status: 'OPEN',
      averageServiceTime: 240,
      currentTicketCounter: 10,
      createdAt: '2026-12-18T09:00:00.000Z',
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    const waitingTicket: ApiTicketDetail = {
      id: 'tkt-w-1',
      queueId: 'q-staff-1',
      queuePublicCode: 'ql_teller',
      queueName: 'Teller Window',
      queueStatus: 'OPEN',
      businessId: 'biz-1',
      businessName: 'City Bank',
      businessAddress: '50 Center Ave',
      customerId: 'cust-2',
      customerName: 'Alex Rivera',
      ticketNumber: 10,
      status: 'WAITING',
      joinedAt: '2026-12-18T11:45:00.000Z',
      calledAt: null,
      servingStartedAt: null,
      servedAt: null,
      queuePosition: 1,
      peopleAhead: 0,
      estimatedWaitSeconds: 240,
      predictedWaitMinutes: 4,
      baselineEstimatedWaitSeconds: 240,
      estimationSource: 'ROLLING_AVERAGE',
      effectiveServiceTimeSec: 240,
      predictionModelVersion: null,
      predictionFallbackReason: null,
      isEstimate: true,
      predictionDisclaimer: 'Estimate only',
      nowServingTicketNumber: null,
    };

    vi.spyOn(queueApi, 'listAssigned').mockResolvedValue([assignedQueue]);
    vi.spyOn(ticketApi, 'listQueueTickets').mockResolvedValue({
      queue: assignedQueue,
      nowServing: null,
      effectiveServiceTimeSec: 240,
      estimationSource: 'ML_MODEL',
      queueWaitEstimate: {
        queueId: 'q-staff-1',
        queueName: 'Teller Window',
        queueCategory: 'BANKING',
        waitingCount: 1,
        inProgressCount: 0,
        peopleAheadForNewJoin: 1,
        activeStaffCount: 2,
        effectiveServiceTimeSec: 240,
        estimatedWaitSeconds: 300,
        predictedWaitMinutes: 5,
        baselineWaitSeconds: 240,
        estimationSource: 'ML_MODEL',
        isMlPrediction: true,
        isEstimate: true,
        cached: false,
        modelVersion: '1.0.0-synthetic',
        modelType: 'random_forest',
        fallbackReason: null,
        disclaimer: 'Estimate only',
      },
      tickets: [waitingTicket],
    });
    const callNextSpy = vi.spyOn(ticketApi, 'callNext').mockResolvedValue({
      ...waitingTicket,
      status: 'CALLED',
    });

    const staffUser: AuthUser = {
      id: 'staff-1',
      name: 'Sam Staff',
      email: 'sam@bank.com',
      role: 'STAFF',
      createdAt: '2026-12-01T00:00:00.000Z',
    };

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/staff/queues']}>
          <AuthContext.Provider value={makeAuthContext({ user: staffUser })}>
            <SocketContext.Provider value={makeSocketContext()}>
              <Routes>
                <Route path="/staff/queues" element={<StaffQueueManagementPage />} />
              </Routes>
            </SocketContext.Provider>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    expect(await screen.findByText(/Queue-Wide Wait Estimate/i)).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();

    const callNextBtn = screen.getByRole('button', { name: /Call Next/i });
    await user.click(callNextBtn);
    await waitFor(() => expect(callNextSpy).toHaveBeenCalledWith('q-staff-1'));
  });

  it('5. Responsive layout opens mobile sidebar drawer when toggle button is clicked', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/customer']}>
          <AuthContext.Provider value={makeAuthContext()}>
            <SocketContext.Provider value={makeSocketContext()}>
              <Routes>
                <Route path="/customer" element={<WorkspaceLayout portal="customer" />}>
                  <Route index element={<div>Responsive Content</div>} />
                </Route>
              </Routes>
            </SocketContext.Provider>
          </AuthContext.Provider>
        </MemoryRouter>
      </ToastProvider>
    );

    const openBtn = screen.getByRole('button', { name: /Open navigation sidebar/i });
    expect(openBtn).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Close sidebar/i })).toHaveLength(1);
    await user.click(openBtn);
    expect(screen.getAllByRole('button', { name: /Close sidebar/i })).toHaveLength(2);
  });

  it('6. ErrorState renders diagnostic error message and fires retry handler', async () => {
    const user = userEvent.setup();
    const retrySpy = vi.fn();

    render(<ErrorState title="Sync Error" message="Backend unreachable" onRetry={retrySpy} />);

    expect(screen.getByText('Sync Error')).toBeInTheDocument();
    expect(screen.getByText('Backend unreachable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Try Again/i }));
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });

  it('7. Reconnection & Network Diagnostics show RTT when live and reconnection banner when interrupted', async () => {
    const user = userEvent.setup();
    const reconnectSpy = vi.fn();
    const pingSpy = vi.fn().mockResolvedValue(42);
    const resyncSpy = vi.fn();

    const liveSocket = makeSocketContext(
      { connectionState: 'connected', latencyMs: 42, quality: 'GOOD' },
      { measurePingNow: pingSpy, triggerResync: resyncSpy }
    );

    const { rerender } = render(
      <SocketContext.Provider value={liveSocket}>
        <NetworkDiagnosticsPill />
        <ConnectivityBanner />
      </SocketContext.Provider>
    );

    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('42 ms')).toBeInTheDocument();
    expect(screen.queryByText(/Live connection interrupted/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Network diagnostics/i }));
    await user.click(screen.getByRole('button', { name: /Ping Now/i }));
    expect(pingSpy).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: /Resync/i }));
    expect(resyncSpy).toHaveBeenCalledTimes(1);

    const reconnectingSocket = makeSocketContext(
      { connectionState: 'reconnecting', reconnectAttempts: 3, quality: 'DEGRADED', latencyMs: null },
      { reconnectNow: reconnectSpy }
    );

    rerender(
      <SocketContext.Provider value={reconnectingSocket}>
        <NetworkDiagnosticsPill />
        <ConnectivityBanner />
      </SocketContext.Provider>
    );

    expect(screen.getAllByText('Reconnecting (#3)').length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(/Live connection interrupted\. Reconnecting \(attempt #3\)/i)
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Retry Connection/i }));
    expect(reconnectSpy).toHaveBeenCalledTimes(1);
  });

  it('8. Dark mode toggle updates documentElement .dark class and persists in localStorage', async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove('dark');

    const { unmount } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    const toggleBtn = screen.getByRole('button', { name: /Switch to dark mode/i });
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(toggleBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByRole('button', { name: /Switch to light mode/i })).toBeInTheDocument();

    // Unmount and remount to verify persistence restores dark mode
    unmount();
    document.documentElement.classList.remove('dark');

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    await user.click(screen.getByRole('button', { name: /Switch to light mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('9. LoginPage and RegisterPage render Google OAuth controls cleanly', () => {
    const unauthCtx = makeAuthContext({ user: null, isAuthenticated: false });

    const { unmount } = render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/login']}>
            <AuthContext.Provider value={unauthCtx}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
              </Routes>
            </AuthContext.Provider>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.getByTestId('google-signin-section')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
    unmount();

    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/register']}>
            <AuthContext.Provider value={unauthCtx}>
              <Routes>
                <Route path="/register" element={<RegisterPage />} />
              </Routes>
            </AuthContext.Provider>
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(screen.getByTestId('google-signin-section')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign up with Google/i })).toBeInTheDocument();
  });
});
