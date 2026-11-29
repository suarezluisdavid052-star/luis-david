export type Currency = 'USD' | 'CUP';

export type OrderStatus = 'Pendiente' | 'Confirmada';

export type RoleView = 'user' | 'manager';

export type WithdrawalStatus = 'Pendiente de Pago' | 'Pagada';

export type BorderRadiusPreset = 'soft' | 'medium' | 'rounded';

export type FontScalePreset = 'normal' | 'large';

export type InviteStatus = 'unused' | 'used' | 'revoked';

export type LicensePlanId = 'basic' | 'intermediate' | 'advanced';

export type LicenseStatus = 'active' | 'expired' | 'suspended';

export type EffectiveLicenseStatus = 'active' | 'grace' | 'expired' | 'suspended';

export interface LicensePlanDefinition {
  id: LicensePlanId;
  name: string;
  shortName: string;
  maxUsers: 3 | 6 | 10;
  monthlyPriceUsd: 10 | 15 | 20;
  description: string;
}

export interface LicenseState {
  planId: LicensePlanId;
  planName: string;
  maxUsers: 3 | 6 | 10;
  monthlyPriceUsd: number;
  activeUserCount: number;
  status: LicenseStatus;
  graceDays?: number;
  paymentMessage?: string;
  activatedAt: string;
  expiresAt: string;
  expiresAtMs: number;
  masterConfigured?: boolean;
  lastAuditId?: string;
  updatedAt: string;
}

export interface ManagerProfile {
  fullName: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  openAccess?: boolean;
  mustChangePassword?: boolean;
  lastAuditId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface InviteToken {
  token: string;
  status: InviteStatus;
  createdAt: string;
  createdBy: string;
  usedAt?: string;
  usedByUserId?: string;
  usedByUsername?: string;
}

export interface AppThemeSettings {
  brandName: string;
  backgroundColor: string;
  cardColor: string;
  accentColor: string;
  borderRadius: BorderRadiusPreset;
  fontScale: FontScalePreset;
}

export interface RemittanceOrder {
  id: string;
  userId?: string;
  senderName: string;
  confirmationCode: string;
  originalUsdAmount: number;
  currency: Currency;
  exchangeRateUsed: number;
  amount: number;
  status: OrderStatus;
  createdAt: string;
  confirmedAt?: string;
  receiptImageUrl?: string;
}

export interface WithdrawalOrder {
  id: string;
  code: string;
  userId: string;
  userName: string;
  createdAt: string;
  paidAt?: string;
  status: WithdrawalStatus;
  orderCount: number;
  totalUsd: number;
  totalCup: number;
  orderIds: string[];
  startDate: string;
  endDate: string;
  debtDiscountUsdSnapshot?: number;
  debtDiscountCupSnapshot?: number;
  netUsdSnapshot?: number;
  netCupSnapshot?: number;
}

export interface UserNotification {
  id: string;
  userId?: string;
  title: string;
  message: string;
  type: 'add' | 'deduct';
  addedUsd: number;
  addedCup: number;
  deductedUsd?: number;
  deductedCup?: number;
  createdAt: string;
  read: boolean;
}

export interface ClientUser {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  passwordSalt: string;
  debtUsd: number;
  debtCup: number;
  inviteTokenUsed?: string;
  createdAt: string;
  orders: RemittanceOrder[];
  notifications?: UserNotification[];
}

export interface BusinessState {
  exchangeRate: number;
  authenticatedUserId: string | null;
  isManagerAuthenticated: boolean;
  managerProfile: ManagerProfile | null;
  inviteTokens: InviteToken[];
  theme: AppThemeSettings;
  license: LicenseState;
  users: ClientUser[];
  withdrawalOrders: WithdrawalOrder[];
}
