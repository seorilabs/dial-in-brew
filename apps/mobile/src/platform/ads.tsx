import React from "react";
import { Platform } from "react-native";
import { AnchoredBanner } from "@seorilabs/app-mobile-kit";

export interface HistoryBannerProps {
  canRequestAds: boolean;
  backgroundColor: string;
  dividerColor: string;
}

export function HistoryBanner(props: HistoryBannerProps) {
  const releaseUnitId = (Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_ADMOB_IOS_BANNER_ID
    : process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID)?.trim();

  return (
    <AnchoredBanner
      {...props}
      canRequestAds={props.canRequestAds && (__DEV__ || Boolean(releaseUnitId))}
      unitId={__DEV__ ? undefined : releaseUnitId}
    />
  );
}
