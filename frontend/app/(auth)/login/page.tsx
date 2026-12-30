"use client";

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../../context/AuthContext';
import Link from 'next/link';

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  remember: z.boolean()
});

type LoginForm = z.infer<typeof schema>;

const LoginPage = () => {
  const { login, loading, initialized } = useAuth();
  const {
    handleSubmit,
    register,
    formState: { errors }
  } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { remember: false }
  });

  const onSubmit = handleSubmit(async (values: LoginForm) => {
    try {
      await login(values.email, values.password, { remember: values.remember });
    } catch (error) {
      console.error('Login error', error);
      // Error toast emitted by AuthContext; swallow to prevent unhandled rejection.
    }
  });

  return (
    <section className="mx-auto w-full max-w-md pt-6 sm:pt-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-7 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-700">CapManage</p>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Welcome back</h1>
        <p className="text-sm leading-6 text-slate-600">Sign in to see your projects, feedback and deadlines.</p>
      </div>
      <form onSubmit={onSubmit} className="space-y-5">
        <div className="space-y-1">
          <label htmlFor="email" className="text-sm font-medium text-slate-700">
            Email
          </label>
          <input
            id="email"
            type="email"
            {...register('email')}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="you@example.com"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
          {errors.email ? <p id="email-error" role="alert" className="text-xs text-red-600">{errors.email.message}</p> : null}
        </div>
        <div className="space-y-1">
          <label htmlFor="password" className="text-sm font-medium text-slate-700">
            Password
          </label>
          <input
            id="password"
            type="password"
            {...register('password')}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="Enter your password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
          />
          {errors.password ? <p id="password-error" role="alert" className="text-xs text-red-600">{errors.password.message}</p> : null}
        </div>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-slate-600">
            <input
              type="checkbox"
              {...register('remember')}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Stay signed in on this device</span>
          </label>
          <a className="text-indigo-600 hover:underline" href="/forgot-password">
            Forgot password?
          </a>
        </div>
        <button
          type="submit"
          className="w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-indigo-200"
          disabled={loading || !initialized}
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        New to CapManage? <Link href="/register" className="font-medium text-indigo-700 hover:underline">Create an account</Link>
      </p>
      </div>
    </section>
  );
};

export default LoginPage;
