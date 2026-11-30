"use client";

import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import { OFF_TARGET_FORMULA_LABEL } from "@/constants/rules.constants";
import { useSubmit } from "@/hooks/useSubmit";
import type { OffCarrySummary } from "@/services/dashboardApi";
import { patchOffTarget } from "@/services/rulesApi";
import type { ApiOffTarget } from "@/types/rulesApi.type";

// 그 달 OFF 목표 (RULE-06/07, 10/26 계약 4장). 일반 간호사가 받는 OFF 개수의 기본 하드 제약이다.
// 자동값은 서버가 주말·공휴일 + 1로 계산한다. 직접 입력 칸은 없앴고(11/30 할일 5번), 예전에 직접 정한 값은 자동으로 되돌릴 수만 있다.
type Props = {
  yearMonth: string;
  initial: ApiOffTarget | null; // 그 달 근무표가 없으면 null
  locked: boolean; // 확정된 근무표면 되돌릴 수 없다 (서버도 409 SCHEDULE_CONFIRMED)
  carry?: OffCarrySummary | null; // 지난달에서 넘어온 OFF. 간호사별 목표에 더해진다
};

// 이월 안내에 이름을 몇 명까지 적을지
const CARRY_NAMES = 5;

// 지난달 확정본에서 못 쓴 OFF는 그 간호사의 이번 달 목표에 더해진다 (11/13 미팅 "남은 오프 이월").
function CarryNote({ carry }: { carry: OffCarrySummary }) {
  if (carry.nurses.length === 0) return null;
  const shown = carry.nurses.slice(0, CARRY_NAMES).map((n) => `${n.name} ${n.count}`).join(", ");
  const more = carry.nurses.length - CARRY_NAMES;
  return (
    <p className="rounded-[14px] bg-primary-soft px-4 py-2.5 text-[16px] font-medium text-ink-sub">
      <span className="font-bold text-primary">지난달 이월 OFF {carry.total}개</span> · {carry.nurses.length}명의 이번 달 목표에 더해져요
      <span className="block text-[15px] text-ink-mute">
        {shown}
        {more > 0 ? ` 외 ${more}명` : ""}
      </span>
    </p>
  );
}

export default function OffTargetCard({ yearMonth, initial, locked, carry }: Props) {
  const [target, setTarget] = useState(initial);
  const { submit, loading, error } = useSubmit();

  if (!target) {
    return (
      <p className="text-[17px] font-medium text-ink-sub">
        이 달 근무표를 만들면 OFF 개수가 정해져요 ({OFF_TARGET_FORMULA_LABEL}).
      </p>
    );
  }

  // 예전에 직접 넣어 둔 값만 자동으로 되돌릴 수 있다. 새로 고치는 입력 칸은 없앴다 (11/30 할일 5번)
  async function resetToAuto() {
    await submit(async () => setTarget(await patchOffTarget(yearMonth, { targetCount: null, reason: null })));
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="text-[18px] font-bold text-ink">일반 간호사 OFF</p>
        {/* 서버는 남성 간호사의 목표를 1 빼서 쓴다 (보건휴가 +1은 여성만, 백엔드 #117) */}
        <p className="text-[18px] font-medium text-ink-sub">
          여성 <b className="text-[22px] font-bold text-ink">{target.targetCount}</b>일
          {target.targetCount > 0 ? (
            <>
              {" · "}남성 <b className="text-[22px] font-bold text-ink">{target.targetCount - 1}</b>일
            </>
          ) : null}
        </p>
        <span className="text-[16px] font-medium text-ink-mute">
          {target.source === "AUTO"
            ? `자동 계산 (${OFF_TARGET_FORMULA_LABEL})`
            : `직접 정한 값 · 자동이면 ${target.autoCount}일${target.reason ? ` · ${target.reason}` : ""}`}
        </span>
      </div>
      {carry ? <CarryNote carry={carry} /> : null}
      {target.source === "MANUAL" && !locked ? (
        <div>
          <ScheduleButton variant="neutral" size="xs" onClick={resetToAuto} disabled={loading}>
            {loading ? "되돌리는 중…" : `자동 계산으로 되돌리기 (${target.autoCount}일)`}
          </ScheduleButton>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-[16px] font-medium text-danger">
          {error}
        </p>
      ) : null}
      <p className="text-[15px] font-medium text-ink-mute">차지·수간호사는 평일에 일하고 주말·공휴일에 쉬어요. 중간에 들어오거나 나간 간호사는 소속 일수만큼 줄어요.</p>
    </div>
  );
}
