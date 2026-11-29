import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';

interface UserAuthGateProps {
  mode: 'login' | 'invite' | 'invite_invalid';
  brandName: string;
  inviteErrorReason?: string;
  onLoginUser: (username: string, password: string) => Promise<string | null>;
  onRegisterWithInvite: (payload: {
    name: string;
    username: string;
    password: string;
  }) => Promise<string | null>;
  onSwitchToLogin: () => void;
  onBackToManagerPortal: () => void;
}

export function UserAuthGate({
  mode,
  brandName,
  inviteErrorReason,
  onLoginUser,
  onRegisterWithInvite,
  onSwitchToLogin,
  onBackToManagerPortal,
}: UserAuthGateProps) {
  // Login fields
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Invite registration fields
  const [fullName, setFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedUser = loginUsername.trim().toLowerCase();
    if (!normalizedUser || !loginPassword) {
      setError('Ingresa tu usuario y contraseña.');
      return;
    }

    setIsSubmitting(true);
    try {
      const err = await onLoginUser(normalizedUser, loginPassword);
      if (err) {
        setError(err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode !== 'invite') {
      setError(
        'El registro abierto está deshabilitado. Necesitas un enlace de invitación válido.',
      );
      return;
    }

    const cleanName = fullName.trim();
    const cleanUsername = regUsername.trim().toLowerCase().replace(/\s+/g, '');

    if (!cleanName) {
      setError('Ingresa tu nombre completo.');
      return;
    }
    if (!/^[a-z0-9._-]{3,64}$/.test(cleanUsername)) {
      setError(
        'El nombre de usuario debe tener entre 3 y 64 caracteres (solo letras, números, puntos, guiones o guion bajo).',
      );
      return;
    }
    if (cleanUsername === 'admin' || cleanUsername === 'manager') {
      setError('Ese nombre de usuario está reservado.');
      return;
    }
    if (regPassword.length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      const err = await onRegisterWithInvite({
        name: cleanName,
        username: cleanUsername,
        password: regPassword,
      });
      if (err) {
        setError(err);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (mode === 'invite_invalid') {
    return (
      <div className="max-w-md mx-auto py-3 sm:py-8">
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-5 sm:p-7 shadow-[0_2px_12px_rgba(45,35,75,0.06)] space-y-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9C3D38] bg-[#FCECEB] border border-[#F2CCC9] px-2.5 py-1 rounded-[var(--app-radius-control)]">
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              Registro Bloqueado
            </div>
            <h1 className="font-display text-xl font-bold text-[#1E1B2E]">
              Enlace de invitación no válido o ya utilizado
            </h1>
            <p className="text-xs text-[#4A445E] leading-relaxed">
              {inviteErrorReason ||
                'Este enlace de invitación era estrictamente de un solo uso y ya fue consumido o ha expirado. Solicita un nuevo enlace al Manager si aún no tienes cuenta.'}
            </p>
          </div>

          <div className="bg-[#FCECEB] border border-[#F2CCC9] rounded-[var(--app-radius-control)] p-3.5 flex items-start gap-2.5 text-xs text-[#9C3D38]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Por seguridad, cada invitación enviada por el Manager solo permite
              registrar una única cuenta.
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              Ya tengo cuenta · Iniciar sesión
            </button>
            <button
              type="button"
              onClick={onBackToManagerPortal}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Ir al Portal de Manager
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto py-3 sm:py-6 space-y-4">
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-5 sm:p-7 shadow-[0_2px_12px_rgba(45,35,75,0.06)] space-y-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2.5 py-1 rounded-[var(--app-radius-control)]">
            {mode === 'invite' ? (
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {mode === 'invite'
              ? 'Invitación Exclusiva · 1 Solo Uso'
              : `Acceso de Usuario · ${brandName}`}
          </div>
          <h1 className="font-display text-xl font-bold text-[#1E1B2E] pt-1">
            {mode === 'invite' ? 'Crear Cuenta de Usuario' : 'Iniciar Sesión'}
          </h1>
          <p className="text-xs text-[#6A637E]">
            {mode === 'invite'
              ? 'Has accedido mediante un enlace privado enviado por el Manager. Completa tus datos para activar tu cuenta.'
              : 'Ingresa con tu usuario y contraseña para gestionar tus órdenes y consultar tu balance.'}
          </p>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="user-login-username"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Usuario
              </label>
              <input
                id="user-login-username"
                type="text"
                autoComplete="username"
                value={loginUsername}
                onChange={(e) => {
                  setLoginUsername(e.target.value);
                  setError(null);
                }}
                placeholder="Tu nombre de usuario"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="user-login-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="user-login-password"
                  type={showLoginPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="••••••••"
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((prev) => !prev)}
                  aria-label={
                    showLoginPass ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
                >
                  {showLoginPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-4 h-4" aria-hidden="true" />
              )}
              {isSubmitting ? 'Verificando...' : 'Entrar a mi Cuenta'}
            </button>

            <div className="bg-[var(--app-surface-muted)] border border-[var(--app-border-subtle)] rounded-[var(--app-radius-control)] p-3 text-[11px] text-[#6A637E] leading-relaxed">
              El registro libre está bloqueado. Las cuentas nuevas solo pueden
              crearse mediante un enlace de invitación único enviado por el
              Manager.
            </div>

            <button
              type="button"
              onClick={onBackToManagerPortal}
              className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Volver al Portal de Manager
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="reg-fullname"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Nombre completo
              </label>
              <input
                id="reg-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError(null);
                }}
                placeholder="Ej. Lucía Fernández"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-username"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Usuario (sin espacios)
              </label>
              <input
                id="reg-username"
                type="text"
                autoComplete="username"
                value={regUsername}
                onChange={(e) => {
                  setRegUsername(e.target.value);
                  setError(null);
                }}
                placeholder="Ej. lucia"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm font-mono text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Contraseña personalizada
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showRegPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={regPassword}
                  onChange={(e) => {
                    setRegPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPass((prev) => !prev)}
                  aria-label={
                    showRegPass ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
                >
                  {showRegPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-confirm-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Confirmar contraseña
              </label>
              <input
                id="reg-confirm-password"
                type={showRegPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={regConfirmPassword}
                onChange={(e) => {
                  setRegConfirmPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Repite tu contraseña"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#FCFBF8] bg-[#2A755A] hover:bg-[#21634C] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="w-4 h-4" aria-hidden="true" />
              )}
              {isSubmitting ? 'Activando cuenta...' : 'Crear Cuenta y Entrar'}
            </button>

            <button
              type="button"
              onClick={onSwitchToLogin}
              className="w-full min-h-[42px] px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Ya tengo cuenta · Iniciar sesión
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
