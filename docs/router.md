# Router (초안)

> Figma 화면 이름 기준으로 새로 정한 경로다. 경로 이름은 추측이며 팀 확정 시 수정한다.

## 사이드바 있음 — `src/app/(app)/`
| 경로 | 화면 | Figma 프레임 |
|---|---|---|
| `/schedule` | 근무표 시트 | v3.1-A, 근무표 시트 · 빈 표, 빈 상태 · 근무표 |
| `/schedule/generate` | 자동 생성 시작(`?ym=`, 그 달 OFF 목표 보기·고치기 포함) · 진행(`?jobId=`) | 자동 생성 진행 (시작 화면은 시안 없음) |
| `/schedule/generate/failed` | 생성 실패 · 해 없음 | 생성 실패 · 해 없음 |
| `/nurses` | 간호사 명단 | 간호사 명단, 빈 상태 · 간호사 명단 |
| `/nurses/new` | 간호사 등록 | 간호사 등록 |
| `/nurses/[nurseId]/edit` | 간호사 정보 수정 | 간호사 등록 화면 확장 |
| `/rules` | 규칙 설정 | 규칙 설정 |
| `/stats` | 통계·공정성 | 통계·공정성, 빈 상태 · 통계·공정성 |
| `/audit-log` | 감사 로그 | 감사 로그, 빈 상태 · 감사 로그 |
| `/ward-settings` | 병동 설정 | 병동 설정 |

월별 보기(`월별 보기 · 사이드바 열림`)는 별도 경로 없이 `/schedule?view=month`(주간/월간 보기 전환)로 둔다.
`/schedule`을 보기·기간 없이 처음 열면 근무표 응답의 `defaultView`(10/26 계약: 월간)로 열리고, 정렬은 `defaultSort`(숙련도순)로 시작한다. 주간 보기와 주 선택 링크는 `ym`·`week`를 달고 있어 그대로 주간이다.
그 달 근무표가 없으면(404) 자동 생성으로 보내는 안내를 보여 준다.
사이드바 화면은 모두 로그인한 수간호사 화면이다 (10/26 계약, 일반 간호사 계정 없음·역할 구분 없음). 로그인하지 않았으면(401) `/login`, 병동이 없으면 `/onboarding/create-ward`로 보낸다.

## 사이드바 없음 — `src/app/(onboarding)/`
| 경로 | 화면 |
|---|---|
| `/onboarding/create-ward` | 병동 만들기 (`POST /workspaces`). 로그인한 계정이 그 병동의 수간호사가 되고, 만든 뒤 `/schedule`로 간다. 로그인 전이면 `/login`, 이미 병동이 있으면 `/schedule`로 보낸다 |

- 소속 선택·승인 대기·신청·가입 승인·마이페이지(`/onboarding/select-ward`, `/onboarding/pending`, `/requests`, `/approvals`, `/me`)는 10/26 범위 변경으로 없앴다.

## 로그인·회원가입 — `src/app/(auth)/`
| 경로 | 화면 |
|---|---|
| `/login` | 수간호사 로그인. 성공하면 `GET /me`로 병동이 있으면 `/schedule`, 없으면 `/onboarding/create-ward` |
| `/signup` | 수간호사 회원가입. 가입하면 바로 로그인된 상태로 `/onboarding/create-ward`로 간다 |
| `/terms` | 로그인 없이 읽는 이용약관. 가입 화면에서 새 탭으로 연다 |
| `/privacy` | 로그인 없이 읽는 개인정보 처리방침. 가입 화면에서 새 탭으로 연다 |

- 로그아웃은 사이드바 아래 계정 칸에 있다. 로그아웃 후 `/login`.

## 공유 링크 — `src/app/(shared)/`
| 경로 | 화면 |
|---|---|
| `/shared/[token]` | 로그인 없이 보는 확정 근무표 (`GET /shared/schedules/{token}`). `/schedule`과 같은 틀(상태 칩, 주간/월간·주 선택, 보기 전용 안내와 정렬 줄, 같은 표·범례)이지만 보기 전용이고 다른 달로 옮길 수 없다. `?view=week\|month`(없으면 서버 `defaultView`), `?week=N`, 정렬 `?sort=name`(없으면 숙련도순). 인쇄·PDF만. 링크가 바뀌었거나 꺼졌으면(404) 안내. 검색 제외·Referer 안 보냄 |
| `/shared/[token]/me` | 이름을 넣으면 그 사람의 한 달 근무만 달력으로 보는 단건 조회 (`?q=이름`, 같은 `GET /shared/schedules/{token}?q=`). 이름에 검색어가 들어간 사람이 여럿이면 카드로 나눠 보여 주고, 카드 위에 D·E·N·OFF 일수를 요약한다. 이름이 없으면 입력 안내, 없는 이름이면 안내. 보기 전용 |

- 수간호사는 확정·지난 근무표의 머리에 있는 "공유 링크"에서 링크를 만들고·복사하고·다시 만들고·끈다. 확정을 취소하면 링크는 백엔드가 지운다.

## 진입
- 앱의 시작 화면은 `/schedule`이다. 사이드바를 닫았을 때의 로고도 `/schedule`로 간다.
- `/`는 화면 없이 `/schedule`로 보낸다(`src/app/page.tsx`). 로그인하지 않았으면 (app) 레이아웃이 `/login`으로 보낸다.
- 서비스 소개 랜딩은 걷어냈다. 내용과 되살리는 방법은 이슈 #16에 남겼다.
