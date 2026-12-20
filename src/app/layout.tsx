import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Noto_Sans_KR, Silkscreen } from 'next/font/google';
import './globals.css';
import { InputProvider } from '@/components/midi/InputProvider';

const silkscreen = Silkscreen({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--font-pixel',
  display: 'swap',
});

const notoSansKr = Noto_Sans_KR({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-noto-sans-kr',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'StreetChord | 3D 초현대 아포칼립스 MIDI 리듬 게임',
  description:
    'K-Pop MV와 함께 3D 초현대 폐허 도시 도로를 질주하며 실제 MIDI 키보드로 코드를 연주하는 픽셀 음악 리듬 게임',
};

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#0c0d10',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${silkscreen.variable} ${notoSansKr.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh bg-[#0c0d10] text-[#eef0f3] antialiased selection:bg-cyan-500/30 selection:text-cyan-100">
        <a
          href="#main-content"
          className="visually-hidden fixed left-3 top-3 z-50 border-2 border-[#050608] bg-zinc-100 px-3 py-2 text-sm font-bold text-[#0c0d10]"
        >
          본문으로 건너뛰기
        </a>
        <InputProvider>{children}</InputProvider>
      </body>
    </html>
  );
}
