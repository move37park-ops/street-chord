# StreetChord

YouTube 뮤직비디오를 감상하면서 3D 전진형 도로 위에서 실제 MIDI 키보드로 코드를 연주하는 PC 웹 음악 리듬 게임입니다.

- **Live Demo**: https://street-chord.vercel.app
- **Repository**: https://github.com/move37park-ops/street-chord

---

## 주요 기능

- **3D 전진형 도트 아포칼립스 스테이지**: Three.js 기반의 픽셀 아트 스타일 3D 도시 도로를 주행하며 전방에서 다가오는 코드 표지판에 맞춰 연주합니다.
- **YouTube MV 시간 동기화**: YouTube IFrame Player API의 `getCurrentTime()`을 60fps 하이브리드 클럭으로 보간하여 일시정지, 재개, 탐색(Seek), 버퍼링 상황에서도 코드 위치가 어긋나지 않도록 동기화합니다.
- **실제 MIDI 키보드 & PC 가상 키보드 입력**: Web MIDI API로 USB MIDI 키보드를 직접 연결할 수 있으며, 장치가 없을 때도 한영 상태와 무관하게 동작하는 PC 가상 키보드와 Web Audio 프리뷰 신스로 연주할 수 있습니다.
- **코드 판정 시스템**: 옥타브와 전위(Inversion)에 관계없이 입력된 음 집합의 Pitch Class가 목표 코드와 정확히 일치하는지 판별합니다.
- **18곡 공식 MV 데모 라이브러리**: K-Pop, K-Band, K-Ballad, K-R&B, J-Pop 장르의 공식 MV 18곡(난이도 `EASY` / `NORMAL` / `HARD`)과 임시 코드 타임라인을 내장했습니다.
- **내장 코드 매핑 에디터 (`/editor`)**: YouTube 영상을 재생하면서 실시간으로 코드 이벤트를 찍고 타임라인을 편집해 로컬(`localStorage`) 저장 및 JSON 내보내기를 할 수 있습니다.

---

## 판정 및 동기화 기준

| 항목 | 기준 |
| --- | --- |
| 코드 일치 방식 | Exact Pitch Class Set 일치 (옥타브·전위 자유, 오답 음 추가 시 불인정) |
| PERFECT | 목표 시점 기준 `±120ms` 이내 |
| GOOD | 목표 시점 기준 `±260ms` 이내 |
| MISS | `+260ms` 초과 미입력 |
| 고정 시야 거리 | `LOOKAHEAD 3.5초` / 도로 속도 `26 units/s` |
| 싱크 보정 | 곡별 `offsetMs` + 플레이 화면 실시간 글로벌 싱크 보정(`±10ms`) |

---

## 조작 방법

### 1. MIDI 키보드 (권장)
1. USB MIDI 키보드를 PC에 연결합니다.
2. `/midi-setup` 페이지에서 **MIDI 장치 연결** 버튼을 눌러 입력 장치를 선택합니다.
3. Chromium 계열 PC 브라우저(Chrome, Edge 등)에서 Web MIDI API를 지원합니다.

### 2. PC 가상 키보드
`KeyboardEvent.code` 기반으로 동작해 한글 입력기(IME)가 켜진 상태에서도 입력됩니다.

- **흰 건반**: `A` `S` `D` `F` `G` `H` `J` `K` `L` `;` `'` (C3 ~ F4)
- **검은 건반**: `W` `E` `T` `Y` `U` `O` `P`
- **옥타브 이동**: `Z` (한 옥타브 내림) / `X` (한 옥타브 올림)
- **일시정지 / 재개**: `ESC`

---

## 페이지 구성

| 경로 | 설명 |
| --- | --- |
| `/` | 서비스 소개, 대표 MV 스테이지 프리뷰, 주요 지원 곡 미리보기 |
| `/songs` | 18곡 라이브러리 탐색 (검색, 난이도/장르 필터, 로컬 최고 기록 표시) |
| `/songs/[id]` | 곡 상세 정보, YouTube MV 미리보기, 등장 코드 및 구성음 확인 |
| `/midi-setup` | Web MIDI 연결, 가상 키보드 설정, 실시간 코드 인식 테스트 및 드릴 |
| `/play/[id]` | 3D 도로 + YouTube MV + 하단 2옥타브 가이드 건반 통합 플레이 화면 |
| `/editor` | YouTube MV 기반 코드 타임라인 제작·수정 및 JSON 가져오기/내보내기 |

---

## 기술 스택

- **Framework**: Next.js 16 (App Router), React 19, TypeScript 6
- **3D Rendering**: Three.js (`WebGLRenderer`, `NearestFilter` 픽셀 텍스처)
- **Styling**: Tailwind CSS v4, `Silkscreen` / `JetBrains Mono` / `Noto Sans KR`
- **Input & Media**: Web MIDI API, Web Audio API, YouTube IFrame Player API
- **Testing**: Vitest (코드 파싱·판정 엔진·YouTube 동기화 클럭·카탈로그 정합성 단위 테스트)
- **Deployment**: Vercel (GitHub `main` 브랜치 자동 배포)

---

## 프로젝트 구조

```text
src/
├── app/
│   ├── page.tsx                  # 랜딩 페이지
│   ├── songs/                    # 곡 라이브러리 및 곡 상세 페이지
│   ├── midi-setup/               # MIDI 연결 및 코드 테스트 페이지
│   ├── play/[id]/                # 3D 리듬 게임 플레이 페이지
│   └── editor/                   # 코드 타임라인 에디터 페이지
├── components/
│   ├── game/                     # 3D 도로 캔버스, YouTube 플레이어, 게임 HUD/결과
│   ├── home/                     # 랜딩 페이지 픽셀 도시 배경
│   ├── layout/                   # 상단 네비게이션
│   ├── midi/                     # 입력 컨텍스트, 2옥타브 건반, MIDI 설정 UI
│   ├── songs/                    # 라이브러리 및 곡 상세 컴포넌트
│   └── editor/                   # 차트 에디터 컴포넌트
├── data/songs/                   # 내장 18곡 JSON 코드 차트 데이터
├── lib/
│   ├── game/                     # 판정 엔진 및 게임 상수
│   ├── midi/                     # Web MIDI, 가상 키보드, 프리뷰 신스
│   ├── music/                    # 코드 심볼 파서 및 Pitch Class 역인식
│   ├── storage/                  # localStorage 커스텀 곡/기록/설정 스토어
│   ├── sync/                     # YouTube 60fps 하이브리드 동기화 클럭
│   └── youtube/                  # YouTube IFrame API 로더
└── types/                        # Song, MIDI, Game 타입 정의
```

---

## 로컬 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (http://localhost:3000)
npm run dev

# 단위 테스트 실행
npm test

# 린트 및 프로덕션 빌드 확인
npm run lint
npm run build
```

---

## 참고 사항

- 기본 내장된 18곡의 코드 타임라인은 데모용 임시 차트이며, `/editor` 화면에서 영상에 맞춰 타이밍과 코드를 직접 수정하거나 새로운 YouTube MV 곡을 추가할 수 있습니다.
- YouTube 영상 재생은 공식 YouTube IFrame Player API를 사용하며, 임베드 재생이 허용된 영상만 지원됩니다.
