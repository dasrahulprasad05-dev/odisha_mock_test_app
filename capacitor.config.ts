import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.examodia.mocktest",
  appName: "Exam Odia",
  webDir: "mobile-www",
  server: {
    url: "https://odishamocktestapp.vercel.app",
    androidScheme: "https",
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#f6f7fb",
  },
};

export default config;
