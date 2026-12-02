import React from "react";
import { View } from "react-native";
import type { HistoryBannerProps } from "./ads";

export function HistoryBanner({ canRequestAds }: HistoryBannerProps) {
  const noFill = new URLSearchParams(window.location.search).get("noFill") === "1";
  return canRequestAds && !noFill
    ? <View testID="dev-history-banner" style={{ height: 50 }} />
    : null;
}
