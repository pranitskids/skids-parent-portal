/**
 * GST state codes for Indian states and UTs, vendored from
 * `skids-aws-platform/packages/shared/src/visa.ts` (`INDIAN_STATE_CODES`) so this
 * repo stays standalone. Keep in sync if the platform list changes.
 */
export const INDIAN_STATE_CODES = [
  'AN', 'AP', 'AR', 'AS', 'BR', 'CH', 'CG', 'DD', 'DL', 'GA', 'GJ', 'HP', 'HR', 'JH', 'JK', 'KA', 'KL', 'LA', 'LD',
  'MH', 'ML', 'MN', 'MP', 'MZ', 'NL', 'OD', 'PB', 'PY', 'RJ', 'SK', 'TN', 'TS', 'TR', 'UK', 'UP', 'WB',
] as const;

export type IndianStateCode = (typeof INDIAN_STATE_CODES)[number];
