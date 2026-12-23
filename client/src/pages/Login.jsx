import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { login } from '../api/auth';
import Button from '../components/Button';
import FormField, { inputClass } from '../components/FormField';
import Icon from '../components/Icon';

export default function Login() {
  const navigate = useNavigate();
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
      navigate('/', { replace: true });
    } catch (err) {
      setFormError(err.message || 'Email or password is incorrect');
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(demoEmail, demoPassword) {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setFieldErrors({});
    setFormError('');
  }

  return (
    // #49 Figma "08 · Login" (desktop: illustration left, form right) and "M1 · Login" (mobile: cropped illustration on top).
    <div className="flex min-h-screen flex-col bg-white lg:grid lg:grid-cols-2">
      {/* Mobile banner: the illustration is scaled to 470/390 of the width and shifted up-left, as in the M1 frame. */}
      <div className="lg:hidden">
        <div className="relative mx-auto aspect-[390/400] w-full max-w-md overflow-hidden">
          <img src="/images/login-illustration.webp" alt="" width="720" height="860" className="absolute top-[-7.5%] left-[-10.26%] w-[120.5%] max-w-none" />
        </div>
      </div>
      <div className="hidden items-center justify-center p-10 lg:flex">
        <img src="/images/login-illustration.webp" alt="" width="720" height="860" className="h-auto max-h-[86vh] w-full max-w-xl object-contain" />
      </div>
      <div className="flex flex-1 justify-center px-6 pt-5 pb-10 lg:items-center lg:px-4 lg:py-10">
        <div className="w-full max-w-sm">
          <div className="hidden items-center gap-3 lg:flex">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-cream-100">
              <Icon name="cup" size={20} />
            </span>
            <span className="text-2xl font-semibold text-ink-900">FreshBrew</span>
          </div>
          <h1 className="text-3xl font-semibold text-ink-900 lg:mt-6">Log in</h1>
          <p className="mt-1 text-sm text-ink-500">Sign in to manage your coffee shop inventory</p>

          {formError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-out-fg/25 bg-out-bg px-3.5 py-2.5 text-sm text-out-fg"
            >
              <Icon name="alert" size={18} className="mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
            <FormField id="login-email" label="Email" required error={fieldErrors.email}>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="owner@freshbrew.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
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
                className={inputClass(Boolean(fieldErrors.password))}
              />
            </FormField>

            <Button type="submit" loading={submitting} className="mt-2 h-11 w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-6 rounded-2xl border border-cream-200 bg-cream-50 p-3.5 text-xs text-ink-700">
            <p className="font-medium text-ink-900">Demo accounts</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillDemo('owner@freshbrew.local', 'FreshBrewOwner123!')}
                className="rounded-lg border border-cream-300 bg-white px-2.5 py-1 font-medium text-ink-900 transition hover:bg-cream-100"
              >
                Use Owner
              </button>
              <button
                type="button"
                onClick={() => fillDemo('staff@freshbrew.local', 'FreshBrewStaff123!')}
                className="rounded-lg border border-cream-300 bg-white px-2.5 py-1 font-medium text-ink-900 transition hover:bg-cream-100"
              >
                Use Staff
              </button>
            </div>
          </div>

          <div className="mt-5 text-center">
            <Link to="/" className="text-sm font-medium text-brand-700 hover:underline">
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
