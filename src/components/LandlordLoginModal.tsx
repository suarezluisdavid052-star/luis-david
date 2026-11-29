import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';

export interface LandlordSession {
  email: string;
  token: string;
  proofHash: string;
}

interface LandlordLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: LandlordSession) => void;
}

export function LandlordLoginModal({
  isOpen,
  onClose,
  onSuccess,
}: LandlordLoginModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setError(null);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Ingresa el correo y la contraseña exclusivos del arrendador.');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch('/api/landlord/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: cleanEmail,
          password,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        email?: string;
        token?: string;
        proofHash?: string;
        error?: string;
      };

      if (!response.ok || !data.ok || !data.token || !data.proofHash || !data.email) {
        setError(
          data.error ||
            'Acceso denegado. Correo o contraseña de arrendador incorrectos.',
        );
        return;
      }

      onSuccess({
        email: data.email,
        token: data.token,
        proofHash: data.proofHash,
      });
    } catch {
      setError('No se pudo verificar el acceso con el servidor. Intenta de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E1B2E]/55 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="landlord-login-title"
      onClick={onClose}
    >
      <div
        className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-t-3xl sm:rounded-[var(--app-radius-modal)] max-w-md w-full p-5 sm:p-6 shadow-xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#CFC4EA] rounded-full mx-auto sm:hidden" />

        <div className="flex items-start justify-between gap-3 border-b border-[var(--app-border-subtle)] pb-3.5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-accent-ink)] bg-[var(--app-accent-soft)] px-2.5 py-0.5 rounded-[var(--app-radius-control)]">
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              Acceso Reservado · Dueño / Arrendador
            </div>
            <h2
              id="landlord-login-title"
              className="font-display text-lg font-bold text-[#1E1B2E] pt-0.5"
            >
              Control de Licencia
            </h2>
            <p className="text-xs text-[#6A637E] leading-relaxed">
              Acceso maestro independiente para gestionar la vigencia, estado y cobro mensual de la aplicación.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar acceso de arrendador"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label
              htmlFor="landlord-email"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Correo del arrendador
            </label>
            <input
              id="landlord-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="correo@ejemplo.com"
              className="w-full min-h-[46px] px-3.5 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="landlord-password"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Contraseña maestra
            </label>
            <div className="relative">
              <input
                id="landlord-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError(null);
                }}
                placeholder="••••••••"
                className="w-full min-h-[46px] pl-3.5 pr-12 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6A637E] hover:text-[#1E1B2E] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface-pill)] hover:bg-[var(--app-accent-soft)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-60 rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              )}
              {isSubmitting ? 'Verificando...' : 'Entrar a Control de Licencia'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
