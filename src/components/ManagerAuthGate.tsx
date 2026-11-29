import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import type { ManagerProfile } from '../types.ts';
import { verifyPassword } from '../utils/crypto.ts';

interface ManagerAuthGateProps {
  brandName: string;
  managerProfile: ManagerProfile | null;
  onSetupManager: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<void> | void;
  onLoginSuccess: () => void;
  onAttemptLandlordLogin?: (email: string, password: string) => Promise<boolean>;
}

export function ManagerAuthGate({
  brandName,
  managerProfile,
  onSetupManager,
  onLoginSuccess,
  onAttemptLandlordLogin,
}: ManagerAuthGateProps) {
  const isOpenMode = !managerProfile || Boolean(managerProfile.openAccess);
  const [showCredentialLogin, setShowCredentialLogin] = useState(false);
  const isSetupScreen = isOpenMode && !showCredentialLogin;

  // First-time / open setup fields
  const [fullName, setFullName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [showPass, setShowPass] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpenMode) {
      setShowCredentialLogin(false);
    }
  }, [isOpenMode]);

  const handleSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = fullName.trim();
    const cleanEmail = setupEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError('Ingresa el nombre completo del Manager.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    if (setupPassword.length < 4) {
      setError('La contraseña personalizada debe tener al menos 4 caracteres.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSetupManager({
        fullName: cleanName,
        email: cleanEmail,
        password: setupPassword,
      });
    } catch {
      setError('No se pudo guardar el perfil del Manager en la nube. Intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail || !loginPassword) {
      setError('Ingresa tu correo electrónico y contraseña de Manager.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (
        managerProfile &&
        !managerProfile.openAccess &&
        cleanEmail === managerProfile.email.trim().toLowerCase()
      ) {
        const isMatch = await verifyPassword(
          loginPassword,
          managerProfile.passwordSalt,
          managerProfile.passwordHash,
        );
        if (isMatch) {
          onLoginSuccess();
          return;
        }
      }

      if (onAttemptLandlordLogin) {
        const landlordOk = await onAttemptLandlordLogin(cleanEmail, loginPassword);
        if (landlordOk) {
          return;
        }
      }

      setError('Credenciales incorrectas. Verifica tu correo y contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto py-3 sm:py-8">
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-modal)] p-5 sm:p-7 shadow-[0_2px_12px_rgba(45,35,75,0.06)] space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2.5 py-1 rounded-[var(--app-radius-control)]">
            {isSetupScreen ? (
              <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isSetupScreen ? 'Acceso Inicial Abierto' : 'Portal Exclusivo de Manager'}
          </div>
          <h1 className="font-display text-xl font-bold text-[#1E1B2E] pt-1">
            {isSetupScreen
              ? `Configurar Manager de ${brandName}`
              : 'Acceso de Manager'}
          </h1>
          <p className="text-xs text-[#6A637E] leading-relaxed">
            {isSetupScreen
              ? 'Define tu nombre, correo electrónico y contraseña personalizada para comenzar. A partir de este registro, tu acceso quedará protegido con estas credenciales.'
              : 'Ingresa tu correo electrónico y contraseña oficial de Manager para acceder al panel de gestión.'}
          </p>
        </div>

        {isSetupScreen ? (
          <form onSubmit={handleSetupSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="manager-setup-name"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Nombre completo
              </label>
              <input
                id="manager-setup-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setError(null);
                }}
                placeholder="Ej. Carlos Suárez"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manager-setup-email"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Correo electrónico
              </label>
              <input
                id="manager-setup-email"
                type="email"
                autoComplete="email"
                value={setupEmail}
                onChange={(e) => {
                  setSetupEmail(e.target.value);
                  setError(null);
                }}
                placeholder="manager@remittancebusiness.com"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manager-setup-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Contraseña personalizada
              </label>
              <div className="relative">
                <input
                  id="manager-setup-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={setupPassword}
                  onChange={(e) => {
                    setSetupPassword(e.target.value);
                    setError(null);
                  }}
                  placeholder="Mínimo 4 caracteres"
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((prev) => !prev)}
                  aria-label={
                    showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
                >
                  {showPass ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manager-setup-confirm"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Confirmar contraseña
              </label>
              <input
                id="manager-setup-confirm"
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={setupConfirmPassword}
                onChange={(e) => {
                  setSetupConfirmPassword(e.target.value);
                  setError(null);
                }}
                placeholder="Repite la contraseña"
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
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer active:scale-[0.99]"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              {isSubmitting ? 'Guardando...' : 'Guardar Credenciales y Entrar'}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  setShowCredentialLogin(true);
                  setError(null);
                }}
                className="min-h-[38px] px-3 text-xs font-medium text-[#6A637E] hover:text-[#1E1B2E] underline-offset-2 hover:underline transition-colors cursor-pointer"
              >
                Ya tengo credenciales de acceso
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="manager-login-email"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Correo electrónico del Manager
              </label>
              <input
                id="manager-login-email"
                type="email"
                autoComplete="email"
                value={loginEmail}
                onChange={(e) => {
                  setLoginEmail(e.target.value);
                  setError(null);
                }}
                placeholder="correo@ejemplo.com"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="manager-login-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="manager-login-password"
                  type={showPass ? 'text' : 'password'}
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
                  onClick={() => setShowPass((prev) => !prev)}
                  aria-label={
                    showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'
                  }
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
                >
                  {showPass ? (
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
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              {isSubmitting ? 'Verificando...' : 'Entrar como Manager'}
            </button>

            {isOpenMode && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setShowCredentialLogin(false);
                    setError(null);
                  }}
                  className="min-h-[38px] px-3 text-xs font-medium text-[#6A637E] hover:text-[#1E1B2E] underline-offset-2 hover:underline transition-colors cursor-pointer"
                >
                  Volver a configuración inicial
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
