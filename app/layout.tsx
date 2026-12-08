import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Odisha Prep | Mock Tests for Odisha Exams",
  description: "Practice for Odisha Police, OSSC and OSSSC exams with chapter-wise mock tests, progress tracking and answer review."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
