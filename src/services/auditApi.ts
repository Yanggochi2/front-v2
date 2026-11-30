import { AUDIT_FILTER_CHIPS } from "@/constants/audit.constants";
import { apiRequestList } from "@/lib/apiClient";
import { type AuditNames, actionOf, actorText, detailText, targetText } from "@/lib/auditFormat";
import { getMe } from "@/services/authApi";
import { getNurses } from "@/services/nursesApi";
import { getScheduleById } from "@/services/scheduleApi";
import type { ApiAuditLog, AuditLogQuery } from "@/types/auditApi.type";
import type { AuditEntry, AuditLogData } from "@/types/audit.type";

function formatOccurredAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

function toEntry(log: ApiAuditLog, names: AuditNames): AuditEntry {
  const before = stringify(log.before);
  const after = stringify(log.after);
  const action = actionOf(log.actionType);
  return {
    id: log.id,
    occurredAt: formatOccurredAt(log.occurredAt),
    actorName: actorText(log.actorId, names),
    actionLabel: action.label,
    actionTone: action.tone,
    targetText: targetText(log.targetType, log.targetId, after, names),
    detailText: detailText(log.actionType, before, after),
  };
}

// 행위자·간호사·근무표 이름을 찾는다. 하나라도 못 불러와도 로그는 보이게 비어 있는 채로 둔다 (그 칸은 종류만 표시).
async function loadNames(logs: ApiAuditLog[]): Promise<AuditNames> {
  const scheduleIds = [...new Set(logs.filter((l) => l.targetType === "SCHEDULE" && l.targetId).map((l) => l.targetId))];
  const [me, nurses, schedules] = await Promise.all([
    getMe().catch(() => null),
    getNurses().catch(() => null),
    Promise.all(scheduleIds.map((id) => getScheduleById(id).then((s) => [id, s.yearMonth] as const).catch(() => null))),
  ]);
  return {
    me: me ? { id: me.user.id, name: me.user.name } : null,
    nurses: new Map((nurses?.items ?? []).map((n) => [n.id, n.name])),
    schedules: new Map(schedules.filter((x) => x !== null)),
  };
}

// 감사 로그는 보기 전용 (SEC-02). SEC-01만 쓴다.
export async function getAuditLog(query: AuditLogQuery = {}): Promise<AuditLogData> {
  const result = await apiRequestList<ApiAuditLog>("/wards/me/audit-logs", { query });
  // TODO: 필터 칩 동작과 페이지네이션(meta) UI는 백엔드 확정 후 연결
  const names = await loadNames(result.data);
  return { filters: AUDIT_FILTER_CHIPS, entries: result.data.map((log) => toEntry(log, names)) };
}
