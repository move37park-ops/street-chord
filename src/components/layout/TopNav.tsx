'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Keyboard, Piano, SlidersHorizontal, Wrench } from 'lucide-react';
import { useInputContext } from '@/components/midi/InputProvider';

const NAV_ITEMS = [
  { href: '/', label: '홈' },
  { href: '/songs', label: '곡 라이브러리' },
  { href: '/midi-setup', label: 'MIDI 연결' },
  { href: '/editor', label: '코드 에디터' },
] as const;

export function TopNav() {
  const pathname = usePathname();
  const { inputMode, midiStatus, devices, selectedDeviceId } = useInputContext();

  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);

  const badgeText =
    inputMode === 'midi' && midiStatus === 'connected' && selectedDevice
      ? `MIDI 연결됨: ${selectedDevice.name}`
      : inputMode === 'keyboard'
        ? 'PC 가상 키보드'
        : 'MIDI 미연결';

  const badgeDotClass =
    inputMode === 'midi' && midiStatus === 'connected'
      ? 'bg-emerald-400'
      : inputMode === 'keyboard'
        ? 'bg-cyan-400'
        : 'bg-zinc-500';

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#23262f] bg-[#0e1014]/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="font-display flex shrink-0 items-center gap-3 text-base font-bold tracking-tight text-zinc-100 transition-opacity hover:opacity-90"
        >
          {/* Compact multi-neon pixel emblem on calm charcoal */}
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-end justify-center gap-[2px] border-2 border-[#050608] bg-[#1a1d24] p-1 shadow-[2px_2px_0_#050608]"
          >
            <span className="h-2.5 w-1.5 bg-cyan-400" />
            <span className="h-4.5 w-1.5 bg-violet-400" />
            <span className="h-3.5 w-1.5 bg-pink-400" />
          </span>
          <span className="leading-none">
            STREET<span className="text-violet-300">CHORD</span>
          </span>
        </Link>

        <nav aria-label="주 메뉴" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={`whitespace-nowrap border-2 px-2.5 py-1.5 text-xs font-bold transition-colors lg:px-3.5 lg:text-sm ${
                    isActive
                      ? 'border-violet-400/80 bg-[#1a1826] text-white shadow-[2px_2px_0_#050608]'
                      : 'border-transparent text-zinc-400 hover:border-[#2e323d] hover:bg-[#171a21] hover:text-zinc-100'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/midi-setup"
            className="flex max-w-[220px] items-center gap-2 border-2 border-[#2c303b] bg-[#14161b] px-3 py-1.5 text-xs font-bold text-zinc-200 shadow-[2px_2px_0_#050608] transition-colors hover:border-zinc-400"
          >
            <span className={`h-2 w-2 shrink-0 ${badgeDotClass}`} aria-hidden="true" />
            {inputMode === 'keyboard' ? (
              <Keyboard className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
            ) : (
              <Piano className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            )}
            <span className="truncate">{badgeText}</span>
          </Link>

          <Link
            href="/editor"
            aria-label="코드 매핑 에디터로 이동"
            className="inline-flex items-center justify-center border-2 border-[#2c303b] bg-[#14161b] p-2 text-zinc-400 hover:border-zinc-400 hover:text-white md:hidden"
          >
            <Wrench className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/midi-setup"
            aria-label="MIDI 설정"
            className="inline-flex items-center justify-center border-2 border-[#2c303b] bg-[#14161b] p-2 text-zinc-400 hover:border-zinc-400 hover:text-white md:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
