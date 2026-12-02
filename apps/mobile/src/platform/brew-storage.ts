import { useAppBootstrap } from "@seorilabs/app-mobile-kit";
import type { AdConsentState, KeyValueStoragePort } from "@seorilabs/product-core";

export interface BrewPlatform {
  ready: boolean;
  consent: AdConsentState;
  storage: Pick<KeyValueStoragePort, "getString" | "setString">;
  openPrivacyOptions: () => Promise<AdConsentState>;
  exportLocalBackup: () => Promise<string>;
  clearAllLocalData: () => Promise<void>;
}

const bannerOnlyPolicy = { maxAppOpenPerDay: 0 };

export function useBrewPlatform(): BrewPlatform {
  return useAppBootstrap({ appSlug: "dial-in-brew", dbName: "dial-in-brew.db", adPolicy: bannerOnlyPolicy });
}
