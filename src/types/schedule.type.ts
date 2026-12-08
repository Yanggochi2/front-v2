import type { DutyRole, NurseRole, StaffType } from "./nurses.type";
import type { ApiOffReviewGroup, ScheduleStatus } from "./scheduleApi.type";

// 근무표 화면 타입. 응답 필드는 백엔드 확정 후 결정 (TODO)
// 10/26 계약(백엔드 docs/client-1026-api.md 4장)부터 수간호사가 종이 달력의 연차(AL)·교육/학회(ED)도 직접 넣는다.
export type DutyCode = "D" | "E" | "N" | "O" | "AL" | "ED";
// 브러시·팝오버로 직접 입력할 수 있는 코드
export type EditableDutyCode = "D" | "E" | "N" | "O" | "AL" | "ED";
export type ScheduleView = "week" | "month";
export type DayTone = "default" | "sat" | "sun" | "holiday";
export type CoverageDuty = "D" | "E" | "N";
// 날짜 하나의 근무별 인원. 근무별 값이 없으면 그 근무는 표시하지 않는다.
export type CoverageStatus = {
  short: boolean; // 하나라도 미달이면 true
  counts: Partial<Record<CoverageDuty, { actual: number; required: number; minimum: number }>>;
};

export type ScheduleCell = {
  offDate?: string | null; // 월 OFF 산정에 포함되는 날짜, 소속 밖이면 null
  duty: DutyCode | null; // null = 미배정 (O와 다름)
  flag?: "violation";
  violations?: string[]; // 이 칸에 걸린 하드 위반 메시지
  editable?: boolean; // 없으면 편집 가능
  // 근무표는 고칠 수 있는데 이 칸만 잠긴 이유 (소속 기간 밖). 있으면 칸을 빗금으로 칠하고 이 문구를 안내한다
  lockedNote?: string;
  charge?: boolean; // 그날 그 근무의 차지 간호사
};

export type ScheduleDay = {
  date: number;
  weekday: string;
  tone: DayTone;
  isToday?: boolean;
  holidayName?: string; // 공휴일이면 이름 (이름이 없으면 "공휴일")
};

// 규칙 위반(HARD) 한 건. 메시지는 서버 응답을 그대로 쓴다 (AGENTS.md 6.2).
export type ScheduleIssue = {
  id: string;
  ruleCode?: string;
  nurseKey: string | null; // null이면 병동 단위 위반(그날 인원 부족 등)
  date: string | null; // YYYY-MM-DD
  message: string;
};

export type ScheduleRow = {
  nurseKey: string; // nurseId
  name: string;
  group?: string; // 숙련 그룹. 없으면 묶지 않는다
  role?: NurseRole; // 정렬용(수간호사 먼저). 받은 것만
  dutyRole?: DutyRole; // 정렬용. 받은 것만
  careerMonths?: number; // 정렬용 총경력(개월). 받은 것만
  staffType?: StaffType; // 인원 수를 직종별로 셀 때 쓴다. 받은 것만
  // 그 달 OFF 목표(이월 포함). 근무표 응답 statistics에서 받는다. 없으면(공유 화면 등) 남은 OFF 대신 OFF 수를 보인다
  offTarget?: number;
  // 지난달(확정)에 못 써서 이번 달로 넘어온 OFF 수. offTarget에 이미 들어 있다
  offCarry?: number;
  offDatesOutsideView?: string[];
  offAffiliation?: { start: string; end: string | null; days: number; monthDays: number; wardTarget?: number };
  cells: ScheduleCell[];
  needsCheck?: boolean;
};

export type ScheduleSheetData = {
  view: ScheduleView;
  defaultSort: ScheduleRowSort; // 근무표 응답의 defaultSort (없으면 숙련도순)
  title: string;
  days: ScheduleDay[];
  rows: ScheduleRow[];
  coverage: CoverageStatus[] | null; // 서버에 연결하지 못한 틀 화면이면 null
  staffingMismatchDays: number | null; // 최소 미달이나 정원 초과가 있는 날짜 수 (월 전체)
  excessOffGroups: ApiOffReviewGroup[];
  // 작성 중 근무표의 규칙 위반(HARD). 병동 단위 위반(인원 미달 등)도 들어 있고, 0건이어야 확정할 수 있다.
  // 위반 목록을 받지 않는 상태(확정본·간호사 화면·서버 연결 실패)면 빈 배열
  issues: ScheduleIssue[];
  selectedCell: { row: number; col: number } | null;
  yearMonth: string;
  activeWeek: number;
  weekCount: number;
  lastSavedLabel: string;
  unassigned: boolean;
  api: ScheduleSheetApiState;
};

export type ScheduleSheetApiState = {
  scheduleId: string;
  version: number;
  dates: string[]; // 열 순서대로의 YYYY-MM-DD
  editable: boolean; // DRAFT일 때만 true
  status: ScheduleStatus;
  // 한 달 전체 기준(불러온 시점). 다시 짜기 창의 "넣어 둔 칸 지키기" 기본값에 쓴다
  hasEnteredCells: boolean; // AL·ED 말고 근무가 들어 있는 칸이 있다
  hasEmptyCells: boolean; // 고칠 수 있는 빈 칸이 있다
};

// 근무표 행 정렬. default는 서버가 준 순서
export type ScheduleRowSort = "skill" | "name";

export type ScheduleBrush = { code: EditableDutyCode; label: string };

export type SchedulePageData =
  | { kind: "sheet"; sheet: ScheduleSheetData }
  | { kind: "no-nurses"; periodLabel: string }
  | {
      kind: "no-schedule";
      periodLabel: string;
      yearMonth: string;
      /** 지난달 근무표가 있는데 확정 전이면 그 달(YYYY-MM). 지난달을 확정해야 이 달을 만들 수 있다 (백엔드 #117) */
      unconfirmedPrevious: string | null;
    };

export type SchedulePageParams = {
  view?: string;
  ym?: string;
  week?: string;
  entry?: boolean; // 보기·기간 없이 처음 열었다. 처음 보기는 근무표 응답의 defaultView를 따른다
};

export type GenerationStep = {
  order: number;
  title: string;
  status: "done" | "active" | "pending";
};

export type GenerationMetric = {
  label: string;
  value: string;
  tone: "default" | "danger";
};

export type GenerationProgress = {
  jobId: string;
  yearMonth: string;
  periodLabel: string;
  steps: GenerationStep[];
  metrics: GenerationMetric[];
};

export type GenerationFailure = {
  jobId: string;
  yearMonth: string;
  title: string;
  subtitle: string;
  cause: { tag: string; headline: string; detail: string };
  problems: string[]; // 남은 하드 위반 메시지
  staffShortage: boolean; // 하루 인원을 못 채워 실패했다
};
