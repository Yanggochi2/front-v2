import { ApiError, apiRequest, apiRequestBlob, apiRequestList } from "@/lib/apiClient";
import { monthDates, resolvePeriod, shiftMonth, todayKst, weekCountOf } from "@/lib/schedulePeriod";
import type {
  ApiCellBulkPatch,
  ApiCellBulkPatchResult,
  ApiForceOffRequest,
  ApiConfirmCancelRequest,
  ApiConfirmRequest,
  ApiCoverage,
  ApiImportMappingPatch,
  ApiImportPreview,
  ApiSchedule,
  ApiScheduleWithViolations,
  ApiViolation,
  ApiViolationQuery,
} from "@/types/scheduleApi.type";
import { getHolidays } from "./rulesApi";
import type { StaffingHint } from "@/types/ward.type";
import type {
  CoverageDuty,
  CoverageStatus,
  DayTone,
  ScheduleDay,
  ScheduleIssue,
  ScheduleRow,
  ScheduleSheetData,
  SchedulePageData,
  SchedulePageParams,
} from "@/types/schedule.type";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const SCHEDULES = "/wards/me/schedules";

// ---- 매핑 (API -> UI 타입) ----

// holidays: 날짜 → 공휴일 이름
export function toDay(date: string, today: string, holidays: Map<string, string>): ScheduleDay {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const holidayName = holidays.get(date);
  const tone: DayTone =
    holidayName !== undefined ? "holiday" : weekday === 0 ? "sun" : weekday === 6 ? "sat" : "default";
  return { date: Number(date.slice(8)), weekday: WEEKDAYS[weekday], tone, isToday: date === today, holidayName };
}

const COVERAGE_DUTIES: CoverageDuty[] = ["D", "E", "N"];

export function countStaffingMismatchDays(coverage: ApiCoverage[]): number | null {
  if (coverage.length === 0) return null;
  const days = new Set<string>();
  for (const { date, actualCount, minimumCount, requiredCount } of coverage) {
    if (actualCount !== (minimumCount ?? requiredCount)) days.add(date);
  }
  return days.size;
}

// 날짜별 근무(D/E/N) 인원. 하나라도 UNDER면 그날은 미달.
export function toCoverageStatuses(coverage: ApiCoverage[], dates: string[]): CoverageStatus[] {
  const byDate = new Map<string, ApiCoverage[]>();
  coverage.forEach((c) => byDate.set(c.date, [...(byDate.get(c.date) ?? []), c]));
  return dates.map((d) => {
    const items = byDate.get(d) ?? [];
    const counts: CoverageStatus["counts"] = {};
    items.forEach((c) => {
      if ((COVERAGE_DUTIES as string[]).includes(c.dutyCode)) {
        counts[c.dutyCode as CoverageDuty] = { actual: c.actualCount, required: c.requiredCount,
          minimum: c.minimumCount ?? c.requiredCount };
      }
    });
    return { short: items.some((c) => c.status === "UNDER"), counts };
  });
}

// 숙련 그룹이 있으면 같은 그룹끼리 붙인다. 그룹 순서는 처음 나온 순서를 따른다.
function groupRows(rows: ScheduleRow[]): ScheduleRow[] {
  if (rows.every((r) => !r.group)) return rows;
  const order: string[] = [];
  rows.forEach((r) => {
    const key = r.group ?? "";
    if (!order.includes(key)) order.push(key);
  });
  return order.flatMap((key) => rows.filter((r) => (r.group ?? "") === key));
}

// 공휴일 조회는 수간호사만 된다. 실패하거나 권한이 없으면 공휴일 없이 시트를 보여 준다.
async function getHolidayNames(yearMonth: string): Promise<Map<string, string>> {
  try {
    const list = await getHolidays(yearMonth);
    return new Map(list.filter((h) => h.isHoliday).map((h) => [h.date, h.name || "공휴일"]));
  } catch {
    return new Map();
  }
}

// HARD 위반이 걸린 칸에 표시와 메시지를 달고, 위반이 있는 행에 '확인 필요'를 단다.
export function applyViolationFlags(rows: ScheduleRow[], dates: string[], violations: ApiViolation[]): ScheduleRow[] {
  const anyByNurse = new Set(violations.map((v) => v.nurseId));
  const hardByCell = new Map<string, string[]>();
  violations
    .filter((v) => v.severity === "HARD" && v.nurseId)
    .forEach((v) => {
      const key = `${v.nurseId}|${v.date}`;
      hardByCell.set(key, [...(hardByCell.get(key) ?? []), v.message]);
    });
  return rows.map((r) => ({
    ...r,
    needsCheck: anyByNurse.has(r.nurseKey),
    cells: r.cells.map((c, i) => {
      const { flag: _flag, violations: _violations, ...rest } = c;
      void _flag;
      void _violations;
      const messages = hardByCell.get(`${r.nurseKey}|${dates[i]}`);
      return messages ? { ...rest, flag: "violation" as const, violations: messages } : rest;
    }),
  }));
}

// 확정을 막는 규칙 위반(HARD) 목록
export function toIssues(violations: ApiViolation[]): ScheduleIssue[] {
  return violations
    .filter((v) => v.severity === "HARD")
    .map((v) => ({ id: v.id, ruleCode: v.ruleCode, nurseKey: v.nurseId, date: v.date, message: v.message }));
}

// 고칠 수 있는 근무표에서 이 칸만 잠긴 이유. 소속 기간 밖이라 근무를 넣을 수 없다 (11/30 미팅: 수정 안 되는 칸이 빈칸처럼 보였다)
function lockedNote(date: string, start?: string | null, end?: string | null): string {
  const md = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;
  if (start && date < start) return `소속 시작일(${md(start)}) 전이라 근무를 넣을 수 없어요. 간호사 명단에서 소속 시작일을 바꿀 수 있어요`;
  if (end && date > end) return `소속 종료일(${md(end)}) 뒤라 근무를 넣을 수 없어요`;
  return "소속 기간이 아니라 근무를 넣을 수 없어요";
}

function toSheet(
  schedule: ApiSchedule,
  violations: ApiViolation[],
  holidays: Map<string, string>,
  view: "week" | "month",
  activeWeek: number,
): ScheduleSheetData {
  const { yearMonth: nowYm, day } = todayKst();
  const all = monthDates(schedule.yearMonth);
  const weekCount = weekCountOf(schedule.yearMonth);
  const dates = view === "month" ? all : all.slice((activeWeek - 1) * 7, activeWeek * 7);
  const visibleDates = new Set(dates);
  const today = `${nowYm}-${String(day).padStart(2, "0")}`;

  const cellMap = new Map(schedule.cells.map((c) => [`${c.nurseId}|${c.date}`, c]));
  const stats = new Map((schedule.statistics ?? []).map((st) => [st.nurseId, st]));
  const rows: ScheduleRow[] = groupRows(
    schedule.nurses.map((n) => ({
      nurseKey: n.id,
      name: n.name,
      group: n.skillGroup ?? undefined,
      role: n.role,
      dutyRole: n.dutyRole === "NIGHT_ONLY" ? "GENERAL" : n.dutyRole,
      careerMonths: n.careerMonths ?? undefined,
      staffType: n.staffType,
      offTarget: stats.get(n.id)?.offTarget ?? undefined,
      offCarry: stats.get(n.id)?.offCarry || undefined,
      offDatesOutsideView: all.filter((date) => !visibleDates.has(date)
        && (!n.affiliationStart || date >= n.affiliationStart) && (!n.affiliationEnd || date <= n.affiliationEnd)
        && cellMap.get(`${n.id}|${date}`)?.dutyCode === "O"),
      offAffiliation: n.affiliationStart ? {
        start: n.affiliationStart,
        end: n.affiliationEnd ?? null,
        days: all.filter((date) => date >= n.affiliationStart! && (!n.affiliationEnd || date <= n.affiliationEnd)).length,
        monthDays: all.length,
        wardTarget: schedule.offTarget,
      } : undefined,
      cells: dates.map((d) => {
        const c = cellMap.get(`${n.id}|${d}`);
        // 칸이 없으면 소속 기간 밖으로 보고 편집 불가로 둔다 (추측).
        const editable = c ? c.editable : false;
        return {
          offDate: (!n.affiliationStart || d >= n.affiliationStart) && (!n.affiliationEnd || d <= n.affiliationEnd) ? d : null,
          duty: c?.dutyCode ?? null,
          editable,
          lockedNote: schedule.status === "DRAFT" && !editable ? lockedNote(d, n.affiliationStart, n.affiliationEnd) : undefined,
          charge: c?.isCharge || undefined,
        };
      }),
    })),
  );

  return {
    view,
    defaultSort: schedule.defaultSort === "name" ? "name" : "skill",
    title: sheetTitle(view, schedule.yearMonth, activeWeek, nowYm, day),
    days: dates.map((d) => toDay(d, today, holidays)),
    rows: applyViolationFlags(rows, dates, violations),
    // 수간호사는 월간에서도 그날 인원을 보며 고친다.
    coverage: toCoverageStatuses(schedule.coverage, dates),
    staffingMismatchDays: countStaffingMismatchDays(schedule.coverage),
    excessOffGroups: schedule.excessOffGroups ?? [],
    issues: toIssues(violations),
    selectedCell: null,
    yearMonth: schedule.yearMonth,
    activeWeek,
    weekCount,
    lastSavedLabel: "-", // TODO: 마지막 수정 시각 필드가 명세에 없다
    unassigned: schedule.cells.length > 0 && schedule.cells.every((c) => c.dutyCode === null || c.dutyCode === "AL" || c.dutyCode === "ED"),
    api: {
      scheduleId: schedule.id,
      version: schedule.version,
      dates,
      editable: schedule.status === "DRAFT",
      status: schedule.status,
      hasEnteredCells: schedule.cells.some((c) => c.dutyCode !== null && c.dutyCode !== "AL" && c.dutyCode !== "ED"),
      hasEmptyCells: schedule.cells.some((c) => c.dutyCode === null && c.editable),
    },
  };
}

export function sheetTitle(view: "week" | "month", yearMonth: string, week: number, nowYm: string, day: number) {
  const month = Number(yearMonth.slice(5));
  if (view === "month") return `${month}월 근무`;
  if (yearMonth === nowYm && week === Math.min(weekCountOf(yearMonth), Math.ceil(day / 7))) return "이번 주 근무";
  return `${month}월 ${week}주 근무`;
}

// ---- 조회 ----

// view는 주/월 보기 전환 값이다. 로그인한 수간호사 화면만 있다 (10/26 계약).
// 지난달 근무표가 확정 전이면 그 달. 지난달에 못 쓴 OFF가 확정할 때 이월되므로, 확정 전에는 다음 달을 만들 수 없다
// (409 PREVIOUS_MONTH_NOT_CONFIRMED). 미리 알려 주려고 볼 뿐이라, 지난달이 없거나 불러오지 못하면 null (서버가 다시 막는다)
async function unconfirmedPreviousMonth(yearMonth: string): Promise<string | null> {
  const previous = shiftMonth(yearMonth, -1);
  try {
    const s = await getScheduleByYearMonth(previous);
    return s.status === "DRAFT" || s.status === "GENERATING" ? previous : null;
  } catch {
    return null;
  }
}

export async function getSchedulePage(params: SchedulePageParams = {}): Promise<SchedulePageData> {
  const { yearMonth, week } = resolvePeriod(params.ym, params.week);
  const periodLabel = `${yearMonth.slice(0, 4)}년 ${Number(yearMonth.slice(5))}월`;
  let schedule: ApiSchedule;
  try {
    schedule = await getScheduleByYearMonth(yearMonth);
  } catch (e) {
    // 그 달 근무표를 아직 만들지 않았으면 404
    if (e instanceof ApiError && e.status === 404) {
      return { kind: "no-schedule", periodLabel, yearMonth, unconfirmedPrevious: await unconfirmedPreviousMonth(yearMonth) };
    }
    throw e;
  }
  if (schedule.nurses.length === 0) return { kind: "no-nurses", periodLabel };

  let violations: ApiViolation[] = [];
  const holidaysJob = getHolidayNames(schedule.yearMonth);
  if (schedule.status === "DRAFT") {
    // 작성 중일 때만 위반 목록을 받는다. 실패해도 시트는 보여 준다.
    try {
      violations = await getAllViolations(schedule.id, "HARD");
    } catch {}
  }
  const holidays = await holidaysJob;
  // 보기를 고르지 않고 처음 열면 근무표 응답의 defaultView(10/26 계약: 월간)를 따른다
  const view = params.view === "month" || params.view === "week" ? params.view : params.entry ? (schedule.defaultView ?? "month") : "week";
  return { kind: "sheet", sheet: toSheet(schedule, violations, holidays, view, week) };
}

// 서버에 연결하지 못했을 때 보여 줄 빈 근무표 틀. 날짜 열은 실제 오늘 날짜로 만들고 간호사 행은 없다.
export function getOfflineSheet(params: SchedulePageParams = {}): ScheduleSheetData {
  // 서버에 닿지 못해 defaultView를 모르면, 처음 열 때는 계약의 기본값(월간)으로 둔다
  const v = params.view === "month" || (params.view !== "week" && params.entry) ? "month" : "week";
  const { yearMonth, week: activeWeek } = resolvePeriod(params.ym, params.week);
  const { yearMonth: nowYm, day } = todayKst();
  const all = monthDates(yearMonth);
  const weekCount = weekCountOf(yearMonth);
  const dates = v === "month" ? all : all.slice((activeWeek - 1) * 7, activeWeek * 7);
  const today = `${nowYm}-${String(day).padStart(2, "0")}`;
  return {
    view: v,
    defaultSort: "skill",
    title: sheetTitle(v, yearMonth, activeWeek, nowYm, day),
    days: dates.map((d) => toDay(d, today, new Map())),
    rows: [],
    coverage: null,
    staffingMismatchDays: null,
    excessOffGroups: [],
    issues: [],
    selectedCell: null,
    yearMonth,
    activeWeek,
    weekCount,
    lastSavedLabel: "-",
    unassigned: false,
    api: { scheduleId: "", version: 0, dates, editable: false, status: "DRAFT", hasEnteredCells: false, hasEmptyCells: false },
  };
}

// SCH-01. 그 달 근무표가 이미 있으면 409 SCHEDULE_ALREADY_EXISTS, 간호사가 없으면 422 NO_ACTIVE_NURSES
export function createSchedule(yearMonth: string): Promise<ApiSchedule> {
  return apiRequest<ApiSchedule>(SCHEDULES, { method: "POST", body: { yearMonth } });
}

// SCH-02 (구성원)
export function getScheduleByYearMonth(yearMonth: string): Promise<ApiSchedule> {
  return apiRequest<ApiSchedule>(SCHEDULES, { query: { yearMonth } });
}

// SCH-03
export function getScheduleById(scheduleId: string): Promise<ApiSchedule> {
  return apiRequest<ApiSchedule>(`${SCHEDULES}/${scheduleId}`);
}

// SCH-05
export function setDailyStaffing(scheduleId: string, date: string, baseVersion: number,
                                 minimum: import("@/types/scheduleApi.type").ApiDailyStaffing) {
  return apiRequest<ApiSchedule>(`${SCHEDULES}/${scheduleId}/daily-staffing/${date}`, {
    method: "PUT", body: { baseVersion, minimum },
  });
}

export function getScheduleCoverage(scheduleId: string): Promise<ApiCoverage[]> {
  return apiRequest<ApiCoverage[]>(`${SCHEDULES}/${scheduleId}/coverage`);
}

// SCH-06 (수간호사)
export function getScheduleViolations(scheduleId: string, query: ApiViolationQuery = {}) {
  return apiRequestList<ApiViolation>(`${SCHEDULES}/${scheduleId}/violations`, { query });
}

// 그 강도의 위반 전부. 한 페이지는 최대 100건이라, 넘으면 나머지 페이지도 받아 합친다.
// HARD는 위반 목록·건수가 잘리지 않게, SOFT는 확정할 때 전부 확인 처리하려고 쓴다 (하나라도 빠지면 서버가 409로 확정을 막는다).
export async function getAllViolations(scheduleId: string, severity: "HARD" | "SOFT"): Promise<ApiViolation[]> {
  const query = { severity, size: 100 } as const;
  const first = await getScheduleViolations(scheduleId, query);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, i) =>
      getScheduleViolations(scheduleId, { ...query, page: first.meta.page + 1 + i }),
    ),
  );
  return [first, ...rest].flatMap((r) => r.data);
}

// ---- 변경 ----

// SCH-04. 전체 성공/전체 실패. 409 VERSION_CONFLICT, 423 SCHEDULE_LOCKED, 422 PROTECTED_CELL은 ApiError로 던진다.
// 잠금 토큰은 P2(잠금 기능)에서 넘긴다.
export function patchScheduleCells(scheduleId: string, body: ApiCellBulkPatch, scheduleLockToken?: string) {
  return apiRequest<ApiCellBulkPatchResult>(`${SCHEDULES}/${scheduleId}/cells`, {
    method: "PATCH",
    body,
    scheduleLockToken,
  });
}

// 강제 OFF (backend #92, docs/client-1113-api.md). 초안·수간호사 전용, 응답은 칸 변경(SCH-04)과 같은 모양이다.
// 인원 부족 같은 위반이 생겨도 막지 않고 violations로 돌려준다. 감사 로그에는 FORCED_OFF_ASSIGNED로 남는다.
export function forceScheduleOffs(scheduleId: string, body: ApiForceOffRequest, scheduleLockToken?: string) {
  return apiRequest<ApiCellBulkPatchResult>(`${SCHEDULES}/${scheduleId}/forced-offs`, {
    method: "PATCH",
    body,
    scheduleLockToken,
  });
}

// SCH-07. 같은 확정 시도는 같은 키를 쓰도록 호출부에서 키를 만들어 넘긴다.
export function confirmSchedule(scheduleId: string, body: ApiConfirmRequest, idempotencyKey: string) {
  return apiRequest<ApiSchedule>(`${SCHEDULES}/${scheduleId}/confirm`, { method: "POST", body, idempotencyKey });
}

// SCH-08
export function cancelScheduleConfirmation(scheduleId: string, body: ApiConfirmCancelRequest) {
  return apiRequest<ApiSchedule>(`${SCHEDULES}/${scheduleId}/confirmation-cancellations`, { method: "POST", body });
}

// SCH-09. 응답 xlsx Blob (저장은 호출부)
export function exportScheduleXlsx(scheduleId: string): Promise<Blob> {
  return apiRequestBlob(`${SCHEDULES}/${scheduleId}/export.xlsx`);
}

// SCH-10. 엑셀 파일(머리글 줄에 이름·사원명 등의 이름 열과 날짜 1~31)을 읽어 미리보기를 만든다. 근무표는 아직 바뀌지 않는다.
// 422 INVALID_EXCEL_FORMAT, 413 FILE_TOO_LARGE는 ApiError로 던진다.
export function createImportPreview(scheduleId: string, file: File): Promise<ApiImportPreview> {
  const formData = new FormData();
  formData.append("file", file);
  return apiRequest<ApiImportPreview>(`${SCHEDULES}/${scheduleId}/import-previews`, { method: "POST", formData });
}

// SCH-11. 이름이 맞지 않는 줄을 누구로 볼지, 모르는 글자를 어떤 근무로 볼지 정한다.
export function patchImportPreview(scheduleId: string, previewId: string, body: ApiImportMappingPatch): Promise<ApiImportPreview> {
  return apiRequest<ApiImportPreview>(`${SCHEDULES}/${scheduleId}/import-previews/${previewId}`, { method: "PATCH", body });
}

// SCH-12. 미리보기를 근무표에 넣는다. 화면의 수정은 바로 저장되므로 서버의 최신 버전을 기준으로 보낸다.
// 연차 칸과 소속 기간 밖 칸은 서버가 그대로 둔다. 422 UNRESOLVED_MAPPING, 409 VERSION_CONFLICT는 ApiError로 던진다.
export async function applyImportPreview(scheduleId: string, previewId: string): Promise<ApiScheduleWithViolations> {
  const { version } = await getScheduleById(scheduleId);
  return apiRequest<ApiScheduleWithViolations>(`${SCHEDULES}/${scheduleId}/import-previews/${previewId}/apply`, {
    method: "POST",
    body: { baseVersion: version },
  });
}

// TODO: SCH-13~15 (편집 잠금)는 2순위라 아직 만들지 않는다.


type ApiStaffingRecommendation = {
  recommended: StaffingHint["recommended"];
  current: StaffingHint["current"];
  surplus: number;
  surplusRecommended?: StaffingHint["recommended"];
  surplusAfterRecommendation?: number;
  dailyStaffingRecommended?: StaffingHint["dailyStaffingRecommended"];
};

export async function getScheduleStaffingHint(scheduleId: string, yearMonth: string): Promise<StaffingHint> {
  const r = await apiRequest<ApiStaffingRecommendation>(`${SCHEDULES}/${scheduleId}/staffing-recommendation`);
  const recommended = r.surplus < 0 ? r.recommended : (r.surplusRecommended ?? r.current);
  return { yearMonth, recommended, current: r.current, surplus: r.surplus,
    surplusAfterRecommendation: r.surplusAfterRecommendation, dailyStaffingRecommended: r.dailyStaffingRecommended };
}

// 하루 필요 인원 추천 (#57). 다음 달 근무표가 있으면 다음 달, 없으면 이번 달 근무표로 계산한다.
// 근무표가 없거나 불러오지 못하면 null (추천 없이 필요 인원만 고칠 수 있다).
export async function getStaffingHint(forMonth?: string): Promise<StaffingHint | null> {
  const thisMonth = todayKst().yearMonth;
  for (const yearMonth of forMonth ? [forMonth] : [shiftMonth(thisMonth, 1), thisMonth]) {
    try {
      const schedule = await getScheduleByYearMonth(yearMonth);
      return await getScheduleStaffingHint(schedule.id, yearMonth);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) continue;
      return null;
    }
  }
  return null;
}
