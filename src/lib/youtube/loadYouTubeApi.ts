export interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getPlaybackRate: () => number;
  setPlaybackRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
}

export interface YTPlayerConstructor {
  new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
        onError?: (event: { target: YTPlayerInstance; data: number }) => void;
      };
    },
  ): YTPlayerInstance;
}

export interface YTNamespace {
  Player: YTPlayerConstructor;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;

export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API is only available in the browser.'));
  }

  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }

  if (apiPromise) {
    return apiPromise;
  }

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      if (window.YT && window.YT.Player) {
        resolve(window.YT);
      } else {
        apiPromise = null;
        reject(new Error('YouTube IFrame API initialized without YT.Player.'));
      }
    };

    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiPromise = null;
        reject(new Error('YouTube IFrame API 스크립트를 불러오지 못했습니다.'));
      };
      document.head.appendChild(script);
    }

    // Fallback poll in case API became ready before handler attached
    const startTime = Date.now();
    const timer = window.setInterval(() => {
      if (window.YT && window.YT.Player) {
        window.clearInterval(timer);
        resolve(window.YT);
      } else if (Date.now() - startTime > 12000) {
        window.clearInterval(timer);
        apiPromise = null;
        reject(new Error('YouTube IFrame API 로드 시간이 초과되었습니다.'));
      }
    }, 150);
  });

  return apiPromise;
}

export function describeYouTubeError(code: number): string {
  switch (code) {
    case 2:
      return '잘못된 YouTube 영상 ID입니다.';
    case 5:
      return 'HTML5 플레이어에서 영상을 재생할 수 없습니다.';
    case 100:
      return '요청한 YouTube 영상을 찾을 수 없거나 비공개 상태입니다.';
    case 101:
    case 150:
      return '영상 소유자가 외부 웹페이지(IFrame) 임베드 재생을 차단했습니다.';
    default:
      return `YouTube 플레이어 오류가 발생했습니다 (코드 ${code}).`;
  }
}
