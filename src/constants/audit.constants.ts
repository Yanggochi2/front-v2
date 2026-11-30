import type { AuditFilterChip, AuditTone } from "@/types/audit.type";

// TODO: 감사 로그 필터 칩의 종류와 동작은 백엔드 확정 후 결정 (SEC-01 쿼리 파라미터 기준). 지금은 표시만 한다.
export const AUDIT_FILTER_CHIPS: AuditFilterChip[] = [
  { key: "period", label: "기간" },
  { key: "actor", label: "행위자" },
  { key: "action", label: "행위" },
];

// 서버가 남기는 행위 코드(backend app/business의 audit.log 호출) → 한글 라벨.
// 파랑 = 근무표를 만들거나 확정한 일, 빨강 = 지우거나 취소·폐기한 일, 나머지는 회색. 목록에 없는 코드는 코드 그대로 보여 준다.
export const AUDIT_ACTIONS: Record<string, { label: string; tone: AuditTone }> = {
  LOGIN: { label: "로그인", tone: "gray" },
  SIGNUP: { label: "회원 가입", tone: "gray" },
  ACCOUNT_DELETED: { label: "계정 탈퇴", tone: "red" },
  WARD_CREATED: { label: "병동 만들기", tone: "blue" },
  JOIN_CODE_ISSUED: { label: "가입 코드 발급", tone: "gray" },
  SHARE_CODE_SET: { label: "공유 코드 설정", tone: "gray" },
  SHARE_CODE_CLEARED: { label: "공유 코드 해제", tone: "red" },
  NURSE_REGISTERED: { label: "간호사 등록", tone: "blue" },
  NURSE_UPDATED: { label: "간호사 정보 수정", tone: "gray" },
  NURSE_RETIRED: { label: "간호사 퇴사 처리", tone: "red" },
  NURSE_DELETED: { label: "간호사 삭제", tone: "red" },
  NURSE_SCHEDULE_CLEARED: { label: "간호사 근무 비우기", tone: "red" },
  RULE_CHANGED: { label: "규칙 변경", tone: "gray" },
  RULE_PRESET_APPLIED: { label: "규칙 프리셋 적용", tone: "gray" },
  CLIENT_1026_RULE_MIGRATED: { label: "규칙 기본값 전환", tone: "gray" },
  HOLIDAY_CHANGED: { label: "공휴일 변경", tone: "gray" },
  HOLIDAY_RESET: { label: "공휴일 되돌리기", tone: "gray" },
  SCHEDULE_CREATED: { label: "근무표 만들기", tone: "blue" },
  SCHEDULE_CELLS_CHANGED: { label: "근무 수정", tone: "gray" },
  SCHEDULE_GENERATED: { label: "자동 생성", tone: "blue" },
  GENERATION_PARTIAL_APPLIED: { label: "일부 결과 적용", tone: "blue" },
  FORCED_OFF_ASSIGNED: { label: "강제 OFF 지정", tone: "gray" },
  OFF_TARGET_CHANGED: { label: "OFF 목표 변경", tone: "gray" },
  SCHEDULE_IMPORTED: { label: "엑셀 가져오기", tone: "gray" },
  SCHEDULE_EXPORTED: { label: "엑셀 저장", tone: "gray" },
  SCHEDULE_CONFIRMED: { label: "근무표 확정", tone: "blue" },
  SCHEDULE_CONFIRMATION_CANCELLED: { label: "확정 취소", tone: "red" },
  SCHEDULE_LOCK_TAKEN_OVER: { label: "편집 권한 가져옴", tone: "gray" },
  SCHEDULE_SHARE_ISSUED: { label: "공유 링크 발급", tone: "blue" },
  SCHEDULE_SHARE_REVOKED: { label: "공유 링크 폐기", tone: "red" },
};

// 대상 종류(targetType) → 한글. id를 모르거나 이름을 찾지 못했을 때 id 대신 이걸 쓴다.
export const AUDIT_TARGETS: Record<string, string> = {
  USER: "계정",
  WARD: "병동",
  NURSE: "간호사",
  SCHEDULE: "근무표",
  RULE: "규칙",
  HOLIDAY: "공휴일",
};
