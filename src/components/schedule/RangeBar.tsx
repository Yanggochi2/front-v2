"use client";

import ScheduleButton from "@/components/ui/ScheduleButton";
import type { EditableDutyCode } from "@/types/schedule.type";
import { DUTY_ORDER, DUTY_STYLE } from "./dutyStyle";

type Props = {
  count: number; // 범위 안에서 고칠 수 있는 칸 수
  onApply: (duty: EditableDutyCode | null) => void; // null = 지우기(미배정)
  onClose: () => void;
};

// 끌어서 고른 범위(11/23 미팅 "드래그 선택, 사선 드래그")를 한 번에 바꾸거나 지우는 막대. 근무표 아래 안내 줄 자리에 둔다.
// 누르면 바로 저장되고 되돌리기 한 번에 전부 돌아간다.
export default function RangeBar({ count, onApply, onClose }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[16px] bg-primary-soft px-3 py-2 ring-1 ring-primary/20 ring-inset print:hidden">
      <p className="text-[16px] font-bold text-primary">{count}칸 골랐어요</p>
      <div className="flex items-center gap-1.5">
        {DUTY_ORDER.map((code) => (
          <button
            key={code}
            type="button"
            aria-label={`${DUTY_STYLE[code].brushLabel}로 바꾸기`}
            onClick={() => onApply(code)}
            className={`flex h-10 min-w-[52px] items-center justify-center rounded-[12px] border-2 px-2 text-[16px] transition-transform duration-100 hover:-translate-y-0.5 ${DUTY_STYLE[code].cell} ${DUTY_STYLE[code].edge}`}
          >
            {DUTY_STYLE[code].weekLabel}
          </button>
        ))}
        <ScheduleButton variant="neutral" size="xs" onClick={() => onApply(null)}>
          지우기
        </ScheduleButton>
      </div>
      <div className="ml-auto">
        <ScheduleButton variant="neutral" size="xs" onClick={onClose}>
          선택 풀기
        </ScheduleButton>
      </div>
    </div>
  );
}
