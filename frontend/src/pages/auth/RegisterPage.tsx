import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AxiosError } from 'axios';
import { AlertCircle, ArrowRight, UserPlus } from 'lucide-react';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { FormField, SelectInput, TextInput } from '../../components/ui/FormFields';
import { useToast } from '../../components/ui/ToastProvider';
import { getHomeRouteForRole } from '../../context/AuthContext';
import { useAuth } from '../../hooks/useAuth';
import type { UserRole } from '../../types/auth';

export function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { register, loginWithGoogle, isAuthenticated, user } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CUSTOMER');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const redirectFrom = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(redirectFrom || getHomeRouteForRole(user.role), { replace: true });
    }
  }, [isAuthenticated, user, navigate, redirectFrom]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }
    if (!email.trim()) {
      setErrorMessage('Email address is required.');
      return;
    }
    if (password.length < 8 || !/(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
      setErrorMessage('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const createdUser = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      showToast({
        title: 'Account created',
        message: `Signed in as ${createdUser.name} (${createdUser.role}).`,
        tone: 'success',
      });
      navigate(redirectFrom || getHomeRouteForRole(createdUser.role), { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setErrorMessage(
        axiosErr.response?.data?.error?.message || 'Registration failed. Please check your details.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const signedInUser = await loginWithGoogle({ credential, role });
      showToast({
        title: 'Signed in with Google',
        message: `Welcome, ${signedInUser.name} (${signedInUser.role}).`,
        tone: 'success',
      });
      navigate(redirectFrom || getHomeRouteForRole(signedInUser.role), { replace: true });
    } catch (err) {
      const axiosErr = err as AxiosError<{ error?: { message?: string } }>;
      setErrorMessage(
        axiosErr.response?.data?.error?.message ||
          'Google sign-up failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6 sm:py-16">
      <div className="mb-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B162C] text-white">
          <UserPlus className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#0B162C]">
          Create your QueueLess account
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          Choose your role to start joining queues or managing operations.
        </p>
      </div>

      <Card>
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
          <FormField label="Full Name" htmlFor="reg-name" required>
            <TextInput
              id="reg-name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jordan Patel"
            />
          </FormField>

          <FormField label="Email Address" htmlFor="reg-email" required>
            <TextInput
              id="reg-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jordan@example.com"
            />
          </FormField>

          <FormField label="Account Role" htmlFor="reg-role" required>
            <SelectInput
              id="reg-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              <option value="CUSTOMER">Customer (Join &amp; track queues)</option>
              <option value="STAFF">Staff (Operate assigned counters)</option>
              <option value="ADMIN">Admin (Manage businesses &amp; analytics)</option>
            </SelectInput>
          </FormField>

          <FormField
            label="Password"
            htmlFor="reg-password"
            hint="At least 8 characters with 1 letter and 1 number"
            required
          >
            <TextInput
              id="reg-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
            />
          </FormField>

          <FormField label="Confirm Password" htmlFor="reg-confirm" required>
            <TextInput
              id="reg-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
            />
          </FormField>

          <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
            Create Account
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

        <p className="mb-2.5 text-center text-[11px] text-slate-500">
          Your selected role (<span className="font-semibold text-slate-700">{role}</span>) applies
          to new Google accounts.
        </p>

        <GoogleSignInButton
          mode="signup"
          disabled={submitting}
          onCredential={handleGoogleCredential}
          onError={(msg) => setErrorMessage(msg)}
        />

        <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-600">
          Already registered?{' '}
          <Link
            to="/login"
            state={location.state}
            className="font-semibold text-[#2558B8] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
