import { apiRequest } from "@/lib/apiClient";
import { monthDates, resolvePeriod, todayKst, weekCountOf } from "@/lib/schedulePeriod";
import { sheetTitle, toDay } from "@/services/scheduleApi";
import type { ScheduleDay, ScheduleRow, ScheduleView } from "@/types/schedule.type";
import type { ScheduleStatus } from "@/types/scheduleApi.type";
import type { ApiSharedSchedule, ApiSharedSort, ShareLink } from "@/types/sharingApi.type";

const scheduleShare = (scheduleId: string) => `/wards/me/schedules/${encodeURIComponent(scheduleId)}/share-link`;

// 공유 링크 만들기·다시 만들기. 확정(CONFIRMED)·지난(ARCHIVED) 근무표만 된다 (아니면 409 SCHEDULE_NOT_CONFIRMED).
// 다시 만들면 이전 링크는 바로 열리지 않는다. 비밀값을 돌려주는 요청이라 Idempotency-Key를 보내지 않는다.
export function issueShareLink(scheduleId: string): Promise<ShareLink> {
  return apiRequest<ShareLink>(scheduleShare(scheduleId), { method: "POST" });
}

// 공유 링크 코드 확인 (로그인 없이, backend#106). 맞으면 서버가 이 링크용 접근 쿠키(HttpOnly)를 준다.
// 쿠키를 받아야 하므로 anonymous가 아니라 같은 출처 쿠키를 주고받는 일반 요청으로 보낸다.
// 403 SHARE_CODE_INVALID, 429 RATE_LIMITED는 ApiError로 던진다.
export function unlockSharedSchedule(token: string, code: string): Promise<void> {
  return apiRequest<void>(`/shared/schedules/${encodeURIComponent(token)}/access`, { method: "POST", body: { code } });
}

// 공유 끄기. 확정을 취소해도 백엔드가 링크를 지운다.
export function revokeShareLink(scheduleId: string): Promise<void> {
  return apiRequest<void>(scheduleShare(scheduleId), { method: "DELETE" });
}

export type SharedScheduleData = {
  yearMonth: string;
  status: ScheduleStatus;
  title: string;
  sort: ApiSharedSort;
  /** 이름 검색어. 없으면 빈 문자열 */
  query: string;
  /** highlight로 찾았을 때 이름이 맞는 사람의 nurseKey. 찾지 않았으면 빈 배열 */
  matched: string[];
  view: ScheduleView;
  activeWeek: number;
  weekCount: number;
  days: ScheduleDay[];
  rows: ScheduleRow[];
};

// q: 서버가 이름이 맞는 사람만 돌려준다 (내 근무만 보기). highlight: 모두 받고 이름이 맞는 사람만 표시한다 (전체 근무표에서 내 줄 찾기).
export type SharedScheduleQuery = { sort?: ApiSharedSort; view?: ScheduleView; week?: string; q?: string; highlight?: string };

// GET /shared/schedules/{token} (로그인 없이). 링크가 바뀌었거나 꺼졌으면 404를 ApiError로 던진다.
// 병동에 공유 코드가 있는데 아직 맞히지 않았으면 401 SHARE_CODE_REQUIRED.
// 공휴일 API는 수간호사 로그인이 있어야 해서 부르지 않는다. 주말만 색으로 구분한다.
// q를 주면 이름에 검색어가 들어간 사람과 그 사람의 칸만 온다 (11/13 계약).
// 보기를 고르지 않으면 서버 defaultView를 따른다. 주간은 수간호사 화면처럼 1일부터 7일씩 끊는다.
export async function getSharedSchedule(token: string, query: SharedScheduleQuery = {}): Promise<SharedScheduleData> {
  const s = await apiRequest<ApiSharedSchedule>(`/shared/schedules/${encodeURIComponent(token)}`, {
    query: { sort: query.sort, q: query.q },
    anonymous: true,
  });
  const { yearMonth: nowYm, day } = todayKst();
  const today = `${nowYm}-${String(day).padStart(2, "0")}`;
  const view = query.view ?? s.defaultView ?? "month";
  const { week } = resolvePeriod(s.yearMonth, query.week);
  const all = monthDates(s.yearMonth);
  const dates = view === "month" ? all : all.slice((week - 1) * 7, week * 7);
  const visibleDates = new Set(dates);
  const cells = new Map(s.cells.map((c) => [`${c.nurseId}|${c.date}`, c.dutyCode]));
  // 서버의 이름 검색(q)과 같은 기준: 대소문자를 가리지 않고 이름에 검색어가 들어 있으면 맞는 것으로 본다
  const needle = query.highlight?.trim().toLowerCase() ?? "";
  return {
    yearMonth: s.yearMonth,
    status: s.status,
    title: sheetTitle(view, s.yearMonth, week, nowYm, day),
    sort: s.sort,
    query: needle ? query.highlight!.trim() : (s.query ?? query.q ?? ""),
    matched: needle ? s.nurses.filter((n) => n.name.toLowerCase().includes(needle)).map((n) => n.id) : [],
    view,
    activeWeek: week,
    weekCount: weekCountOf(s.yearMonth),
    days: dates.map((d) => toDay(d, today, new Map())),
    // 서버가 정렬한 순서 그대로 둔다
    rows: s.nurses.map((n) => ({
      nurseKey: n.id,
      name: n.name,
      role: n.role,
      dutyRole: n.dutyRole === "NIGHT_ONLY" ? "GENERAL" : n.dutyRole,
      offDatesOutsideView: all.filter((d) => !visibleDates.has(d) && cells.get(`${n.id}|${d}`) === "O"),
      cells: dates.map((d) => ({ duty: cells.get(`${n.id}|${d}`) ?? null, editable: false, offDate: d })),
    })),
  };
}
