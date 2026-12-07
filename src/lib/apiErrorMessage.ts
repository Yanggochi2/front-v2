import { ApiError } from "@/lib/apiClient";

// 오류 코드(docs/API.md)를 사용자에게 보여 줄 한국어 문구로 바꾼다. 코드별 문구가 없으면 fallback.
const MESSAGES: Record<string, string> = {
  API_NOT_CONFIGURED: "서버에 연결하지 못했어요. 서버 주소를 확인해 주세요.",
  UNAUTHENTICATED: "로그인이 필요해요.",
  VALIDATION_ERROR: "입력한 내용을 다시 확인해 주세요.",
  INVALID_CREDENTIALS: "이메일 또는 비밀번호가 맞지 않아요.",
  ACCOUNT_DISABLED: "사용할 수 없는 계정이에요.",
  EMAIL_ALREADY_EXISTS: "이미 가입한 이메일이에요. 로그인해 주세요.",
  MEMBERSHIP_ALREADY_EXISTS: "이미 만든 병동이 있어요.",
  FORBIDDEN: "이 작업을 할 권한이 없어요.",
  RESOURCE_NOT_FOUND: "대상을 찾을 수 없어요.",
  RATE_LIMITED: "시도가 너무 많아요. 잠시 후에 다시 해 주세요.",
  INVALID_STAFFING: "하루 필요 인원을 다시 확인해 주세요.",
  REASON_REQUIRED: "사유를 입력해 주세요.",
  HARD_VIOLATIONS_EXIST: "규칙 위반을 먼저 고쳐 주세요.",
  SOFT_VIOLATIONS_UNACKNOWLEDGED: "그사이 근무표가 바뀌었어요. 새로고침한 뒤 다시 확정해 주세요.",
  INVALID_SCHEDULE_STATE: "근무표 상태가 바뀌었어요. 새로고침해 주세요.",
  // 서버 코드가 아니라 자동 생성 시작 전에 프론트가 확정본을 걸러 낼 때 쓴다 (generationApi)
  SCHEDULE_CONFIRMED: "확정된 근무표는 확정을 취소한 뒤 다시 짤 수 있어요.",
  VERSION_CONFLICT: "다른 곳에서 수정됐어요. 새로고침해 주세요.",
  WARNINGS_CHANGED: "경고가 바뀌었어요. 창을 닫고 최신 경고를 다시 확인해 주세요.",
  OFF_CONVERSION_CHANGED: "연차로 전환할 OFF가 바뀌었어요. 자동 생성을 다시 시작해 주세요.",
  // 근무표 가져오기 전용. 이름 열 머리글(이름·사원명·성명 등)과 날짜(1~31)가 한 줄에 있어야 한다 (백엔드 #116)
  INVALID_EXCEL_FORMAT: "엑셀에서 근무표를 찾지 못했어요. 간호사 이름 열(이름·사원명 등)과 날짜(1~31)가 같은 머리글 줄에 있는 .xlsx 파일인지 확인해 주세요.",
  FILE_TOO_LARGE: "파일이 너무 커요. 10MB보다 작은 파일을 올려 주세요.",
  UNRESOLVED_MAPPING: "아직 정하지 않은 줄이나 글자가 있어요. 모두 골라 주세요.",
  INVALID_MAPPING: "고른 내용을 근무표에 맞출 수 없어요. 파일을 다시 올려 주세요.",
  PREVIEW_NOT_FOUND: "올린 파일을 찾을 수 없어요. 다시 올려 주세요.",
  NO_ACTIVE_NURSES: "재직 중인 간호사가 없어요. 간호사를 먼저 등록해 주세요.",
  SHARE_CODE_INVALID: "코드가 맞지 않아요. 수간호사에게 받은 코드를 다시 확인해 주세요.",
  SHARE_CODE_REQUIRED: "공유 코드를 입력해 주세요.",
  INTERNAL_ERROR: "서버에 문제가 생겼어요. 잠시 후에 다시 해 주세요.",
};

export function toErrorMessage(error: unknown, fallback = "요청에 실패했어요. 잠시 후에 다시 해 주세요."): string {
  if (error instanceof ApiError) {
    // 인원 부족은 서버가 "간호사 약 N명이 더 필요합니다"처럼 구체적으로 알려 준다. 규칙을 낮추는 대신 그대로 보여 준다
    if (error.code === "STAFFING_SHORTAGE") return `이 인원으로는 근무가 돌아가지 않습니다. ${error.message}`;
    if (error.code === "FIXED_STAFFING_EXCESS") return error.message;
    // 지난달을 확정해야 남은 OFF가 이월돼서, 확정 전에는 다음 달을 만들거나 자동 생성할 수 없다 (백엔드 #117)
    if (error.code === "PREVIOUS_MONTH_NOT_CONFIRMED") {
      const ym = error.details?.yearMonth;
      const month = typeof ym === "string" && /^\d{4}-\d{2}$/.test(ym) ? `${Number(ym.slice(5))}월` : "지난달";
      return `${month} 근무표를 먼저 확정해 주세요. 확정해야 ${month}에 못 쓴 OFF가 다음 달로 넘어가요.`;
    }
    const first = error.fieldErrors?.[0];
    return MESSAGES[error.code] ?? first?.reason ?? fallback;
  }
  return fallback;
}
