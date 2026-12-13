export const LATEST_APK_VERSION_CODE = 5;
export const LATEST_APK_VERSION_NAME = "1.0.4";
export const LATEST_APK_SIZE_LABEL = "4.5 MB";
export const LATEST_APK_HIGHLIGHTS =
  "Direct 1-tap in-app updates, email verification deep links, & Gallery QR save.";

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
