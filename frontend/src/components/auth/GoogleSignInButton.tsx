import { useEffect, useRef, useState } from 'react';
import { env } from '../../config/env';
import { useTheme } from '../../hooks/useTheme';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  mode: 'signin' | 'signup';
  onCredential: (credential: string) => void | Promise<void>;
  onError?: (message: string) => void;
  disabled?: boolean;
  clientId?: string;
}

const GIS_SCRIPT_ID = 'google-identity-services-script';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

function loadGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }

    const existing = document.getElementById(GIS_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Google Sign-In script')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.id = GIS_SCRIPT_ID;
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
    document.head.appendChild(script);
  });
}

function GoogleGlyph() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function GoogleSignInButton({
  mode,
  onCredential,
  onError,
  disabled = false,
  clientId = env.googleClientId,
}: GoogleSignInButtonProps) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [scriptError, setScriptError] = useState<string | null>(null);

  useEffect(() => {
    onCredentialRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    if (!clientId) return;

    let cancelled = false;
    setScriptError(null);

    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled) return;
        const googleId = window.google?.accounts?.id;
        const parent = containerRef.current;
        if (!googleId || !parent) return;

        googleId.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response.credential) {
              onErrorRef.current?.('Google did not return a valid sign-in credential.');
              return;
            }
            void onCredentialRef.current(response.credential);
          },
          auto_select: false,
          cancel_on_tap_outside: true,
        });

        parent.innerHTML = '';
        const computedWidth = Math.max(220, Math.min(380, parent.clientWidth || 340));
        googleId.renderButton(parent, {
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          text: mode === 'signup' ? 'signup_with' : 'continue_with',
          shape: 'rectangular',
          width: computedWidth,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setScriptError('Unable to load Google Sign-In. Please try again later.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode, theme]);

  if (!clientId) {
    return (
      <div data-testid="google-signin-section" className="space-y-2">
        <button
          type="button"
          disabled
          className="flex h-10 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-medium text-slate-500 opacity-80"
        >
          <GoogleGlyph />
          <span>{mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
        </button>
        <p className="text-center text-[11px] text-slate-500">
          Configure <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> to enable Google
          Sign-In.
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="google-signin-section"
      className={disabled ? 'pointer-events-none opacity-60' : ''}
    >
      <div ref={containerRef} className="flex min-h-[42px] w-full items-center justify-center" />
      {scriptError && (
        <p role="alert" className="mt-2 text-center text-xs text-rose-600">
          {scriptError}
        </p>
      )}
    </div>
  );
}
