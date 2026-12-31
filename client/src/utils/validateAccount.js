// Same rules as createAccountBodySchema on the server.
export const MIN_PASSWORD = 8;

function validatePassword(password) {
  if (!password) return 'Please enter a password';
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
  if (new TextEncoder().encode(password).length > 72) return 'Password is too long';
  return undefined;
}

export function validateAccount({ fullName, email, password }) {
  const errors = {};
  if (!fullName.trim()) errors.fullName = 'Please enter a name';
  if (!email.trim()) errors.email = 'Please enter an email';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email, e.g. name@example.com';
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  return errors;
}
