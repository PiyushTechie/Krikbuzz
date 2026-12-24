import type { User } from '@krikbuzz/shared';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, saveAuth } from '../lib/api';
import { FallingPassword } from './FallingPassword';

interface Props {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
  onSignupSuccess: (name: string) => void;
}

function KrikbuzzMark() {
  return (
    <img
      src="/krikbuzz-favicon.png"
      alt="Krikbuzz"
      className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5 shadow-sm"
    />
  );
}

export function AuthModal({ open, onClose, onAuthenticated, onSignupSuccess }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const pendingUserRef = useRef<User | null>(null);
  const signupNameRef = useRef<string | null>(null);
  const modeRef = useRef<'login' | 'signup'>('login');
  modeRef.current = mode;

  useEffect(() => {
    if (!open) {
      setMode('login');
      pendingUserRef.current = null;
      signupNameRef.current = null;
    }
  }, [open]);

  const handleSubmitAuth = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }): Promise<boolean | string> => {
    try {
      if (modeRef.current === 'signup') {
        const res = await api.signup(email, password, name);
        signupNameRef.current = res.user.name;
        return true;
      }
      const res = await api.login(email, password);
      saveAuth(res.token, res.user);
      pendingUserRef.current = res.user;
      return true;
    } catch (err) {
      return err instanceof ApiError ? err.message : 'Authentication failed';
    }
  };

  const handleSuccess = () => {
    if (modeRef.current === 'signup' && signupNameRef.current) {
      const createdName = signupNameRef.current;
      signupNameRef.current = null;
      onClose();
      onSignupSuccess(createdName);
    } else if (pendingUserRef.current) {
      const loggedIn = pendingUserRef.current;
      pendingUserRef.current = null;
      onAuthenticated(loggedIn);
      onClose();
    } else {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="auth-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Sign in or sign up"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          >
            <FallingPassword
              mode={mode}
              logo={<KrikbuzzMark />}
              onSubmitAuth={handleSubmitAuth}
              onSuccess={handleSuccess}
              onClose={onClose}
              onToggleMode={() => setMode((m) => (m === 'login' ? 'signup' : 'login'))}
              copy={
                mode === 'login'
                  ? {
                      title: 'Log in to Krikbuzz',
                      description: 'Predict overs, chat live & track the leaderboard.',
                      submit: 'Log in',
                      checking: 'Logging in',
                      done: 'Welcome back',
                    }
                  : {
                      title: 'Create fan account',
                      description: 'Join the live cricket match centre.',
                      submit: 'Sign up',
                      checking: 'Creating account',
                      done: 'Account created',
                    }
              }
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
