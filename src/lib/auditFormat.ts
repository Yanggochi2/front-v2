import { AUDIT_ACTIONS, AUDIT_TARGETS } from "@/constants/audit.constants";
import type { AuditTone } from "@/types/audit.type";

// 감사 로그 한 줄을 사람이 읽는 글로 바꾼다. 서버 값(id·영문 코드·문자열)을 해석하는 곳이라 순수 함수로 두었다.
// 서버가 before/after에 자유 문자열을 남기므로, 아는 형태만 문장으로 바꾸고 나머지는 되도록 그대로 둔다.

export type AuditNames = {
  me: { id: string; name: string } | null; // 로그인한 수간호사
  nurses: ReadonlyMap<string, string>; // 간호사 id → 이름
  schedules: ReadonlyMap<string, string>; // 근무표 id → yearMonth (YYYY-MM)
};

export function actionOf(actionType: string): { label: string; tone: AuditTone } {
  return AUDIT_ACTIONS[actionType] ?? { label: actionType, tone: "gray" };
}

// 행위자는 계정(user id)이다. 지금 알 수 있는 건 로그인한 본인뿐이라, 그 밖은 "다른 계정"으로 둔다.
export function actorText(actorId: string | null | undefined, names: AuditNames): string {
  if (!actorId) return "시스템";
  return names.me && names.me.id === actorId ? names.me.name : "다른 계정";
}

export function monthText(yearMonth: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(yearMonth);
  return m ? `${m[1]}년 ${Number(m[2])}월` : yearMonth;
}

// 대상: 알 수 있으면 이름("2026년 11월 근무표", 간호사 이름), 아니면 종류만. id는 보여 주지 않는다.
export function targetText(targetType: string | null | undefined, targetId: string | null | undefined, after: string, names: AuditNames): string {
  const kind = (targetType && AUDIT_TARGETS[targetType]) || targetType || "-";
  if (targetType === "SCHEDULE") {
    const ym = targetId ? names.schedules.get(targetId) : undefined;
    return ym ? `${monthText(ym)} 근무표` : kind;
  }
  if (targetType === "NURSE") {
    const name = (targetId && names.nurses.get(targetId)) || nameInDump(after);
    return name ? `간호사 ${name}` : kind;
  }
  if (targetType === "USER") return names.me && names.me.id === targetId ? `${names.me.name} 계정` : kind;
  return kind;
}

// 서버가 간호사 정보를 파이썬 dict 문자열로 남긴 경우의 이름 ('name': '홍길동')
function nameInDump(value: string): string | null {
  return /'name': '([^']*)'/.exec(value)?.[1] ?? null;
}

const isDump = (v: string) => v.startsWith("{") || v.startsWith("[") || v.startsWith("(");

// 변경 내용: 아는 형태는 문장으로, 모르는 형태는 "이전 → 이후" 그대로. 파이썬 dict 덤프는 읽을 수 없어 가린다.
export function detailText(actionType: string, before: string, after: string): string {
  let m: RegExpExecArray | null;
  if ((m = /^(\d+) cells$/.exec(after))) {
    return actionType === "SCHEDULE_IMPORTED" ? `엑셀에서 ${m[1]}칸 반영` : `${m[1]}칸 변경`;
  }
  if (actionType === "SCHEDULE_GENERATED" && (m = /^job:\S+ (\w+) hard=(\d+)$/.exec(after))) {
    return `${m[1] === "SUCCEEDED" ? "생성 성공" : m[1]} · 필수 규칙 위반 ${m[2]}건`;
  }
  if (actionType === "SCHEDULE_CONFIRMED" && (m = /^CONFIRMED soft=(\d+)$/.exec(after))) {
    return `확정 · 권장 규칙 위반 ${m[1]}건`;
  }
  if (actionType === "SCHEDULE_CREATED" && /^\d{4}-\d{2}$/.test(after)) return monthText(after);
  if (actionType === "NURSE_REGISTERED") return nameInDump(after) ? `${nameInDump(after)} 등록` : "-";
  if (!before && !after) return "-";
  if (isDump(before) || isDump(after)) return "자세한 내용은 기록에 있어요";
  return before ? `${before} → ${after || "-"}` : after;
}
