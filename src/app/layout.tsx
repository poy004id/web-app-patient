import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers/Providers';
import { AppShell } from '@/components/layout/AppShell';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'RSA UGM Online — Layanan Pasien Terpadu',
    template: '%s | RSA UGM Online',
  },
  description:
    'Pendaftaran periksa rawat jalan (Umum & BPJS Kesehatan), jadwal praktik dokter, ketersediaan tempat tidur, dan tiket antrean digital Rumah Sakit Akademik UGM.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning className={plusJakarta.variable}>
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
