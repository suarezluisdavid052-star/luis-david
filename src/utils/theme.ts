import type {
  AppThemeSettings,
  BorderRadiusPreset,
  FontScalePreset,
} from '../types.ts';

export const DEFAULT_THEME: AppThemeSettings = {
  brandName: 'Remittance Business',
  backgroundColor: '#E6E0F3',
  cardColor: '#FCFBF8',
  accentColor: '#5B4B8A',
  borderRadius: 'medium',
  fontScale: 'normal',
};

export interface ColorSwatchOption {
  id: string;
  label: string;
  hex: string;
}

export const BACKGROUND_PRESETS: ColorSwatchOption[] = [
  { id: 'lilac', label: 'Lila Suave', hex: '#E6E0F3' },
  { id: 'pearl', label: 'Gris Perla', hex: '#EAECEF' },
  { id: 'mint', label: 'Menta Pastel', hex: '#E0EFEA' },
  { id: 'mist', label: 'Azul Niebla', hex: '#E1EAF4' },
  { id: 'sand', label: 'Arena Cálida', hex: '#F0EAE1' },
];

export const CARD_PRESETS: ColorSwatchOption[] = [
  { id: 'ivory', label: 'Marfil Suave', hex: '#FCFBF8' },
  { id: 'white', label: 'Blanco Puro', hex: '#FFFFFF' },
  { id: 'lavender-mist', label: 'Lavanda Claro', hex: '#F7F4FC' },
  { id: 'cream', label: 'Crema Cálida', hex: '#FAF6EE' },
  { id: 'mint-ice', label: 'Menta Pálida', hex: '#F4FAF7' },
];

export const ACCENT_PRESETS: ColorSwatchOption[] = [
  { id: 'plum', label: 'Ciruela (Base)', hex: '#5B4B8A' },
  { id: 'emerald', label: 'Esmeralda', hex: '#2A755A' },
  { id: 'indigo', label: 'Índigo', hex: '#3B5B9A' },
  { id: 'berry', label: 'Terracota', hex: '#8F485A' },
  { id: 'slate', label: 'Pizarra', hex: '#374151' },
];

function parseHex(hex: string): [number, number, number] {
  const normalized = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    return [91, 75, 138];
  }
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

function mixColors(hexA: string, hexB: string, ratioB: number): string {
  const [r1, g1, b1] = parseHex(hexA);
  const [r2, g2, b2] = parseHex(hexB);
  const r = r1 * (1 - ratioB) + r2 * ratioB;
  const g = g1 * (1 - ratioB) + g2 * ratioB;
  const b = b1 * (1 - ratioB) + b2 * ratioB;
  return toHex(r, g, b);
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const RADIUS_VALUES: Record<
  BorderRadiusPreset,
  { card: string; control: string; modal: string }
> = {
  soft: { card: '0.625rem', control: '0.5rem', modal: '0.875rem' },
  medium: { card: '1rem', control: '0.75rem', modal: '1.25rem' },
  rounded: { card: '1.5rem', control: '1rem', modal: '1.75rem' },
};

const FONT_SCALE_VALUES: Record<FontScalePreset, string> = {
  normal: '1',
  large: '1.1',
};

export function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

export function normalizeThemeSettings(
  raw: Partial<AppThemeSettings> | undefined,
): AppThemeSettings {
  const brandName =
    typeof raw?.brandName === 'string' && raw.brandName.trim()
      ? raw.brandName.trim().slice(0, 48)
      : DEFAULT_THEME.brandName;

  const borderRadius: BorderRadiusPreset =
    raw?.borderRadius === 'soft' ||
    raw?.borderRadius === 'medium' ||
    raw?.borderRadius === 'rounded'
      ? raw.borderRadius
      : DEFAULT_THEME.borderRadius;

  const fontScale: FontScalePreset =
    raw?.fontScale === 'normal' || raw?.fontScale === 'large'
      ? raw.fontScale
      : DEFAULT_THEME.fontScale;

  return {
    brandName,
    backgroundColor: normalizeHex(
      raw?.backgroundColor,
      DEFAULT_THEME.backgroundColor,
    ),
    cardColor: normalizeHex(raw?.cardColor, DEFAULT_THEME.cardColor),
    accentColor: normalizeHex(raw?.accentColor, DEFAULT_THEME.accentColor),
    borderRadius,
    fontScale,
  };
}

export function applyThemeToDocument(theme: AppThemeSettings): void {
  const root = document.documentElement;
  const radius = RADIUS_VALUES[theme.borderRadius] ?? RADIUS_VALUES.medium;
  const fontScale = FONT_SCALE_VALUES[theme.fontScale] ?? '1';

  const surfaceMuted = mixColors(theme.cardColor, theme.backgroundColor, 0.35);
  const surfacePill = mixColors(theme.cardColor, theme.backgroundColor, 0.58);
  const borderColor = mixColors(theme.backgroundColor, '#1E1B2E', 0.12);
  const borderSubtle = mixColors(theme.backgroundColor, '#1E1B2E', 0.06);

  const accentHover = mixColors(theme.accentColor, '#120F1D', 0.18);
  const accentSoft = mixColors(theme.accentColor, '#FFFFFF', 0.85);
  const accentInk = mixColors(theme.accentColor, '#1E1B2E', 0.16);
  const accentLuminance = getRelativeLuminance(theme.accentColor);
  const accentContrast = accentLuminance > 0.45 ? '#1E1B2E' : '#FCFBF8';

  root.style.setProperty('--app-bg', theme.backgroundColor);
  root.style.setProperty('--app-surface', theme.cardColor);
  root.style.setProperty('--app-surface-muted', surfaceMuted);
  root.style.setProperty('--app-surface-pill', surfacePill);
  root.style.setProperty('--app-border', borderColor);
  root.style.setProperty('--app-border-subtle', borderSubtle);
  root.style.setProperty('--app-accent', theme.accentColor);
  root.style.setProperty('--app-accent-hover', accentHover);
  root.style.setProperty('--app-accent-soft', accentSoft);
  root.style.setProperty('--app-accent-ink', accentInk);
  root.style.setProperty('--app-accent-contrast', accentContrast);
  root.style.setProperty('--app-radius-card', radius.card);
  root.style.setProperty('--app-radius-control', radius.control);
  root.style.setProperty('--app-radius-modal', radius.modal);
  root.style.setProperty('--app-font-scale', fontScale);

  const displayBrand = theme.brandName.trim() || DEFAULT_THEME.brandName;
  document.title = `${displayBrand} — Gestión de Órdenes y Cuadres`;
}
