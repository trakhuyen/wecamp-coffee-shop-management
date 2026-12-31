// Shared frame of the Log in and Sign up pages: a frosted-glass card over the coffee-branch background.
// Colours of the shared form components on glass are set by `.auth-glass` in index.css.
import Icon from './Icon';

export default function AuthLayout({ title, subtitle, error, children }) {
  return (
    <div className="auth-background flex min-h-screen items-center justify-center px-4 py-8 sm:px-8">
      <main className="auth-glass grid w-full max-w-md overflow-hidden rounded-3xl lg:max-w-5xl lg:grid-cols-[1.1fr_1fr]">
        <div className="px-6 py-8 sm:px-10 lg:px-14 lg:py-12">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream-50 text-brand-700">
              <Icon name="cup" size={20} />
            </span>
            <span className="text-xl font-semibold text-ink-900">FreshBrew</span>
          </div>
          <h1 className="mt-7 text-4xl font-semibold text-ink-900">{title}</h1>
          <p className="mt-2 text-sm text-ink-500">{subtitle}</p>

          {error && (
            <div role="alert" className="mt-5 flex items-start gap-2.5 rounded-xl border border-out-fg/40 bg-out-bg px-3.5 py-2.5 text-sm text-out-fg">
              <Icon name="alert" size={18} className="mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {children}
        </div>

        <div className="hidden p-5 lg:block">
          <figure className="auth-panel group flex h-full flex-col items-center justify-center rounded-2xl px-8 py-10 text-center">
            <img
              src="/images/login-illustration.webp"
              alt=""
              width="720"
              height="860"
              className="h-auto max-h-80 w-auto transition duration-500 ease-out motion-safe:group-hover:-translate-y-1.5 motion-safe:group-hover:scale-[1.03]"
            />
            <figcaption className="mt-6 text-xl font-semibold text-ink-900">Hello, coffee people!</figcaption>
            <p className="mt-1 text-sm text-ink-500">See what is on the shelf before you open.</p>
          </figure>
        </div>
      </main>
    </div>
  );
}
