'use client';

import React from 'react';
import Link from 'next/link';
import { Award, ListMusic, RotateCcw, ArrowLeft } from 'lucide-react';
import { formatTimestampMs } from '@/data/songs';
import type { GameResultSummary } from '@/types/game';
import type { Song } from '@/types/song';

interface ResultOverlayProps {
  song: Song;
  summary: GameResultSummary;
  isNewBest: boolean;
  onReplay: () => void;
}

const RANK_COLORS: Record<GameResultSummary['rank'], string> = {
  S: 'text-emerald-300 border-emerald-400 bg-emerald-400/15',
  A: 'text-cyan-300 border-cyan-400 bg-cyan-400/15',
  B: 'text-violet-300 border-violet-400 bg-violet-500/15',
  C: 'text-pink-300 border-pink-400 bg-pink-500/15',
  D: 'text-[#9990ad] border-[#4b4066] bg-[#161321]',
};

export function ResultOverlay({ song, summary, isNewBest, onReplay }: ResultOverlayProps) {
  const rankStyle = RANK_COLORS[summary.rank];
  const signedAvgText =
    summary.avgSignedDeltaMs === 0
      ? '0ms'
      : `${summary.avgSignedDeltaMs > 0 ? '+' : ''}${Math.round(summary.avgSignedDeltaMs)}ms (${
          summary.avgSignedDeltaMs > 0 ? '약간 늦음' : '약간 빠름'
        })`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="result-heading"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07060b]/90 p-4"
    >
      <div className="pixel-panel flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden">
        <div className="anomaly-stripe h-2 w-full shrink-0" aria-hidden="true" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-[#332b47] bg-[#13101d] px-6 py-5">
          <div>
            <p className="font-display text-xs font-bold uppercase tracking-wider text-violet-300">
              SIGNAL LOG // PERFORMANCE RESULT
            </p>
            <h1 id="result-heading" className="font-display mt-1 text-2xl font-bold text-[#ebe7f5]">
              {song.title}{' '}
              <span className="font-sans text-base font-normal text-[#9990ad]">· {song.artist}</span>
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {isNewBest ? (
              <span className="inline-flex items-center gap-1 border-2 border-violet-400 bg-violet-500/20 px-3 py-1 text-xs font-bold text-violet-200">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                NEW BEST
              </span>
            ) : null}
            <div
              className={`font-display flex h-16 w-16 items-center justify-center border-2 text-4xl font-bold shadow-[3px_3px_0_#07060b] ${rankStyle}`}
            >
              {summary.rank}
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 [scrollbar-gutter:stable]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="pixel-panel-dark p-4">
              <p className="text-xs text-[#9990ad]">최종 점수</p>
              <p className="font-display mt-1 text-2xl font-bold text-[#ebe7f5]">
                {summary.score.toLocaleString()}
              </p>
            </div>

            <div className="border-2 border-cyan-400/50 bg-cyan-400/10 p-4 shadow-[3px_3px_0_#07060b]">
              <p className="text-xs text-cyan-200">코드 정확도</p>
              <p className="font-display mt-1 text-2xl font-bold text-cyan-300">
                {summary.chordAccuracy.toFixed(1)}%
              </p>
            </div>

            <div className="border-2 border-pink-400/50 bg-pink-500/15 p-4 shadow-[3px_3px_0_#07060b]">
              <p className="text-xs text-pink-200">타이밍 정확도</p>
              <p className="font-display mt-1 text-2xl font-bold text-pink-300">
                {summary.timingAccuracy.toFixed(1)}%
              </p>
            </div>

            <div className="pixel-panel-dark p-4">
              <p className="text-xs text-[#9990ad]">최대 콤보</p>
              <p className="font-display mt-1 text-2xl font-bold text-amber-300">
                {summary.maxCombo}
                <span className="font-mono-code ml-1 text-xs font-normal text-[#9990ad]">
                  / {summary.totalChords}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="pixel-panel-dark grid grid-cols-3 gap-2 p-4 text-center">
              <div>
                <p className="font-display text-xs font-bold text-teal-300">PERFECT</p>
                <p className="font-mono-code mt-1 text-xl font-bold text-[#ebe7f5]">
                  {summary.perfectCount}
                </p>
              </div>
              <div>
                <p className="font-display text-xs font-bold text-violet-300">GOOD</p>
                <p className="font-mono-code mt-1 text-xl font-bold text-[#ebe7f5]">
                  {summary.goodCount}
                </p>
              </div>
              <div>
                <p className="font-display text-xs font-bold text-rose-400">MISS</p>
                <p className="font-mono-code mt-1 text-xl font-bold text-[#ebe7f5]">
                  {summary.missCount}
                </p>
              </div>
            </div>

            <div className="pixel-panel-dark flex flex-col justify-center p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#9990ad]">평균 타이밍 오차 (절대값)</span>
                <span className="font-mono-code font-bold text-[#ebe7f5]">
                  ±{Math.round(summary.avgAbsDeltaMs)} ms
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[#9990ad]">평균 입력 경향</span>
                <span className="font-mono-code font-semibold text-violet-300">
                  {signedAvgText}
                </span>
              </div>
              {summary.skippedChords > 0 ? (
                <p className="mt-2 text-[11px] text-[#756b8a]">
                  탐색(Seek)으로 건너뛴 코드 {summary.skippedChords}개는 정확도 집계에서 제외되었습니다.
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-5">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-[#9990ad]">
              코드별 판정 상세 내역
            </h2>
            <div className="mt-2 max-h-52 overflow-y-auto border-2 border-[#332b47] [scrollbar-gutter:stable]">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="visually-hidden">연주된 코드별 판정 결과</caption>
                <thead className="sticky top-0 bg-[#1e1930] text-[#b3aac7]">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">시점</th>
                    <th scope="col" className="px-3 py-2 font-semibold">코드</th>
                    <th scope="col" className="px-3 py-2 font-semibold">판정</th>
                    <th scope="col" className="px-3 py-2 font-semibold">오차</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">점수</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#29223b]">
                  {summary.records.map((rec) => {
                    const badgeClass =
                      rec.status === 'PERFECT'
                        ? 'text-teal-300'
                        : rec.status === 'GOOD'
                          ? 'text-violet-300'
                          : rec.status === 'MISS'
                            ? 'text-rose-400'
                            : 'text-[#6c6382]';
                    return (
                      <tr key={rec.eventId} className="bg-[#120f1c]">
                        <td className="font-mono-code px-3 py-1.5 text-[#9990ad]">
                          {formatTimestampMs(rec.targetTime)}
                        </td>
                        <td className="font-mono-code px-3 py-1.5 font-bold text-[#ebe7f5]">
                          {rec.chord}
                        </td>
                        <td className={`font-display px-3 py-1.5 text-[11px] font-bold ${badgeClass}`}>
                          {rec.status}
                        </td>
                        <td className="font-mono-code px-3 py-1.5 text-[#c5bdd6]">
                          {rec.deltaMs !== null
                            ? `${rec.deltaMs >= 0 ? '+' : ''}${rec.deltaMs}ms`
                            : '—'}
                        </td>
                        <td className="font-mono-code px-3 py-1.5 text-right text-[#c5bdd6]">
                          {rec.pointsAwarded > 0 ? `+${rec.pointsAwarded}` : '0'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#332b47] bg-[#13101d] px-6 py-4">
          <div className="flex items-center gap-2">
            <Link
              href={`/songs/${song.id}`}
              className="pixel-btn inline-flex items-center gap-1.5 bg-[#1f1a2e] px-4 py-2 text-xs font-bold text-[#ebe7f5] hover:bg-[#2b2440]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>곡 상세로</span>
            </Link>
            <Link
              href="/songs"
              className="pixel-btn inline-flex items-center gap-1.5 bg-[#1f1a2e] px-4 py-2 text-xs font-bold text-[#ebe7f5] hover:bg-[#2b2440]"
            >
              <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />
              <span>곡 라이브러리</span>
            </Link>
          </div>

          <button
            type="button"
            onClick={onReplay}
            className="pixel-btn inline-flex items-center gap-2 bg-cyan-400 px-6 py-2.5 text-sm font-bold text-[#0d0b14] hover:bg-cyan-300"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>다시 연주하기</span>
          </button>
        </div>
      </div>
    </div>
  );
}
