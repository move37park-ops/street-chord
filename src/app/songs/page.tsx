import type { Metadata } from 'next';
import { TopNav } from '@/components/layout/TopNav';
import { SongLibraryClient } from '@/components/songs/SongLibraryClient';

export const metadata: Metadata = {
  title: '곡 라이브러리 | StreetChord',
  description: 'StreetChord에서 MIDI 키보드로 연주할 수 있는 지원 곡 목록을 탐색하세요.',
};

export default function SongsPage() {
  return (
    <div className="apoc-stage-bg flex min-h-dvh flex-col">
      <TopNav />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <SongLibraryClient />
      </main>
    </div>
  );
}
