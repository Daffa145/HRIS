import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { AppDialogProvider } from "@/components/AppDialogProvider";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KaryaSync HRIS — Operasional & Absensi Multi-Cabang",
  description:
    "Platform manajemen kehadiran, shift kerja, dan operasional multi-cabang dengan Dynamic QR Code dan GPS Geofencing.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "KaryaSync HRIS",
  },
  icons: {
    icon: [{ url: "/api/public/favicon" }],
    shortcut: [{ url: "/api/public/favicon" }],
    apple: [{ url: "/api/public/favicon" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#F6F7F9] text-slate-900 selection:bg-blue-600/15 selection:text-blue-900">
        <AppDialogProvider>{children}</AppDialogProvider>
      </body>
    </html>
  );
}
