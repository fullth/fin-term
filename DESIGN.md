# fin-term 디자인 시스템

## 제품의 시각 언어

fin-term은 검정 배경과 낮은 명도의 패널 위에 시세, 뉴스와 사용 지표를 보여주는 금융 터미널이다. 장식보다 숫자의 비교, 정보 위계와 현재 상태의 식별을 우선한다. 관리자 화면도 같은 제품의 시각 언어를 사용한다.

색상과 기본 UI의 원본은 `web/design-system/`이다. 다른 서비스의 테마를 복사하거나 화면마다 별도의 팔레트를 만들지 않는다.

## 구조와 책임

다음 순서로 스타일을 구성한다.

```text
web/design-system/
  tokens.css       색상 역할, 서체, 간격, 모서리와 포커스
  themes.css       업무 화면의 토큰 재정의
  primitives.css   ft-* 기본 UI의 외형과 상태
  index.css        클라이언트용 CSS 진입점

web/client/src/styles/
  index.css                  공통 시스템과 기존 화면 스타일 로드
  parts/01-tokens.css         기존 변수명의 호환 별칭과 전역 리셋
  parts/18-office-theme.css   업무 화면의 요소별 처리
  parts/*                    화면별 배치와 기존 UI

web/server/src/
  design-system.ts       동일한 CSS 원본을 서버 HTML에 삽입
  admin-page.ts          관리자 HTML과 방문 분석 동작
  admin-page.css         관리자 화면 배치와 반응형 스타일
  design-system-page.ts  로컬 컴포넌트 시안
```

토큰은 값과 역할을 정의한다. 기본 UI는 외형과 시각 상태를 정의한다. 화면은 배치, 데이터, 키보드 조작과 비즈니스 동작을 책임진다. 기본 UI에 API 호출이나 방문 집계 로직을 넣지 않는다.

## 색상 역할

| 역할 | 토큰 | 기본값과 사용 기준 |
|---|---|---|
| 페이지 배경 | `--ft-color-bg` | `#000000` |
| 패널 | `--ft-color-surface` | `#050608`, 그림자 없이 테두리로 구분 |
| 기본 텍스트 | `--ft-color-text` | `#d7dbe0` |
| 보조 텍스트 | `--ft-color-muted` | `#9aa4b2`, 기준과 설명 |
| 낮은 강조 | `--ft-color-dim` | `#6b7280`, 기존 터미널 보조 표기의 호환값 |
| 선택과 포커스 | `--ft-color-accent` | `#22d3ee`, 활성 컨트롤과 핵심 지표 |
| 정상 상태 | `--ft-color-success` | 초록, 성공과 정상 상태 |
| 경고 | `--ft-color-warning` | 노랑, 주의와 집계 중 상태 |
| 오류 | `--ft-color-danger` | 빨강, 실패와 위험 상태 |
| 시장 상승 / 하락 | `--ft-color-market-up` / `--ft-color-market-down` | 한국식 빨강 / 파랑 |
| AI 정보 | `--ft-color-ai` | 마젠타, AI 정보의 구분 |
| 비교 그래프 | `--ft-color-chart-muted` | 낮은 강조의 비교 계열 |

시장 방향과 시스템 상태는 다른 의미다. 상승을 성공으로, 하락을 오류로 표현하지 않는다. 상태는 색상과 함께 문구, 아이콘 또는 방향 표시를 제공한다. 방문자의 증감도 색상만으로 좋고 나쁨을 단정하지 않는다.

기본 UI의 설명에는 `muted`를 사용한다. `dim`을 새 화면의 필수 안내나 유일한 구분 수단으로 사용하지 않는다. 실제 조합의 가독성과 대비는 화면에서 확인하며, 토큰 도입만으로 접근성 준수를 보장하지 않는다.

## 서체와 밀도

- 설명과 관리자 화면은 `--ft-font-sans`, 가격과 수치 비교는 `--ft-font-mono`를 사용한다. 기존 터미널 본문의 고정폭 서체는 유지한다.
- 본문 14px, 보조 12px, 캡션 11px, 섹션 제목 15px, 화면 제목 29px, 대표 수치 34px를 기본으로 한다. 작은 화면에서 조정할 수 있다.
- 수치는 고정폭 숫자를 사용하고 표의 수치 열은 오른쪽 정렬한다. `0`과 미집계 `—`를 구분한다.
- 간격은 `--ft-space-*`의 4px 단위 척도를 우선한다. 차트 좌표, 고정 열 너비 같은 화면 배치는 화면 CSS에 둔다.
- 신규 패널 모서리는 5px, 컨트롤은 4px, 기본 컨트롤 높이는 36px다. 그림자보다 경계를 사용한다. 기존 터미널의 조밀한 컨트롤과 8px 패널은 별도 이관 전까지 유지한다.

## 재사용 UI

| 클래스 | 책임 | 상태 계약 |
|---|---|---|
| `ft-panel` | 패널의 배경, 테두리와 모서리 | 내부 여백과 배치는 화면에서 설정 |
| `ft-button` | 버튼의 외형과 포커스 | `data-variant="primary"`, 실제 `disabled` 속성 |
| `ft-segmented` | 단일 선택 그룹의 외형 | 버튼의 `aria-pressed`, 선택 변경은 화면이 구현 |
| `ft-badge` | 짧은 상태 표기 | `data-tone="info|success|warning|danger"` |
| `ft-notice` | 안내와 오류 메시지 | `data-tone="warning|danger"`, 필요한 라이브 알림은 화면이 구현 |
| `ft-number` / `ft-metric-value` | 수치 서체와 강조 | 값의 의미와 단위는 화면이 제공 |
| `ft-table` / `ft-align-end` | 표의 기본 외형과 정렬 | `th`, `scope`, 필요한 제목은 사용하는 화면이 제공 |
| `ft-focus` | 링크 등 별도 요소의 포커스 링 | 실제 요소의 키보드 접근성은 화면이 구현 |

React와 독립 HTML이 같은 CSS를 사용하므로 현재는 CSS 기본 UI를 제공한다. 복잡한 상호작용이 반복되기 전까지 별도 컴포넌트 라이브러리 의존성은 추가하지 않는다.

기본 UI 사용 예시는 다음과 같다.

```html
<section class="ft-panel">
  <h2>이용 현황</h2>
  <p class="ft-metric-value">169</p>
  <button class="ft-button" data-variant="primary">새로고침</button>
</section>
```

## 테마와 기존 화면의 이관

업무 화면은 `:root[data-office]`에서 공통 토큰 값만 낮은 채도로 변경한다. 위젯 숨김, 차트 강조 감소 같은 화면별 동작은 기존 화면 스타일에 둔다. 엑셀 위장은 `.excel` 안의 고정 라이트 테마이며 일반 제품 팔레트와 구분한다.

기존 `--bg`, `--panel`, `--cyan` 등은 `01-tokens.css`에서 공통 토큰을 참조한다. 신규 UI는 `--ft-*`와 `ft-*` 기본 UI를 직접 사용한다. 기존 화면의 하드코딩과 예외는 해당 화면을 수정할 때 점진적으로 이관한다. 현재 모든 화면의 이관이 완료된 것은 아니다.

기존 초록색 네비게이션 선택은 호환 예외이며 신규 선택 컨트롤은 시안을 사용한다. 호환 예외를 새 화면에 복사하지 않는다. 현재 반응형 경계는 각 화면의 기존 CSS를 유지하며 이 작업에서 전체 화면을 같은 열 배치로 강제하지 않는다.

## 사용과 확인

클라이언트는 `web/client/src/styles/index.css`에서 공통 진입점을 불러온다. 독립 서버 HTML은 `design-system.ts`의 `DESIGN_SYSTEM_CSS`를 삽입한다. CSS 파일이 추가되면 공통 `index.css`와 서버 로더 목록을 함께 갱신한다. 운영 배포에는 `web/design-system/` 원본도 포함되어야 한다.

로컬 디자인 시안은 다음 명령으로 실행한다.

```bash
npm --prefix web/server run preview:admin
```

`http://127.0.0.1:9192/design-system`에서 토큰, 업무 테마와 기본 UI를 확인한다. `/admin`은 같은 원본을 사용하는 관리자 시안이다. 컴포넌트 시안은 로컬 미리보기 서버에만 등록하며 운영 라우트로 노출하지 않는다.

변경 후 클라이언트 빌드와 서버 타입 검사를 수행하고, 기본/업무 테마, 키보드 포커스, 좁은 화면과 상태 문구를 확인한다. 새 UI에 테마 값을 직접 넣기 전에 공통 토큰과 기본 UI로 표현 가능한지 먼저 확인한다.
