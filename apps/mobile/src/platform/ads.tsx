import React from "react";
import { AnchoredBanner } from "@seorilabs/app-mobile-kit";

export interface HistoryBannerProps {
  canRequestAds: boolean;
  backgroundColor: string;
  dividerColor: string;
}

export function HistoryBanner(props: HistoryBannerProps) {
  const releaseUnitId = process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID?.trim();

  return (
    <AnchoredBanner
      {...props}
      canRequestAds={props.canRequestAds && (__DEV__ || Boolean(releaseUnitId))}
      unitId={__DEV__ ? undefined : releaseUnitId}
    />
  );
}
