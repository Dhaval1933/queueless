import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { AlertCircle, ArrowRight, LockKeyhole } from 'lucide-react';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { FormField, TextInput } from '../../components/ui/FormFields';
import { useToast } from '../../components/ui/ToastProvider';
import { getHomeRouteForRole } from '../../context/AuthContext';
import { useAuth } from '../../hooks/useAuth';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, loginWithGoogle, isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sessionExpired = searchParams.get('reason') === 'session_expired';
  const redirectFrom = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(redirectFrom || getHomeRouteForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate, redirectFrom]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ email: email.trim(), password });
      showToast({
        title: 'Signed in',
        message: `Welcome back, ${signedInUser.name}.`,
        tone: 'success',
      });
      navigate(redirectFrom || getHomeRouteForRole(signedInUser.role), { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setErrorMessage(
        axiosErr.response?.data?.error?.message || 'Unable to sign in. Please verify your credentials.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const signedInUser = await loginWithGoogle({ credential });
      showToast({
        title: 'Signed in with Google',
        message: `Welcome back, ${signedInUser.name}.`,
        tone: 'success',
      });
      navigate(redirectFrom || getHomeRouteForRole(signedInUser.role), { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setErrorMessage(
        axiosErr.response?.data?.error?.message ||
          'Google sign-in failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B162C] text-white">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#0B162C]">
          Sign in to QueueLess 2.0
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Access your Customer, Staff, or Admin workspace.
        </p>
      </div>

      <Card>
        {sessionExpired && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>Your session expired. Please sign in again to continue.</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Email Address" htmlFor="login-email" required>
            <TextInput
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.com"
            />
          </FormField>

          <FormField label="Password" htmlFor="login-password" required>
            <TextInput
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </FormField>

          <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
            Sign In
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            or
          </span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <GoogleSignInButton
          mode="signin"
          disabled={submitting}
          onCredential={handleGoogleCredential}
          onError={(msg) => setErrorMessage(msg)}
        />

        <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          Don&apos;t have an account?{' '}
          <Link
            to="/register"
            state={location.state}
            className="font-semibold text-[#2558B8] hover:underline"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
