import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  Save,
  UserCog,
} from 'lucide-react';
import type {
  AppThemeSettings,
  BorderRadiusPreset,
  FontScalePreset,
  ManagerProfile,
} from '../types.ts';
import {
  ACCENT_PRESETS,
  BACKGROUND_PRESETS,
  CARD_PRESETS,
  DEFAULT_THEME,
} from '../utils/theme.ts';

interface ManagerCustomizationTabProps {
  theme: AppThemeSettings;
  managerProfile: ManagerProfile | null;
  isLicenseOperational?: boolean;
  onUpdateTheme: (nextTheme: AppThemeSettings) => void;
  onResetTheme: () => void;
  onUpdateManagerProfile: (payload: {
    fullName: string;
    email: string;
    newPassword?: string;
  }) => void;
}

export function ManagerCustomizationTab({
  theme,
  managerProfile,
  isLicenseOperational = true,
  onUpdateTheme,
  onResetTheme,
  onUpdateManagerProfile,
}: ManagerCustomizationTabProps) {
  const [brandInput, setBrandInput] = useState(theme.brandName);

  // Manager profile state
  const [fullName, setFullName] = useState(managerProfile?.fullName ?? '');
  const [email, setEmail] = useState(managerProfile?.email ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    setBrandInput(theme.brandName);
  }, [theme.brandName]);

  useEffect(() => {
    if (managerProfile) {
      setFullName(managerProfile.fullName);
      setEmail(managerProfile.email);
    }
  }, [managerProfile]);

  const handleSaveBrand = (e: FormEvent) => {
    e.preventDefault();
    if (!isLicenseOperational) return;
    const cleaned = brandInput.trim() || DEFAULT_THEME.brandName;
    setBrandInput(cleaned);
    onUpdateTheme({
      ...theme,
      brandName: cleaned.slice(0, 48),
    });
  };

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isLicenseOperational) return;
    setProfileError(null);

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setProfileError('El nombre del Manager debe tener al menos 2 caracteres.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError('Ingresa un correo electrónico válido.');
      return;
    }
    if (newPassword.trim() !== '') {
      if (newPassword.length < 4) {
        setProfileError('La nueva contraseña debe tener al menos 4 caracteres.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setProfileError('Las contraseñas nuevas no coinciden.');
        return;
      }
    }

    onUpdateManagerProfile({
      fullName: cleanName,
      email: cleanEmail,
      newPassword: newPassword.trim() !== '' ? newPassword : undefined,
    });
    setNewPassword('');
    setConfirmPassword('');
  };

  const radiusOptions: Array<{
    id: BorderRadiusPreset;
    label: string;
    hint: string;
  }> = [
    { id: 'soft', label: 'Suave', hint: 'Esquinas sutiles' },
    { id: 'medium', label: 'Medio', hint: 'Equilibrado' },
    { id: 'rounded', label: 'Pronunciado', hint: 'Muy redondeado' },
  ];

  const fontOptions: Array<{
    id: FontScalePreset;
    label: string;
    hint: string;
  }> = [
    { id: 'normal', label: 'Normal', hint: 'Tamaño estándar' },
    { id: 'large', label: 'Grande', hint: 'Mayor comodidad visual' },
  ];

  return (
    <section
      aria-labelledby="manager-customization-heading"
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
        <div>
          <h1
            id="manager-customization-heading"
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1E1B2E]"
          >
            Personalización y Estética
          </h1>
          <p className="text-xs text-[#4A445E] mt-0.5">
            Ajusta colores, bordes, tipografía, marca visible y tus credenciales de Manager en tiempo real
          </p>
        </div>

        <button
          type="button"
          disabled={!isLicenseOperational}
          onClick={onResetTheme}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-semibold text-[#4A445E] bg-[var(--app-surface)] hover:bg-[var(--app-surface-muted)] disabled:opacity-50 disabled:cursor-not-allowed border border-[var(--app-border)] rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Restaurar estética base
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
        {/* Bloque 1: Paleta de colores */}
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
          <div className="flex items-center gap-2 border-b border-[var(--app-border-subtle)] pb-3">
            <Palette className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1E1B2E]">
              Paleta de Colores en Tiempo Real
            </h2>
          </div>

          {/* Fondo principal */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4A445E]">
                Color de fondo principal
              </span>
              <span className="font-mono text-[11px] text-[#6A637E]">
                {theme.backgroundColor}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {BACKGROUND_PRESETS.map((preset) => {
                const selected =
                  theme.backgroundColor.toUpperCase() === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({ ...theme, backgroundColor: preset.hex })
                    }
                    className={`inline-flex items-center gap-2 min-h-[42px] px-3 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[#1E1B2E] font-semibold'
                        : 'border-[var(--app-border)] bg-white text-[#4A445E] hover:bg-[var(--app-surface-muted)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-[#1E1B2E]/20 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
              <label
                title="Elegir color de fondo personalizado"
                className="inline-flex items-center gap-1.5 min-h-[42px] px-2.5 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border border-[var(--app-border)] bg-white text-[#4A445E] cursor-pointer"
              >
                <input
                  type="color"
                  aria-label="Color de fondo personalizado"
                  value={theme.backgroundColor}
                  onChange={(e) =>
                    onUpdateTheme({
                      ...theme,
                      backgroundColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Libre</span>
              </label>
            </div>
          </div>

          {/* Color de tarjetas */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4A445E]">
                Color de tarjetas y paneles
              </span>
              <span className="font-mono text-[11px] text-[#6A637E]">
                {theme.cardColor}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {CARD_PRESETS.map((preset) => {
                const selected = theme.cardColor.toUpperCase() === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({ ...theme, cardColor: preset.hex })
                    }
                    className={`inline-flex items-center gap-2 min-h-[42px] px-3 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[#1E1B2E] font-semibold'
                        : 'border-[var(--app-border)] bg-white text-[#4A445E] hover:bg-[var(--app-surface-muted)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-[#1E1B2E]/20 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
              <label
                title="Elegir color de tarjeta personalizado"
                className="inline-flex items-center gap-1.5 min-h-[42px] px-2.5 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border border-[var(--app-border)] bg-white text-[#4A445E] cursor-pointer"
              >
                <input
                  type="color"
                  aria-label="Color de tarjetas personalizado"
                  value={theme.cardColor}
                  onChange={(e) =>
                    onUpdateTheme({
                      ...theme,
                      cardColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Libre</span>
              </label>
            </div>
          </div>

          {/* Color de acento / botones */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4A445E]">
                Color de acento y botones principales
              </span>
              <span className="font-mono text-[11px] text-[#6A637E]">
                {theme.accentColor}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const selected = theme.accentColor.toUpperCase() === preset.hex;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({ ...theme, accentColor: preset.hex })
                    }
                    className={`inline-flex items-center gap-2 min-h-[42px] px-3 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[#1E1B2E] font-semibold'
                        : 'border-[var(--app-border)] bg-white text-[#4A445E] hover:bg-[var(--app-surface-muted)]'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-[#1E1B2E]/20 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{preset.label}</span>
                  </button>
                );
              })}
              <label
                title="Elegir color de acento personalizado"
                className="inline-flex items-center gap-1.5 min-h-[42px] px-2.5 py-1.5 text-xs font-medium rounded-[var(--app-radius-control)] border border-[var(--app-border)] bg-white text-[#4A445E] cursor-pointer"
              >
                <input
                  type="color"
                  aria-label="Color de acento personalizado"
                  value={theme.accentColor}
                  onChange={(e) =>
                    onUpdateTheme({
                      ...theme,
                      accentColor: e.target.value.toUpperCase(),
                    })
                  }
                  className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Libre</span>
              </label>
            </div>
          </div>
        </div>

        {/* Bloque 2: Estética de interfaz y nombre comercial */}
        <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-5">
          <div className="flex items-center gap-2 border-b border-[var(--app-border-subtle)] pb-3">
            <Save className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#1E1B2E]">
              Estética de Interfaz y Marca Comercial
            </h2>
          </div>

          <form onSubmit={handleSaveBrand} className="space-y-2">
            <label
              htmlFor="custom-brand-name"
              className="block text-xs font-semibold text-[#4A445E]"
            >
              Nombre comercial visible en el encabezado
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="custom-brand-name"
                type="text"
                maxLength={48}
                value={brandInput}
                onChange={(e) => setBrandInput(e.target.value)}
                placeholder="Remittance Business"
                className="flex-1 min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
              <button
                type="submit"
                disabled={!isLicenseOperational}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                Aplicar nombre
              </button>
            </div>
          </form>

          {/* Radio de redondeo */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#4A445E]">
              Radio de redondeo de bordes
            </span>
            <div className="grid grid-cols-3 gap-2">
              {radiusOptions.map((opt) => {
                const selected = theme.borderRadius === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({ ...theme, borderRadius: opt.id })
                    }
                    className={`min-h-[54px] p-2.5 text-left rounded-[var(--app-radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[#1E1B2E]'
                        : 'border-[var(--app-border)] bg-white text-[#4A445E] hover:bg-[var(--app-surface-muted)]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-[#6A637E] mt-0.5">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tamaño de tipografía */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-[#4A445E]">
              Tamaño de tipografía global
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              {fontOptions.map((opt) => {
                const selected = theme.fontScale === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdateTheme({ ...theme, fontScale: opt.id })
                    }
                    className={`min-h-[54px] p-3 text-left rounded-[var(--app-radius-control)] border transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[#1E1B2E]'
                        : 'border-[var(--app-border)] bg-white text-[#4A445E] hover:bg-[var(--app-surface-muted)]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] text-[#6A637E] mt-0.5">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bloque 3: Datos del perfil del Manager */}
      <div className="bg-[var(--app-surface)] border border-[var(--app-border)] rounded-[var(--app-radius-card)] p-4 sm:p-5 shadow-[0_1px_4px_rgba(45,35,75,0.04)] space-y-4">
        <div className="flex items-center gap-2 border-b border-[var(--app-border-subtle)] pb-3">
          <UserCog className="w-4 h-4 text-[var(--app-accent-ink)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-[#1E1B2E]">
              Datos del Perfil del Manager
            </h2>
            <p className="text-xs text-[#6A637E]">
              Actualiza tu nombre, correo de acceso o contraseña personalizada
            </p>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-fullname"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Nombre completo
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-email"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Correo electrónico
              </label>
              <input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setProfileError(null);
                }}
                className="w-full min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="profile-new-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Nueva contraseña (opcional)
              </label>
              <div className="relative">
                <input
                  id="profile-new-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setProfileError(null);
                  }}
                  placeholder="Dejar vacío para mantener la actual"
                  className="w-full min-h-[46px] pl-3.5 pr-12 py-2 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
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
                htmlFor="profile-confirm-password"
                className="block text-xs font-semibold text-[#4A445E]"
              >
                Confirmar nueva contraseña
              </label>
              <input
                id="profile-confirm-password"
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setProfileError(null);
                }}
                placeholder="Repite si deseas cambiarla"
                className="w-full min-h-[46px] px-3.5 py-2 text-sm text-[#1E1B2E] placeholder:text-[#9A93AD] bg-white border border-[var(--app-border)] rounded-[var(--app-radius-control)] focus:outline-none focus:ring-2 focus:ring-[var(--app-accent)]/25 focus:border-[var(--app-accent)]"
              />
            </div>
          </div>

          {profileError && (
            <div className="flex items-start gap-2 p-3 rounded-[var(--app-radius-control)] bg-[#FCECEB] border border-[#F2CCC9] text-xs text-[#9C3D38]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{profileError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!isLicenseOperational}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded-[var(--app-radius-control)] transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              Guardar Datos del Manager
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
