// docs/API.md NUR-01~05 모델, 10/26 계약(백엔드 docs/client-1026-api.md 2장)으로 입사 연도·프리셉터가 바뀜.
export type ApiNurseRole = "HEAD_NURSE" | "NURSE";
// 프리셉터는 직급이 아니라 역할이라 isPreceptor로 따로 온다 (구형 PRECEPTOR 입력은 백엔드가 GENERAL + isPreceptor로 바꾼다)
export type ApiDutyRole = "CHARGE" | "NEW" | "GENERAL" | "NIGHT_ONLY";
export type ApiNurseStatus = "ACTIVE" | "PREGNANT" | "ON_LEAVE" | "RETIRED";
// 직종 (11/13 계약). 권한(role)과 따로다. 간호조무사는 간호사 D/E/N 최소 인원에 들어가지 않는다.
export type ApiStaffType = "NURSE" | "NURSING_ASSISTANT";
// 성별 (11/30 미팅, 백엔드 #117). 월 OFF 목표(주말·공휴일 + 1)의 +1은 여성만 받는다. 보내지 않으면 서버가 FEMALE로 둔다
export type ApiGender = "FEMALE" | "MALE";

// TODO: 백엔드 확정 후 결정 — id 타입, 역할별로 어떤 필드가 빠지는지
export type ApiNurse = {
  id: string;
  name: string;
  role: ApiNurseRole;
  staffType?: ApiStaffType;
  gender?: ApiGender;
  dutyRole?: ApiDutyRole;
  status?: ApiNurseStatus | null;
  joinedYear?: number | null; // 입사 연도. 입사일 원본은 백엔드만 가진다
  isPreceptor?: boolean;
  careerMonths?: number | null;
  skillLevel?: number | null;
  affiliationStart?: string;
  affiliationEnd?: string | null;
  preceptorOf?: string[] | null; // 담당 신입 간호사 id 목록
  version?: number;
  /** 수간호사 응답에만. 이 간호사 행에 로그인 계정이 연결돼 있는지 */
  hasAccount?: boolean;
  /** 수간호사 응답에만. 유효한 개인 초대 코드가 나가 있으면 만료 시각 */
  inviteExpiresAt?: string | null;
};

// NUR-01 본문. role은 보내지 않는다.
export type NurseCreate = {
  name: string;
  /** 간호조무사는 dutyRole GENERAL·프리셉터 아님만 된다 (아니면 422 INVALID_STAFF_ROLE) */
  staffType: ApiStaffType;
  gender: ApiGender;
  dutyRole: ApiDutyRole;
  status: ApiNurseStatus;
  joinedYear: number; // 1900 ~ 올해. 같은 이름·입사 연도의 재직자가 있으면 409 NURSE_ALREADY_EXISTS
  isPreceptor: boolean;
  /** 입사 연도로 가능한 범위(서버 기준) 밖이면 400 VALIDATION_ERROR. 빼면 서버가 최대값으로 채운다 */
  careerMonths: number;
  /** 경력 3개월 이하는 1~2만 된다. 빼면 서버가 경력으로 정한다 */
  skillLevel: number;
  affiliationStart: string;
  affiliationEnd?: string | null;
  /** 같은 병동의 재직 NEW 간호사만. 프리셉터가 아닌데 보내면 422 INVALID_PRECEPTOR */
  preceptorOf?: string[] | null; // 담당 신입 간호사 id 목록
};

// NUR-04 본문. role 제외. version은 낙관적 잠금 검사용으로 본문에 담는다.
export type NursePatch = Partial<NurseCreate> & { version?: number };

export type ApiNurseMutationResult = {
  nurse: ApiNurse;
  violations: unknown[];
  warnings: string[];
};

// 엑셀 일괄 등록 성공 응답 (백엔드 docs/client-1026-api.md 7장, 201)
export type ApiNurseImportResult = { createdCount: number; nurses: ApiNurse[] };
// 422 INVALID_NURSE_EXCEL의 details.errors 한 줄. 한 행이라도 있으면 전체 등록이 취소된다.
// 행 등록 단계에서 막히면 field는 "행", 이유는 message에 온다.
export type ApiNurseImportRowError = { row: number; field: string; reason: string; message?: string };

// NUR-02 쿼리
export type NurseListQuery = {
  q?: string;
  role?: ApiNurseRole;
  staffType?: ApiStaffType;
  dutyRole?: ApiDutyRole;
  status?: ApiNurseStatus;
  includeRetired?: boolean;
  /** 예: "name,asc" */
  sort?: string;
  page?: number;
  size?: number;
};
