// docs/API.md 근무표·자동 생성 모델. 명세에 모양이 없는 필드는 unknown으로 두고 TODO로 남긴다.
import type { PageMeta } from "./api.type";
import type { ApiDutyRole, ApiNurseRole, ApiStaffType } from "./nursesApi.type";

// ED는 교육·학회. 10/26 계약부터 연차(AL)와 함께 직접 입력하고, 자동 생성 때 항상 그대로 남는다.
export type ApiDutyCode = "D" | "E" | "N" | "O" | "AL" | "ED";
export type ScheduleStatus = "DRAFT" | "GENERATING" | "CONFIRMED" | "ARCHIVED";

export type ApiScheduleNurse = {
  id: string;
  name: string;
  // TODO: 백엔드 확정 후 결정 (숙련 그룹 필드 이름. 비즈니스 로직 10-19 기준 추가 예정)
  skillGroup?: string | null;
  // 숙련도순 정렬에 쓰는 값 (10/26 계약부터 근무표 응답에 온다). 받은 것만 쓴다.
  role?: ApiNurseRole;
  dutyRole?: ApiDutyRole;
  careerMonths?: number | null;
  isPreceptor?: boolean;
  // 직종 (11/13 계약). 근무표 화면의 인원 수를 직종별로 나눠 보여 줄 때 쓴다
  staffType?: ApiStaffType;
  // 소속 기간 (YYYY-MM-DD). 이 기간 밖 칸은 editable=false로 온다. 잠긴 칸에 언제부터인지 알려 줄 때 쓴다
  affiliationStart?: string | null;
  affiliationEnd?: string | null;
  [key: string]: unknown;
};

export type ApiScheduleCell = {
  nurseId: string;
  date: string; // YYYY-MM-DD
  dutyCode: ApiDutyCode | null;
  editable: boolean;
  // TODO: 백엔드 확정 후 결정 (날짜별 차지 지정 필드 이름. 비즈니스 로직 10-19 6장)
  isCharge?: boolean;
};

export type ApiCoverageStatus = "UNDER" | "MET" | "OVER";

export type ApiCoverage = {
  date: string;
  dutyCode: ApiDutyCode;
  actualCount: number;
  requiredCount: number;
  minimumCount?: number;
  status: ApiCoverageStatus;
};

export type ApiViolation = {
  id: string;
  severity: "HARD" | "SOFT";
  ruleId: string;
  ruleCode?: string;
  nurseId: string | null; // TODO: 병동 단위 위반(커버리지 등)에 null이 오는지 명세 없음
  date: string | null;
  currentValue: unknown; // TODO: 백엔드 확정 후 결정
  message: string;
};

export type ApiSchedule = {
  id: string;
  yearMonth: string; // YYYY-MM
  status: ScheduleStatus;
  version: number;
  nurses: ApiScheduleNurse[];
  cells: ApiScheduleCell[];
  coverage: ApiCoverage[];
  dailyStaffing?: Record<string, ApiDailyStaffing>;
  excessOffGroups?: ApiOffReviewGroup[];
  statistics?: ApiNurseStatistic[];
  offTarget?: number;
  confirmedAt: string | null;
  // 10/26 계약 3장: 처음 보기·정렬. sort는 이 응답의 nurses[] 정렬 기준
  defaultView?: "month" | "week";
  defaultSort?: "proficiency" | "name";
  sort?: "proficiency" | "name";
};

// SCH-04. 소속 기간 밖 칸은 서버가 거절한다.
export type ApiCellChange = { nurseId: string; date: string; dutyCode: ApiDutyCode | null };
export type ApiCellBulkPatch = { baseVersion: number; changes: ApiCellChange[] };
// 강제 OFF (7차 미팅). 고른 칸을 모두 O로 바꾼다. 위반은 막지 않고 응답에 그대로 온다.
export type ApiForceOffRequest = { baseVersion: number; reason?: string; cells: { nurseId: string; date: string }[] };
export type ApiCellBulkPatchResult = {
  changedCells: ApiScheduleCell[];
  version: number;
  coverage: ApiCoverage[];
  violations: ApiViolation[];
  excessOffGroups?: ApiOffReviewGroup[];
};

export type ApiViolationQuery = {
  severity?: "HARD" | "SOFT";
  nurseId?: string;
  ruleId?: string;
  page?: number;
  size?: number;
};
export type ApiViolationList = { data: ApiViolation[]; meta: PageMeta };

// SCH-07 / SCH-08
export type ApiConfirmRequest = {
  acknowledgedSoftViolationIds: string[];
  acknowledgedStaffingViolationIds?: string[];
  baseVersion?: number;
};
export type ApiConfirmCancelRequest = { reason: string };

// GEN
export type GenerationJobStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "STOPPED" | "NO_SOLUTION" | "FAILED";

export type ApiGenerationJob = {
  id: string;
  scheduleId: string;
  status: GenerationJobStatus;
  stage: unknown; // TODO: 백엔드 확정 후 결정 (단계 이름/번호 형식)
  elapsedSeconds: number;
  progress: number; // TODO: 0~1인지 0~100인지 명세 없음
  hardViolationCount: number;
  metrics: unknown; // TODO: 백엔드 확정 후 결정
  conflicts: unknown; // 명세에는 모양이 없다. 지금 백엔드는 해 없음일 때 지키지 못한 규칙을 위반(ApiViolation) 모양으로 준다
  partialResultAvailable?: boolean;
  relaxations: ApiRelaxation[]; // 해 없음(NO_SOLUTION)일 때 완화할 수 있는 규칙들
  error?: string | null; // 실패(FAILED) 사유. 명세에는 없고 백엔드 응답에 있다
};

// SCH-10~12 근무표 엑셀 가져오기 (백엔드 excel.create_preview 응답). 올린 파일은 미리보기로만 저장되고, apply해야 근무표에 들어간다.
export type ApiImportNurseMapping = { rowNumber: number; nurseId: string | null }; // null = 그 줄은 건너뜀
export type ApiImportDutyMapping = { raw: string; dutyCode: ApiDutyCode | null }; // null = 빈 칸으로
export type ApiImportPreview = {
  id: string;
  scheduleId: string;
  status: "READY" | "APPLIED";
  rows: { rowNumber: number; name: string; candidates: string[] }[]; // 엑셀의 간호사 줄. candidates: 이름이 같은 간호사 id
  cells: { rowNumber: number; date: string; raw: string }[]; // 읽은 칸 (raw: 엑셀에 적힌 글자, 대문자)
  nurseMappings: ApiImportNurseMapping[];
  dutyMappings: ApiImportDutyMapping[];
  unresolved: { rows: number[]; codes: string[] }; // 아직 누구인지·어떤 근무인지 정하지 못한 줄과 글자
};
export type ApiImportMappingPatch = { nurseMappings?: ApiImportNurseMapping[]; dutyMappings?: ApiImportDutyMapping[] };

// 자동 생성 때 그대로 둘 칸. 근무 코드 없이 칸 위치만 보낸다 (10/26 계약 4장). AL·ED는 넣지 않아도 남는다.
export type ApiFixedCell = { nurseId: string; date: string };
export type ApiOffReviewGroup = { nurseId: string; name: string; excessCount: number; dates: string[] };
export type ApprovedOffReview = { baseVersion: number; cells: ApiFixedCell[] };
export type ApiDailyStaffing = Partial<Record<"D" | "E" | "N", number>>;
export type ApiDailyShortage = { date: string; duties: ("D" | "E" | "N")[]; available: number; minimum: number };
export type ApiNightShortage = { requiredNights: number; availableNights: number; missingNights: number };
export type ApiGenerationPreflight = {
  baseVersion: number;
  excessOffs: (ApiFixedCell & { name: string })[];
  excessOffGroups?: ApiOffReviewGroup[];
  dailyShortages: ApiDailyShortage[];
  nightShortage?: ApiNightShortage | null;
  fixedStaffingExcess?: { date: string; dutyCode: "D" | "E" | "N"; assignedCount: number; requiredCount: number }[];
  offLimitShortfall?: number;
  staffingSurplus?: {
    estimatedExcessOffs: number;
    current: Record<"D" | "E" | "N", number>;
    recommended: Record<"D" | "E" | "N", number>;
    surplusAfterRecommendation?: number;
    dailyStaffingRecommended?: { date: string; D: number }[];
  } | null;
};

export type ApiGenerationStart = {
  fixedCells: ApiFixedCell[];
  maxSeconds: number;
  baseVersion?: number;
  convertToAnnualLeave?: ApiFixedCell[];
  /** true면 인원이 모자라도(422 STAFFING_SHORTAGE) 만든다. 수간호사가 경고를 보고 고른 뒤에만 보낸다 (백엔드 #114) */
  allowShortage?: boolean;
};
// 422 STAFFING_SHORTAGE의 details (백엔드 docs/client-1113-api.md)
export type ApiStaffingShortageDetails = {
  shortDays?: number;
  nursesNeeded?: number;
  dailyShortages?: ApiDailyShortage[];
  nightShortage?: ApiNightShortage | null;
  [key: string]: unknown;
};
export type ApiGenerationStop = { applyBestResult: boolean };
export type ApiGenerationRelaxations = { relaxationIds: string[] };
export type ApiGenerationPartialApply = { baseVersion: number };
export type ApiScheduleWithViolations = { schedule: ApiSchedule; violations: ApiViolation[] }; // GEN-05

// 근무표 응답의 간호사별 집계 (듀티 코드별 개수 + 주말·공휴일 근무)
export type ApiNurseStatistic = {
  nurseId: string;
  D: number;
  E: number;
  N: number;
  O: number;
  AL: number;
  ED?: number;
  offTarget: number | null;
  remainingOff?: number; // max(offTarget - O, 0). AL·ED는 O로 세지 않는다 (백엔드 #88)
  offCarry?: number; // 지난달에 못 써서 이월된 O 수 (offTarget에 이미 들어 있다)
  weekendWork: number;
  holidayWork: number;
};

// GEN-04 완화안. id를 relaxationIds로 보내면 그 규칙을 SOFT로 낮춰 다시 생성한다
export type ApiRelaxation = { id: string; ruleCode: string; ruleId: string; description: string };
