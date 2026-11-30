import type { ScheduleRow } from "@/types/schedule.type";

// 근무표에 올라온 전체 인원 수 (11/30 할일 4번 "인원 수가 한눈에 보이게").
// 간호조무사가 있으면 간호사 D/E/N 최소 인원에 들어가지 않으므로 직종별로 나눠 보여 준다.
export default function ScheduleHeadcount({ rows }: { rows: Pick<ScheduleRow, "staffType">[] }) {
  if (rows.length === 0) return null;
  const assistants = rows.filter((r) => r.staffType === "NURSING_ASSISTANT").length;
  return (
    <p className="flex items-baseline gap-1.5 text-[17px] font-medium whitespace-nowrap text-ink-sub" aria-label={`전체 인원 ${rows.length}명`}>
      전체 <b className="text-[20px] font-bold text-ink">{rows.length}</b>명
      {assistants > 0 ? (
        <span className="text-[15px] text-ink-mute">
          (간호사 {rows.length - assistants} · 간호조무사 {assistants})
        </span>
      ) : null}
    </p>
  );
}
