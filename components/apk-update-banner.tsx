"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  LATEST_APK_HIGHLIGHTS,
  LATEST_APK_SIZE_LABEL,
  LATEST_APK_VERSION_CODE,
  LATEST_APK_VERSION_NAME,
  shouldPromptApkUpdate,
} from "@/lib/apk-release";

type UpdateStatusPayload = {
  state: "idle" | "downloading" | "permission" | "installing" | "error";
  progress: number;
  message: string;
};

type NativeWindow = Window & {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
  ExamOdiaAndroid?: {
    getVersionCode?: () => number;
    getAppVersion?: () => string;
    installApkUpdate?: (url: string) => boolean;
    getUpdateStatus?: () => string;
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
  const hasDirectInstaller = typeof w.ExamOdiaAndroid?.installApkUpdate === "function" ? "direct" : "link";
  return `${installedVersion || "1.0.1 or older"}|${hasDirectInstaller}`;
}

function emptySubscribe(): () => void {
  return () => undefined;
}

export default function ApkUpdateBanner() {
  const snapshot = useSyncExternalStore(emptySubscribe, getInstalledUpdateLabel, () => "");
  const [dismissed, setDismissed] = useState(false);
  const [polling, setPolling] = useState(false);
  const [status, setStatus] = useState<UpdateStatusPayload | null>(null);

  useEffect(() => {
    if (!polling || typeof window === "undefined") return;
    const readStatus = () => {
      const w = window as NativeWindow;
      const raw = w.ExamOdiaAndroid?.getUpdateStatus?.();
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as UpdateStatusPayload;
        setStatus(parsed);
        if (parsed.state === "installing" || parsed.state === "error") {
          setPolling(false);
        }
      } catch {
        setPolling(false);
      }
    };
    const timer = window.setInterval(readStatus, 400);
    return () => window.clearInterval(timer);
  }, [polling]);

  if (!snapshot || dismissed) {
    return null;
  }

  const [outdatedVersion, mode] = snapshot.split("|");
  const supportsDirectInstall = mode === "direct";

  const handleDirectUpdate = () => {
    const w = window as NativeWindow;
    if (typeof w.ExamOdiaAndroid?.installApkUpdate !== "function") return;
    setStatus({ state: "downloading", progress: 0, message: "Starting download..." });
    setPolling(true);
    w.ExamOdiaAndroid.installApkUpdate("https://www.examodia.online/downloads/ExamOdia.apk");
  };

  const handleDismiss = () => {
    setDismissed(true);
    setPolling(false);
    try {
      window.sessionStorage.setItem(`examodia_apk_dismiss_${LATEST_APK_VERSION_CODE}`, "1");
    } catch {
      // Ignore restricted storage contexts.
    }
  };

  const busy = polling && status?.state === "downloading";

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
        {status && status.state !== "idle"
          ? status.state === "downloading"
            ? `Downloading update… ${status.progress}%`
            : status.message
          : `You are on v${outdatedVersion}. ${LATEST_APK_HIGHLIGHTS}`}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {supportsDirectInstall ? (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={handleDirectUpdate}
          >
            {busy ? `Downloading ${status?.progress ?? 0}%…` : "Update Now"}
          </button>
        ) : (
          <Link className="btn btn-primary btn-sm" href="/download">
            Update App (.apk)
          </Link>
        )}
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
