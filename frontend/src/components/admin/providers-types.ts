export type ProviderKind = "airline" | "hotel";

export type ProviderStatus = "active" | "deactivated" | "unknown";

export interface AdminProviderItem {
  id: string;
  type: ProviderKind;
  name: string;
  subtitle?: string;
  status: ProviderStatus;
}