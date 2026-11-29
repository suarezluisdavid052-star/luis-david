import type { BusinessState } from '../types.ts';
import { createDefaultLicense } from '../utils/license.ts';
import { DEFAULT_THEME } from '../utils/theme.ts';

export const STORAGE_KEY = 'remittance_business_state_v6';
export const SESSION_STORAGE_KEY = 'remittance_business_session_v2';
export const LEGACY_V5_STORAGE_KEY = 'remittance_business_state_v5';
export const LEGACY_V5_SESSION_KEY = 'remittance_business_session_v1';
export const LEGACY_V4_STORAGE_KEY = 'remittance_business_state_v4';
export const V3_STORAGE_KEY = 'caudal_remesas_state_v3';
export const PREVIOUS_STORAGE_KEY = 'caudal_remesas_state_v2';
export const LEGACY_STORAGE_KEY = 'caudal_remesas_state_v1';

export function createInitialState(): BusinessState {
  return {
    exchangeRate: 320,
    authenticatedUserId: null,
    isManagerAuthenticated: false,
    managerProfile: null,
    inviteTokens: [],
    theme: { ...DEFAULT_THEME },
    license: createDefaultLicense(0),
    users: [],
    withdrawalOrders: [],
  };
}
