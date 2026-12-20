'use client';

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  describeYouTubeError,
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '@/lib/youtube/loadYouTubeApi';

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlaybackRate: () => number;
  setPlaybackRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
}

interface YouTubeStagePlayerProps {
  videoId: string;
  title: string;
  showControls?: boolean;
  onReady?: (durationSec: number) => void;
  onStateChange?: (ytState: number, currentTime: number, playbackRate: number) => void;
  onError?: (message: string, code: number) => void;
  className?: string;
}

export const YouTubeStagePlayer = forwardRef<YouTubePlayerHandle, YouTubeStagePlayerProps>(
  function YouTubeStagePlayer(
    { videoId, title, showControls = false, onReady, onStateChange, onError, className = '' },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const callbacksRef = useRef({ onReady, onStateChange, onError });
    useEffect(() => {
      callbacksRef.current = { onReady, onStateChange, onError };
    }, [onReady, onStateChange, onError]);

    useImperativeHandle(
      ref,
      () => ({
        play: () => playerRef.current?.playVideo(),
        pause: () => playerRef.current?.pauseVideo(),
        seekTo: (seconds: number) => playerRef.current?.seekTo(Math.max(0, seconds), true),
        getCurrentTime: () => {
          try {
            return playerRef.current?.getCurrentTime() ?? 0;
          } catch {
            return 0;
          }
        },
        getDuration: () => {
          try {
            return playerRef.current?.getDuration() ?? 0;
          } catch {
            return 0;
          }
        },
        getPlaybackRate: () => {
          try {
            return playerRef.current?.getPlaybackRate() ?? 1;
          } catch {
            return 1;
          }
        },
        setPlaybackRate: (rate: number) => {
          try {
            playerRef.current?.setPlaybackRate(rate);
          } catch {
            // Ignore unsupported playback rate
          }
        },
        setVolume: (volume: number) => {
          try {
            playerRef.current?.setVolume(Math.max(0, Math.min(100, volume)));
          } catch {
            // Ignore
          }
        },
        mute: () => playerRef.current?.mute(),
        unMute: () => playerRef.current?.unMute(),
        isMuted: () => {
          try {
            return playerRef.current?.isMuted() ?? false;
          } catch {
            return false;
          }
        },
      }),
      [],
    );

    useEffect(() => {
      let disposed = false;
      const host = hostRef.current;
      if (!host || !videoId) return;

      // Mount YT.Player into an unmanaged child node so React reconciliation stays clean
      host.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.style.width = '100%';
      mountNode.style.height = '100%';
      host.appendChild(mountNode);

      loadYouTubeIframeApi()
        .then((YT) => {
          if (disposed) return;

          const player = new YT.Player(mountNode, {
            videoId,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: 0,
              controls: showControls ? 1 : 0,
              disablekb: showControls ? 0 : 1,
              fs: 0,
              modestbranding: 1,
              rel: 0,
              playsinline: 1,
              iv_load_policy: 3,
              ...(typeof window !== 'undefined' ? { origin: window.location.origin } : {}),
            },
            events: {
              onReady: (ev) => {
                if (disposed) return;
                try {
                  const iframe = ev.target.getIframe();
                  if (iframe) {
                    iframe.title = title;
                    iframe.style.width = '100%';
                    iframe.style.height = '100%';
                    iframe.style.display = 'block';
                    iframe.style.transform = 'translateZ(0)';
                  }
                } catch {
                  // Ignore iframe access error
                }
                const dur = ev.target.getDuration() || 0;
                callbacksRef.current.onReady?.(dur);
              },
              onStateChange: (ev) => {
                if (disposed) return;
                const t = ev.target.getCurrentTime() || 0;
                const rate = ev.target.getPlaybackRate() || 1;
                callbacksRef.current.onStateChange?.(ev.data, t, rate);
              },
              onError: (ev) => {
                if (disposed) return;
                callbacksRef.current.onError?.(describeYouTubeError(ev.data), ev.data);
              },
            },
          });

          playerRef.current = player;
        })
        .catch((err) => {
          if (disposed) return;
          const msg = err instanceof Error ? err.message : 'YouTube 플레이어 초기화 실패';
          callbacksRef.current.onError?.(msg, -1);
        });

      return () => {
        disposed = true;
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore destroy errors
          }
          playerRef.current = null;
        }
        host.innerHTML = '';
      };
    }, [videoId, showControls, title]);

    return <div ref={hostRef} className={`h-full w-full bg-black ${className}`} />;
  },
);
