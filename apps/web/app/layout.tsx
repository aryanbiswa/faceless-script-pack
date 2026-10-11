import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AdSignal Leads — Shopify brands running Meta ads right now',
  description: 'Fresh, verified leads of Shopify brands currently paying for Meta ads. Delivered every Monday.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
