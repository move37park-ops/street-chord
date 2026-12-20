import { TopNav } from '@/components/layout/TopNav';
import { SongDetailClient } from '@/components/songs/SongDetailClient';
import { getBuiltinSongById } from '@/data/songs';
import type { Metadata } from 'next';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const song = getBuiltinSongById(id);
  return {
    title: song ? `${song.title} - ${song.artist} | StreetChord` : '곡 상세 | StreetChord',
  };
}

export default async function SongDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="apoc-stage-bg flex min-h-dvh flex-col">
      <TopNav />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <SongDetailClient songId={id} />
      </main>
    </div>
  );
}
