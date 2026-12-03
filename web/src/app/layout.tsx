import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Project Familia — Decentralized Local-First AI Companion Ecosystem",
  description:
    "Every device runs its own autonomous AI companion—complete with independent persona, plain Markdown memory, voice, 3D VRM / 2D PNGTuber avatar, and Tailscale P2P collaboration.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full scroll-smooth antialiased`}
    >
      <body className="m-0 p-0 overflow-x-hidden bg-[#f9fafb] text-gray-900 font-sans selection:bg-violet-200 selection:text-gray-950">
        {children}
      </body>
    </html>
  );
}
