import React, { useState } from 'react';
import { ApiError, ENABLE_DEMO_LOGIN } from '../api/client';
import { ShaurmekLogo } from '../components/icons/AppIcons';
import { useApp } from '../store/AppContext';

export const LoginPage: React.FC = () => {
  const { login } = useApp();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const performLogin = async (loginName: string, pass: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(loginName.trim(), pass);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Не удалось выполнить вход');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Введите логин и пароль');
      return;
    }
    performLogin(username, password);
  };

  const quickLogin = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    performLogin(u, p);
  };

  return (
    <div className="min-h-screen bg-background-canvas text-foreground-primary flex items-center justify-center p-lg">
      <div className="w-full max-w-[420px] bg-surface-card border border-border-subtle rounded-2xl p-xl flex flex-col gap-xl shadow-[0_12px_32px_rgba(24,24,27,0.06)]">
        <div className="flex items-center gap-md">
          <ShaurmekLogo size={38} />
          <div className="flex flex-col min-w-0">
            <h1 className="text-[20px] leading-[26px] font-semibold text-foreground-primary">Шаурмек</h1>
            <p className="text-[13px] leading-[18px] text-foreground-secondary">
              Точка #1 · Центр · Вход в систему
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-md">
          <div className="flex flex-col gap-xs">
            <label htmlFor="login-username" className="text-[13px] font-medium text-foreground-secondary">
              Логин
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={ENABLE_DEMO_LOGIN ? 'manager или cashier' : 'Введите логин'}
              className="h-[44px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[14px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          <div className="flex flex-col gap-xs">
            <label htmlFor="login-password" className="text-[13px] font-medium text-foreground-secondary">
              Пароль
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Введите пароль"
              className="h-[44px] px-md rounded-xl border border-border-subtle bg-background-canvas text-[14px] text-foreground-primary placeholder:text-foreground-muted focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="px-md py-sm rounded-xl bg-status-critical-bg border border-status-critical/25 text-[13px] font-medium text-status-critical"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="touch-press mt-xs h-[44px] rounded-xl bg-primary text-surface-card text-[14px] font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            {submitting ? 'Выполняется вход…' : 'Войти'}
          </button>
        </form>

        {ENABLE_DEMO_LOGIN && (
          <div className="pt-md border-t border-border-subtle flex flex-col gap-sm">
            <span className="text-[12px] font-medium text-foreground-secondary">Быстрый вход для проверки</span>
            <div className="grid grid-cols-2 gap-sm">
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('manager', 'manager123')}
                className="touch-press px-md py-sm rounded-xl border border-border-subtle bg-surface-muted/60 hover:bg-surface-muted text-left transition-colors cursor-pointer"
              >
                <div className="text-[13px] font-semibold text-foreground-primary">Управляющий</div>
                <div className="font-mono text-[11px] text-foreground-secondary">manager · manager123</div>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => quickLogin('cashier', 'cashier123')}
                className="touch-press px-md py-sm rounded-xl border border-border-subtle bg-surface-muted/60 hover:bg-surface-muted text-left transition-colors cursor-pointer"
              >
                <div className="text-[13px] font-semibold text-foreground-primary">Кассир</div>
                <div className="font-mono text-[11px] text-foreground-secondary">cashier · cashier123</div>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
