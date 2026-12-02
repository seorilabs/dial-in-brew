import { createBackupEnvelope } from "@seorilabs/product-core";
import type { BrewPlatform } from "./brew-storage";

const prefix = "dial-in-brew.";
const storage = {
  async getString(key: string) {
    return window.localStorage.getItem(prefix + key);
  },
  async setString(key: string, value: string) {
    window.localStorage.setItem(prefix + key, value);
  },
};

export function useBrewPlatform(): BrewPlatform {
  const params = new URLSearchParams(window.location.search);
  const consent = { canRequestAds: params.get("consent") !== "denied", isPrivacyOptionsRequired: false };
  function storedKeys() {
    return Object.keys(window.localStorage).filter((key) => key.startsWith(prefix));
  }
  return {
    ready: true,
    consent,
    storage,
    async openPrivacyOptions() { return consent; },
    async exportLocalBackup() {
      const entries = storedKeys().map((key) => [key.slice(prefix.length), window.localStorage.getItem(key)]);
      const envelope = createBackupEnvelope("dial-in-brew", Object.fromEntries(entries), Date.now());
      const url = URL.createObjectURL(new Blob([JSON.stringify(envelope, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "dial-in-brew-backup.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return link.download;
    },
    async clearAllLocalData() {
      storedKeys().forEach((key) => window.localStorage.removeItem(key));
    },
  };
}
