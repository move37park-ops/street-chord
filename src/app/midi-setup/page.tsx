import type { Metadata } from 'next';
import { TopNav } from '@/components/layout/TopNav';
import { MidiSetupClient } from '@/components/midi/MidiSetupClient';

export const metadata: Metadata = {
  title: 'MIDI 연결 및 테스트 | StreetChord',
  description: 'Web MIDI 키보드 연결, PC 가상 키보드 입력 테스트 및 오디오 싱크 보정',
};

export default function MidiSetupPage() {
  return (
    <div className="apoc-stage-bg flex min-h-dvh flex-col">
      <TopNav />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <MidiSetupClient />
      </main>
    </div>
  );
}
