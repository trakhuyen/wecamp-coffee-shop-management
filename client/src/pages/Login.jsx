import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { login } from '../api/auth';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField, { inputClass } from '../components/FormField';
import useAuth from '../hooks/useAuth';

export default function Login() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const nextErrors = {};
    if (!trimmedEmail) nextErrors.email = 'Please enter your email';
    if (!password) nextErrors.password = 'Please enter your password';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      await login({ email: trimmedEmail, password });
    } catch (err) {
      setFormError(err.message || 'Email or password is incorrect');
    } finally {
      setSubmitting(false);
    }
  }

  // Also runs right after a successful sign in: go back to the page that asked for it.
  if (user) return <Navigate to={state?.from ?? '/'} replace />;

  return (
    <AuthLayout title="Log in" subtitle="Sign in to manage your coffee shop inventory" error={formError}>
      <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
        <FormField id="login-email" label="Email" required error={fieldErrors.email}>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="owner@freshbrew.local"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            className={inputClass(Boolean(fieldErrors.email))}
          />
        </FormField>

        <FormField id="login-password" label="Password" required error={fieldErrors.password}>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.password)}
            className={inputClass(Boolean(fieldErrors.password))}
          />
        </FormField>

        <Button type="submit" variant="light" loading={submitting} className="auth-submit mt-2 h-11 w-full">
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-sm text-ink-500">
        Setting up your shop?{' '}
        <Link to="/signup" className="auth-link">
          Sign up
        </Link>
      </p>
    </AuthLayout>
  );
}
