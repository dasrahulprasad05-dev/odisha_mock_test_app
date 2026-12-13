export const LATEST_APK_VERSION_CODE = 3;
export const LATEST_APK_VERSION_NAME = "1.0.2";
export const LATEST_APK_SIZE_LABEL = "4.5 MB";
export const LATEST_APK_HIGHLIGHTS =
  "Direct examodia.online launch and 1-tap PhonePe QR save to Gallery.";

export function shouldPromptApkUpdate(params: {
  isNativeAndroid: boolean;
  installedVersionCode?: number | null;
}): boolean {
  if (!params.isNativeAndroid) return false;
  const code =
    typeof params.installedVersionCode === "number" && Number.isFinite(params.installedVersionCode)
      ? params.installedVersionCode
      : 0;
  return code < LATEST_APK_VERSION_CODE;
}
