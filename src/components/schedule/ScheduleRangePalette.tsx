import type { EditableDutyCode } from "@/types/schedule.type";
import { DUTY_ORDER, DUTY_STYLE } from "./dutyStyle";

type Props = {
  top: number;
  left: number;
  above: boolean;
  title: string; // 어느 범위인지 (예: 김서연 외 2명 · 11월 1일~5일)
  count: number; // 고른 칸 수
  busy: boolean;
  onPick: (code: EditableDutyCode | null) => void; // null = 지우기(취소)
  onClose: () => void;
};

// 끌어서 고른 여러 칸에 한 번에 넣을 근무를 고르는 창 (1/23 미팅: 드래그로 범위 선택, 취소 버튼).
// 화면 좌표(fixed)로 놓아 시트 스크롤 영역에 잘리지 않게 한다. D·E·N·O 키와 Delete는 ScheduleSheet에서 받는다.
export default function ScheduleRangePalette({ top, left, above, title, count, busy, onPick, onClose }: Props) {
  return (
    <div
      role="dialog"
      aria-label={`${title} 근무 한 번에 바꾸기`}
      style={{ top, left }}
      className={`fixed z-50 flex flex-col gap-3 rounded-[22px] border border-line bg-white p-4 shadow-pop ${above ? "-translate-y-full" : ""}`}
    >
      <div>
        <p className="text-[18px] font-bold text-ink">{title}</p>
        <p className="text-[14px] font-medium text-ink-sub">{count}칸을 어떤 근무로 바꿀까요?</p>
      </div>
      <div className="flex gap-1.5">
        {DUTY_ORDER.map((code) => (
          <button
            key={code}
            type="button"
            disabled={busy}
            onClick={() => onPick(code)}
            className={`flex h-[52px] w-[66px] items-center justify-center rounded-[14px] border-2 ${DUTY_STYLE[code].cell} ${DUTY_STYLE[code].edge} text-[20px] transition-transform duration-100 hover:-translate-y-0.5 hover:shadow-[0_4px_10px_rgb(25_31_40/0.12)] active:translate-y-0 disabled:opacity-50`}
          >
            {DUTY_STYLE[code].weekLabel}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] font-medium text-ink-sub">키보드 D·E·N·O, 지우기는 Delete</p>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onPick(null)}
            className="h-9 rounded-[10px] border border-line bg-white px-3 text-[15px] font-bold text-ink-sub transition-colors hover:border-grid hover:text-ink disabled:opacity-50"
          >
            지우기
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-9 rounded-[10px] border border-line bg-white px-3 text-[15px] font-bold text-ink-sub transition-colors hover:border-grid hover:text-ink disabled:opacity-50"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
