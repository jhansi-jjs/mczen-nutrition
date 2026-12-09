import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "McZEN AI — Clinical Decision Support & Screening",
  description:
    "Mobile-first Ayurvedic Clinical Decision Support, Lab & Early-Screening OCR Analyzer, and Personalized Wellness Platform",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "McZEN AI",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0F2942",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased font-sans bg-[#F4F7FB] text-slate-900">
        {children}
      </body>
    </html>
  );
}
