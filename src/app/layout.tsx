import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Pulse — Short videos, simulated",
    template: "%s | Pulse",
  },
  description:
    "Pulse is a fictional short-video reference clone inspired by TikTok: For You feed, following, sounds, LIVE rooms, comments, duets and creator analytics — all simulated with fictional data.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full antialiased">{children}</body>
    </html>
  );
}
