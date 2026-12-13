import type { Metadata } from 'next';
import { Geist_Mono, Space_Grotesk } from 'next/font/google';
import './globals.css';

const grotesk = Space_Grotesk({ variable: '--font-grotesk', subsets: ['latin'], weight: ['400', '500', '600', '700'] });
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Satark: AI scam message investigator',
  description:
    'Paste a suspicious SMS, WhatsApp message or email. Satark\'s AI agent opens links safely, checks domains, numbers and UPI IDs, and tells you if it is a scam.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${grotesk.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
