import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { TopNav } from '@/components/layout/TopNav';
import { ChartEditorClient } from '@/components/editor/ChartEditorClient';

export const metadata: Metadata = {
  title: '코드 매핑 에디터 | StreetChord',
  description: 'YouTube MV에 맞춰 코드 타임라인을 생성·편집하고 JSON으로 내보내는 개발자 도구',
};

export default function EditorPage() {
  return (
    <div className="apoc-stage-bg flex min-h-dvh flex-col">
      <TopNav />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-slate-400">
              코드 에디터를 불러오는 중입니다...
            </div>
          }
        >
          <ChartEditorClient />
        </Suspense>
      </main>
    </div>
  );
}
