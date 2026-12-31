/**
 * Solid Business pre-orders, as admins-service returns them
 * (`/admin/v1/business-preorders`).
 */

export type BusinessPreorderStatus = "paid" | "details_submitted" | "refunded";

export interface BusinessPreorderCompany {
  name?: string;
  countryCode?: string;
  registrationNumber?: string;
  website?: string;
  contactName?: string;
  contactEmail?: string;
  monthlyVolume?: string;
  useCase?: string;
}

export interface BusinessPreorderRow {
  id: string;
  userId: string;
  username?: string;
  email?: string;
  status: BusinessPreorderStatus;
  paidUsd: string;
  paidAt: string;
  companyName?: string;
  countryCode?: string;
  detailsSubmittedAt?: string;
  refundedAt?: string;
}

export interface BusinessPreorderList {
  items: BusinessPreorderRow[];
  total: number;
  page: number;
  limit: number;
  totals: Record<BusinessPreorderStatus, { count: number; paidUsd: number }>;
  /** Whether this admin may record refunds and change the settings. */
  canEdit: boolean;
}

export interface BusinessPreorderRefund {
  refundedAt: string;
  transactionHash?: string;
  note?: string;
  adminEmail: string;
  adminUid: string;
}

export interface BusinessPreorderDetail {
  id: string;
  userId: string;
  username?: string;
  email?: string;
  status: BusinessPreorderStatus;
  paidUsd: string;
  productFeeId: string;
  transactionHash?: string;
  chainId?: number;
  paidAt: string;
  company?: BusinessPreorderCompany;
  detailsSubmittedAt?: string;
  confirmationEmailSentAt?: string;
  refund?: BusinessPreorderRefund;
  createdAt?: string;
  updatedAt?: string;
  payment: {
    feeId: string;
    amountUsd: string;
    tokenAddress?: string;
    tokenAmount?: string;
    chainId?: number;
    transactionHash?: string;
    revenueRecordedAt?: string;
    voidedAt?: string;
  } | null;
}

export interface BusinessPreorderRefundInput {
  transactionHash?: string;
  note: string;
}

export interface BusinessPreorderRefundPreview {
  preorder: BusinessPreorderDetail;
  amountUsd: string;
  refundDeadline: string;
  pastDeadline: boolean;
  effects: string[];
  warnings: string[];
  previewHash: string;
}

export interface BusinessPreorderSettings {
  enabled: boolean;
  priceUsd: number;
  /** Minutes after a price change that a payment of the old price is still accepted. */
  priceChangeGraceMinutes: number;
  regularPriceUsd: number;
  launchLabel: string;
  refundDeadline: string;
  monthlyVolumeOptions: string[];
  confirmationTemplateId: number;
  testerUsernames: string[];
}

export type BusinessPreorderSettingsField = keyof BusinessPreorderSettings;

export interface BusinessPreorderSettingsView {
  settings: BusinessPreorderSettings;
  defaults: BusinessPreorderSettings;
  fields: Array<{ field: BusinessPreorderSettingsField; label: string }>;
  updatedAt: Partial<Record<BusinessPreorderSettingsField, string | null>>;
  canEdit: boolean;
}

export interface BusinessPreorderSettingsChange {
  field: BusinessPreorderSettingsField;
  key: string;
  label: string;
  from: string;
  to: string;
}

export interface BusinessPreorderSettingsPreview {
  current: BusinessPreorderSettings;
  proposed: BusinessPreorderSettings;
  changes: BusinessPreorderSettingsChange[];
  warnings: string[];
  previewHash: string;
}
