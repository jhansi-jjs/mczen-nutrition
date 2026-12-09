import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "McZEN AI - Ayurvedic Clinical Decision Support",
  description: "AI-Powered Ayurvedic Clinical Decision Support & Personalized Wellness Platform",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
