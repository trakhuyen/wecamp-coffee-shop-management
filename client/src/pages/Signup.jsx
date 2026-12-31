// Creates the shop owner. Staff do not sign up: the owner adds them on the Staff page.
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { getSignupStatus, register } from '../api/auth';
import AuthLayout from '../components/AuthLayout';
import Button from '../components/Button';
import FormField, { inputClass } from '../components/FormField';
import { ErrorState, Spinner } from '../components/States';
import useAsync from '../hooks/useAsync';
import useAuth from '../hooks/useAuth';
import { MIN_PASSWORD, validateAccount } from '../utils/validateAccount';

export default function Signup() {
  const { user } = useAuth();
  const status = useAsync(() => getSignupStatus(), []);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Also runs right after a successful sign up.
  if (user) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = validateAccount(form);
    if (!nextErrors.password && form.confirm !== form.password) nextErrors.confirm = 'Passwords do not match';
    setErrors(nextErrors);
    setFormError('');
    if (Object.keys(nextErrors).length) return;
    setSubmitting(true);
    try {
      await register({ fullName: form.fullName.trim(), email: form.email.trim(), password: form.password });
    } catch (err) {
      if (err.code === 'EMAIL_TAKEN') setErrors({ email: err.message });
      else setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const field = (id, key, label, props) => (
    <FormField id={id} label={label} required error={errors[key]} hint={props.hint}>
      <input
        id={id}
        type={props.type}
        autoComplete={props.autoComplete}
        placeholder={props.placeholder}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={Boolean(errors[key])}
        className={inputClass(Boolean(errors[key]))}
      />
    </FormField>
  );

  const closed = status.data && !status.data.open;
  return (
    <AuthLayout
      title="Sign up"
      subtitle={closed ? 'This shop already has an owner' : 'Create the owner account for your coffee shop'}
      error={formError}
    >
      {status.error ? (
        <ErrorState error={status.error} onRetry={status.reload} />
      ) : !status.data ? (
        <Spinner />
      ) : closed ? (
        <p className="auth-panel mt-6 rounded-2xl p-4 text-sm text-ink-700">
          If you work here, ask the owner to create a staff account for you, then log in with it.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          {field('signup-name', 'fullName', 'Full name', { type: 'text', autoComplete: 'name', placeholder: 'Your name' })}
          {field('signup-email', 'email', 'Email', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' })}
          {field('signup-password', 'password', 'Password', { type: 'password', autoComplete: 'new-password', hint: `At least ${MIN_PASSWORD} characters` })}
          {field('signup-confirm', 'confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
          <Button type="submit" variant="light" loading={submitting} className="auth-submit mt-2 h-11 w-full">
            Create owner account
          </Button>
        </form>
      )}
      <p className="mt-6 text-sm text-ink-500">
        Already have an account?{' '}
        <Link to="/login" className="auth-link">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
}
