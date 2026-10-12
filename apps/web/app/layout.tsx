import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { BRAND } from '@/lib/brand';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: `${BRAND}: Shopify brands running Meta ads right now`, template: `%s | ${BRAND}` },
  description: 'A weekly list of Shopify brands currently paying for Facebook and Instagram ads, with live ad links, missing apps, contact emails and a first line to send.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#f3f2ef' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
