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
  title: "Dynamic QR Code Manager",
  description: "Create dynamic QR codes with editable destinations. Update URLs anytime without reprinting.",
  keywords: ["QR code", "dynamic QR", "redirect", "marketing", "analytics"],
  authors: [{ name: "Dynamic QR Manager" }],
  openGraph: {
    title: "Dynamic QR Code Manager",
    description: "Create dynamic QR codes with editable destinations. Update URLs anytime without reprinting.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}