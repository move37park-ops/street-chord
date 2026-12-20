import type { Metadata } from 'next';
import { GamePlayClient } from '@/components/game/GamePlayClient';
import { getBuiltinSongById } from '@/data/songs';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const song = getBuiltinSongById(id);
  return {
    title: song ? `PLAY: ${song.title} | StreetChord` : '플레이 | StreetChord',
  };
}

export default async function PlaySongPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GamePlayClient songId={id} />;
}
