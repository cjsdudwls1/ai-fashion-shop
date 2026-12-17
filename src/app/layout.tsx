import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import { Navigation } from "@/components/Navigation";
import { ShopFooter } from "@/components/ShopFooter";
import { NoticeBar } from "@/components/NoticeBar";
import { SHOP } from "@/lib/shop";

import { Toaster } from 'react-hot-toast';

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${SHOP.name} | 패션 쇼핑몰`, template: `%s | ${SHOP.name}` },
  description: SHOP.slogan,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: SHOP.name,
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

// P3-5: Next.js 15 Viewport API — themeColor 모드별 분기
// 참조: https://nextjs.org/docs/app/api-reference/functions/generate-metadata#viewport
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className={`${inter.variable} ${playfair.variable} font-sans antialiased bg-[var(--bg-dark)] text-[var(--text-primary)]`}>
        <Toaster position="top-center" containerStyle={{ top: 76 }} />
        <NoticeBar />
        <Navigation />

        {/* 메인 컨텐츠 */}
        <main className="min-h-screen">
          {children}
        </main>

        <ShopFooter />
      </body>
    </html>
  );
}
