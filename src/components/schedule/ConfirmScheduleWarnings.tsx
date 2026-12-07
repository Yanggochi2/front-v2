import { RULE_TEMPLATES } from "@/constants/ruleTemplates";
import type { ApiViolation } from "@/types/scheduleApi.type";

const ruleNames = new Map(RULE_TEMPLATES.map(({ code, name }) => [code, name]));

function WarningDetails({ label, entries }: { label: string; entries: ApiViolation[] }) {
  return (
    <details>
      <summary className="cursor-pointer py-1 font-bold">{label}</summary>
      <ul className="mt-1 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">
        {entries.map((warning) => <li key={warning.id}>{warning.date ? `${warning.date} · ` : ""}{warning.message}</li>)}
      </ul>
    </details>
  );
}

type Props = {
  emptyCount: number;
  warnings: ApiViolation[];
  staffing: ApiViolation[];
  // 목표보다 OFF가 많은 간호사 (OFF_TARGET 필수 위반). 메시지 앞에 이름을 붙여 받는다
  offOver?: ApiViolation[];
};

export default function ConfirmScheduleWarnings({ emptyCount, warnings, staffing, offOver = [] }: Props) {
  const shortages = [...staffing];
  const groups = new Map<string, ApiViolation[]>();
  for (const warning of warnings) {
    if (warning.ruleCode === "COVERAGE") {
      shortages.push(warning);
      continue;
    }
    const label = ruleNames.get(warning.ruleCode ?? "") ?? "기타 규칙";
    const group = groups.get(label);
    if (group) group.push(warning);
    else groups.set(label, [warning]);
  }
  const shortageDays = new Set(shortages.flatMap(({ date }) => date ? [date] : [])).size;
  const ruleCount = [...groups.values()].reduce((count, entries) => count + entries.length, 0);

  return (
    <>
      {shortages.length > 0 || offOver.length > 0 || emptyCount > 0 ? (
        <div className="space-y-2 rounded-[14px] bg-danger-soft p-4 text-sm text-danger">
          {shortages.length > 0 ? (
            <WarningDetails
              label={`인원 미달 ${shortages.length}건${shortageDays ? ` · ${shortageDays}일` : ""}`}
              entries={shortages}
            />
          ) : null}
          {offOver.length > 0 ? (
            // 오프를 몰아 신청하면 연속 근무 상한 때문에 OFF 목표를 정확히 맞출 수 없다. 더 쉬는 쪽이라 확인 후 확정한다
            <WarningDetails label={`OFF 과다 ${offOver.length}명 · 목표보다 더 쉬어요`} entries={offOver} />
          ) : null}
          {emptyCount > 0 ? <p className="font-bold">미배정 {emptyCount}칸</p> : null}
          <p>그대로 확정하면 위 상태로 공유할 수 있어요. 먼저 보완하려면 근무표로 돌아가 주세요.</p>
        </div>
      ) : null}
      {ruleCount > 0 ? (
        <div className="space-y-1 rounded-[14px] bg-canvas p-4 text-sm text-ink">
          <p className="mb-1 font-bold">권장 규칙 경고 {ruleCount}건</p>
          {[...groups].map(([name, entries]) => (
            <WarningDetails key={name} label={`${name} · ${entries.length}건`} entries={entries} />
          ))}
        </div>
      ) : null}
    </>
  );
}
