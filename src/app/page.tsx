import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  Gauge,
  Music2,
  Piano,
  Play,
  Sliders,
  Wrench,
} from 'lucide-react';
import { TopNav } from '@/components/layout/TopNav';
import { LandingCityBackdrop } from '@/components/home/LandingCityBackdrop';
import { BUILTIN_SONGS, formatDuration, getYouTubeThumbnailUrl } from '@/data/songs';

const DIFFICULTY_STYLES = {
  EASY: 'bg-[#0e1014]/90 text-emerald-300 border-emerald-400/70',
  NORMAL: 'bg-[#0e1014]/90 text-cyan-300 border-cyan-400/70',
  HARD: 'bg-[#0e1014]/90 text-pink-300 border-pink-400/70',
} as const;

export default function HomePage() {
  const featured = BUILTIN_SONGS[0];
  const showcaseSongs = BUILTIN_SONGS.slice(0, 8);

  return (
    <div className="apoc-stage-bg flex min-h-dvh flex-col">
      <TopNav />

      <main id="main-content" tabIndex={-1} className="flex-1">
        {/* Hero Section - Calm Charcoal + Subtle Apocalyptic Pixel City Backdrop + Light Violet Point */}
        <section className="relative overflow-hidden border-b-2 border-[#262436]">
          <LandingCityBackdrop />

          <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-16">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 border-2 border-violet-400/40 bg-[#14151d]/90 px-3 py-1 text-xs font-bold text-zinc-200 shadow-[2px_2px_0_#050608]">
                <span className="h-2 w-2 bg-violet-400" aria-hidden="true" />
                <span className="font-display">3D PIXEL HIGHWAY // MIDI RHYTHM</span>
              </div>

              <h1 className="font-display break-keep mt-5 text-3xl font-bold leading-snug tracking-tight text-zinc-100 sm:text-5xl">
                K-Pop MV를 보며
                <br />
                <span className="text-violet-300">3D 폐허 도시 위에서</span>
                <br />
                <span className="text-cyan-300">실제 코드를 연주하세요</span>
              </h1>

              <p className="mt-5 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                StreetChord는 YouTube 뮤직비디오와 정밀 동기화된 3D 도트 아포칼립스 도로를
                질주하며, 다가오는 코드 표지판에 맞춰 실제 MIDI 키보드로 코드를 연주하는
                PC 웹 음악 리듬 게임입니다.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/songs"
                  className="pixel-btn inline-flex items-center gap-2 bg-zinc-100 px-5 py-3 text-sm font-bold text-[#0c0d10] hover:bg-violet-200"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>곡 라이브러리 탐색</span>
                </Link>
                <Link
                  href="/midi-setup"
                  className="pixel-btn inline-flex items-center gap-2 bg-[#171922]/95 px-5 py-3 text-sm font-bold text-zinc-100 hover:bg-[#222433]"
                >
                  <Piano className="h-4 w-4 text-emerald-300" aria-hidden="true" />
                  <span>MIDI 연결 및 테스트</span>
                </Link>
                <Link
                  href="/editor"
                  className="inline-flex items-center gap-2 border-2 border-[#302e42] bg-[#12131b]/90 px-4 py-3 text-sm font-bold text-zinc-300 transition-colors hover:border-violet-400/60 hover:text-zinc-100"
                >
                  <Wrench className="h-4 w-4 text-violet-300" aria-hidden="true" />
                  <span>코드 매핑 에디터</span>
                </Link>
              </div>
            </div>

            {/* Calm Stage Preview Frame featuring Featured K-Pop MV */}
            <div className="lg:col-span-6">
              <div className="pixel-panel overflow-hidden border-[#312e45] bg-[#14161b]/92">
                {/* Subtle slim 3-color micro indicator bar */}
                <div className="flex h-1 w-full" aria-hidden="true">
                  <span className="flex-1 bg-cyan-400/75" />
                  <span className="flex-1 bg-violet-400/85" />
                  <span className="flex-1 bg-pink-400/75" />
                </div>

                <div className="p-4">
                  {/* Top Billboard K-Pop MV Preview */}
                  <div className="relative mx-auto aspect-video w-[86%] overflow-hidden border-2 border-[#343947] bg-[#090a0d] shadow-[4px_4px_0_#050608]">
                    <Image
                      src={getYouTubeThumbnailUrl(featured.youtubeVideoId)}
                      alt={`${featured.title} - ${featured.artist} YouTube MV 미리보기`}
                      fill
                      sizes="(max-width: 1024px) 90vw, 480px"
                      className="object-cover opacity-90"
                      priority
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d10] via-transparent to-[#0c0d10]/35" />
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-2 border border-zinc-700 bg-[#0c0d10]/90 px-2 py-0.5 text-[11px] font-bold text-zinc-200">
                      <span className="h-2 w-2 bg-rose-400" aria-hidden="true" />
                      <span className="font-display">K-POP MV STAGE</span>
                    </div>
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between">
                      <div>
                        <p className="font-display text-sm font-bold text-white">
                          {featured.title}
                        </p>
                        <p className="text-xs text-zinc-300">{featured.artist}</p>
                      </div>
                      <span className="font-mono-code border border-zinc-700 bg-[#0c0d10]/90 px-2 py-0.5 text-xs font-bold text-cyan-300">
                        {featured.bpm} BPM
                      </span>
                    </div>
                  </div>

                  {/* Calm Pixel Ruined Skyline + Multi-Neon Highway Preview */}
                  <div className="relative mt-2.5 h-48 w-full overflow-hidden border-2 border-[#292d38] bg-gradient-to-b from-[#171923] via-[#11131a] to-[#0b0c10]">
                    {/* Distant open ruined skyline with subtle multi-neon window points */}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 320 96"
                      preserveAspectRatio="none"
                      className="pixel-canvas pointer-events-none absolute inset-x-0 top-0 h-28 w-full"
                    >
                      <rect x="0" y="18" width="22" height="78" fill="#101218" />
                      <rect x="26" y="34" width="20" height="62" fill="#141720" />
                      <rect x="50" y="24" width="16" height="72" fill="#0f1117" />
                      <rect x="50" y="44" width="40" height="3" fill="#1e222e" />
                      <rect x="16" y="26" width="2" height="16" fill="#22d3ee" />
                      <rect x="32" y="42" width="2" height="12" fill="#f472b6" />
                      <rect x="54" y="32" width="2" height="10" fill="#34d399" />

                      <rect x="254" y="24" width="16" height="72" fill="#0f1117" />
                      <rect x="274" y="32" width="20" height="64" fill="#141720" />
                      <rect x="298" y="18" width="22" height="78" fill="#101218" />
                      <rect x="230" y="42" width="40" height="3" fill="#1e222e" />
                      <rect x="258" y="32" width="2" height="14" fill="#a78bfa" />
                      <rect x="280" y="40" width="2" height="12" fill="#fb923c" />
                      <rect x="304" y="26" width="2" height="14" fill="#22d3ee" />
                    </svg>

                    {/* Perspective Road */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 top-0"
                      style={{ perspective: '240px' }}
                    >
                      <div
                        className="mx-auto h-[165%] w-[70%] origin-bottom border-l-4 border-r-4 border-l-cyan-400/75 border-r-pink-400/75 bg-[#12141b]"
                        style={{
                          transform: 'rotateX(62deg) translateY(-14%)',
                          backgroundImage:
                            'linear-gradient(to right, transparent 48.5%, rgba(167,139,250,0.45) 48.5%, rgba(167,139,250,0.45) 51.5%, transparent 51.5%), repeating-linear-gradient(to bottom, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 26px)',
                        }}
                      />
                    </div>

                    {/* Approaching Chord Signs matching Hype Boy */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between py-3">
                      <div className="font-mono-code border-2 border-pink-400/70 bg-[#0e1015]/95 px-2.5 py-0.5 text-xs font-bold text-pink-300">
                        Em7
                      </div>
                      <div className="border-2 border-cyan-400/90 bg-[#0e1015]/95 px-5 py-1.5 text-center shadow-[3px_3px_0_#050608]">
                        <p className="font-mono-code text-lg font-bold leading-none text-zinc-100">
                          Bm7
                        </p>
                        <p className="font-mono-code mt-0.5 text-[10px] font-bold text-cyan-300">
                          B · D · F# · A
                        </p>
                      </div>
                      <div className="relative flex w-[82%] items-center justify-center">
                        <div className="h-1.5 w-full bg-zinc-200" />
                        <span className="font-mono-code absolute -top-7 border-2 border-emerald-400 bg-[#0c0d10]/95 px-3.5 py-0.5 text-sm font-bold text-emerald-300 shadow-[3px_3px_0_#050608]">
                          Am7 · <span className="font-display">PERFECT</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
                    <span>Pitch Class 정확 일치 · 옥타브/전위 자유</span>
                    <Link
                      href={`/play/${featured.id}`}
                      className="font-bold text-cyan-300 hover:text-cyan-200"
                    >
                      {featured.title} 바로 플레이 →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-zinc-100">
            <span className="h-2.5 w-2.5 bg-violet-400" aria-hidden="true" />
            <span>
              HOW TO PLAY <span className="text-violet-400/80">{"//"}</span> 플레이 흐름
            </span>
          </h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="pixel-panel p-5">
              <div className="flex h-10 w-10 items-center justify-center border-2 border-emerald-400/50 bg-emerald-400/10 text-emerald-300">
                <Sliders className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-zinc-100">1. MIDI 또는 PC 키보드 연결</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                Web MIDI API로 USB MIDI 키보드를 즉시 연결하고 실시간 코드 인식을 점검합니다.
                장치가 없어도 PC 키보드 가상 모드로 모든 곡을 연주할 수 있습니다.
              </p>
            </div>

            <div className="pixel-panel p-5">
              <div className="flex h-10 w-10 items-center justify-center border-2 border-violet-400/55 bg-violet-400/10 text-violet-300">
                <Music2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-zinc-100">2. K-Pop 곡 선택 및 코드 확인</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                StreetChord 라이브러리에서 곡을 고르고, 등장하는 코드 진행과 구성음을
                사전에 확인한 뒤 3D 도로 스테이지로 진입합니다.
              </p>
            </div>

            <div className="pixel-panel p-5">
              <div className="flex h-10 w-10 items-center justify-center border-2 border-cyan-400/50 bg-cyan-400/10 text-cyan-300">
                <Gauge className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-base font-bold text-zinc-100">3. 3D 폐허 도시 주행 및 판정</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                YouTube MV 재생 시간에 정밀 동기화된 코드 표지판이 판정선에 도달할 때
                코드를 연주하여 PERFECT / GOOD 판정과 정확도를 기록합니다.
              </p>
            </div>
          </div>
        </section>

        {/* Featured Curated K-Pop Songs */}
        <section className="mx-auto max-w-7xl px-4 pb-16 pt-4 sm:px-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-display flex items-center gap-2 text-lg font-bold text-zinc-100">
                <span className="h-2.5 w-2.5 bg-violet-400" aria-hidden="true" />
                <span>
                  MV ARCHIVE <span className="text-violet-400/80">{"//"}</span> 지원 곡 라이브러리
                </span>
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                공식 K-Pop · K-Band · 발라드 · J-Pop MV 총 {BUILTIN_SONGS.length}곡과 임시 코드
                타임라인이 연결되어 있습니다.
              </p>
            </div>
            <Link
              href="/songs"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-zinc-200 hover:text-violet-300"
            >
              <span>전체 {BUILTIN_SONGS.length}곡 보기</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {showcaseSongs.map((song) => (
              <article
                key={song.id}
                className="pixel-panel group flex flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:border-violet-400/50"
              >
                <div className="relative aspect-video w-full overflow-hidden border-b-2 border-[#252832] bg-[#090a0d]">
                  <Image
                    src={getYouTubeThumbnailUrl(song.youtubeVideoId)}
                    alt={`${song.title} - ${song.artist} 썸네일`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d10]/85 via-transparent to-transparent" />
                  <span
                    className={`font-display absolute left-2.5 top-2.5 border-2 px-2 py-0.5 text-[10px] font-bold ${DIFFICULTY_STYLES[song.difficulty]}`}
                  >
                    {song.difficulty}
                  </span>
                  <span className="font-mono-code absolute bottom-2 right-2 border border-zinc-700 bg-[#0c0d10]/90 px-1.5 py-0.5 text-[11px] text-zinc-200">
                    {formatDuration(song.durationSec)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-zinc-400">
                    {song.genre}
                  </p>
                  <h3 className="font-display mt-1 text-base font-bold text-zinc-100">
                    {song.title}
                  </h3>
                  <p className="text-xs text-zinc-400">{song.artist}</p>

                  <div className="font-mono-code mt-3 flex items-center gap-2 text-[11px] text-zinc-500">
                    <span>{song.bpm} BPM</span>
                    <span>·</span>
                    <span>{song.musicalKey}</span>
                    <span>·</span>
                    <span>{song.chords.length} 코드</span>
                  </div>

                  <div className="mt-4 flex items-center gap-2 pt-2">
                    <Link
                      href={`/songs/${song.id}`}
                      className="flex-1 border-2 border-[#2d323e] bg-[#101216] px-3 py-2 text-center text-xs font-bold text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white"
                    >
                      곡 상세
                    </Link>
                    <Link
                      href={`/play/${song.id}`}
                      className="pixel-btn flex-1 bg-zinc-100 px-3 py-2 text-center text-xs font-bold text-[#0c0d10] hover:bg-cyan-300"
                    >
                      플레이
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
