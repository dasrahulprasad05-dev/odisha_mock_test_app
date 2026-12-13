"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  LATEST_APK_HIGHLIGHTS,
  LATEST_APK_SIZE_LABEL,
  LATEST_APK_VERSION_CODE,
  LATEST_APK_VERSION_NAME,
  shouldPromptApkUpdate,
} from "@/lib/apk-release";

type NativeWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
  ExamOdiaAndroid?: {
    getVersionCode?: () => number;
    getAppVersion?: () => string;
  };
};

function getInstalledUpdateLabel(): string {
  if (typeof window === "undefined") return "";
  const w = window as NativeWindow;
  const isNativeAndroid = Boolean(
    w.Capacitor &&
      typeof w.Capacitor.isNativePlatform === "function" &&
      w.Capacitor.isNativePlatform() &&
      typeof w.Capacitor.getPlatform === "function" &&
      w.Capacitor.getPlatform() === "android",
  );
  if (!isNativeAndroid) return "";

  try {
    if (window.sessionStorage.getItem(`examodia_apk_dismiss_${LATEST_APK_VERSION_CODE}`) === "1") {
      return "";
    }
  } catch {
    // Ignore restricted storage contexts.
  }

  const installedCode =
    typeof w.ExamOdiaAndroid?.getVersionCode === "function" ? w.ExamOdiaAndroid.getVersionCode() : 0;
  if (!shouldPromptApkUpdate({ isNativeAndroid: true, installedVersionCode: installedCode })) {
    return "";
  }

  const installedVersion =
    typeof w.ExamOdiaAndroid?.getAppVersion === "function" ? w.ExamOdiaAndroid.getAppVersion().trim() : "";
  return installedVersion || "1.0.1 or older";
}

function emptySubscribe(): () => void {
  return () => undefined;
}

export default function ApkUpdateBanner() {
  const outdatedVersion = useSyncExternalStore(emptySubscribe, getInstalledUpdateLabel, () => "");
  const [dismissed, setDismissed] = useState(false);

  if (!outdatedVersion || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(`examodia_apk_dismiss_${LATEST_APK_VERSION_CODE}`, "1");
    } catch {
      // Ignore restricted storage contexts.
    }
  };

  return (
    <div
      className="app-notice is-info"
      role="region"
      aria-label="App update available"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        marginBottom: 14,
      }}
    >
      <span>
        <strong>
          New Android App Update (v{LATEST_APK_VERSION_NAME} · {LATEST_APK_SIZE_LABEL}):
        </strong>{" "}
        You are on v{outdatedVersion}. {LATEST_APK_HIGHLIGHTS}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Link className="btn btn-primary btn-sm" href="/download">
          Update App (.apk)
        </Link>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          aria-label="Dismiss update notification"
          onClick={handleDismiss}
        >
          Later
        </button>
      </div>
    </div>
  );
}
