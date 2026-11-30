import ScheduleButton from "@/components/ui/ScheduleButton";
import { scheduleHref } from "@/lib/schedulePeriod";
import ScheduleCreateEmptyButton from "./ScheduleCreateEmptyButton";
import ScheduleGenerateButton from "./ScheduleGenerateButton";

type Props = {
  yearMonth: string;
  /** 지난달이 확정 전이면 그 달(YYYY-MM). 확정해야 이 달을 만들 수 있어 버튼 대신 지난달로 가는 링크를 보여 준다 */
  unconfirmedPrevious?: string | null;
};

// 그 달 근무표를 아직 만들지 않았을 때 (GET 근무표 404). 자동 생성으로 만들거나, 빈 근무표를 만들어 직접 작성한다 (11/16 미팅).
// 지난달 근무표를 확정하기 전에는 만들 수 없다. 지난달에 못 쓴 OFF가 확정할 때 이월되기 때문이다 (백엔드 #117).
export default function ScheduleNotCreated({ yearMonth, unconfirmedPrevious = null }: Props) {
  if (unconfirmedPrevious) {
    const prev = `${Number(unconfirmedPrevious.slice(5))}월`;
    return (
      <div className="flex w-full flex-col items-center justify-center gap-[18px] rounded-[24px] border border-line bg-white px-10 py-[60px] text-center">
        <p className="max-w-[640px] text-[26px] font-bold text-ink">{prev} 근무표를 먼저 확정해 주세요</p>
        <p className="max-w-[560px] text-[18px] font-medium text-ink-sub">
          {prev}에 못 쓴 OFF는 확정할 때 {Number(yearMonth.slice(5))}월로 넘어와요. 그래서 {prev} 근무표를 확정한 뒤에 이 달 근무표를 만들 수 있어요.
        </p>
        <ScheduleButton variant="brand" size="md" href={scheduleHref("month", { yearMonth: unconfirmedPrevious, week: 1 })}>
          {prev} 근무표로 가기
        </ScheduleButton>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col items-center justify-center gap-[18px] rounded-[24px] border border-line bg-white px-10 py-[60px] text-center">
      <div className="flex size-[96px] items-center justify-center gap-1 rounded-full bg-primary-soft" aria-hidden>
        <span className="size-1.5 rounded-full bg-primary" />
        <span className="size-1.5 rounded-full bg-primary" />
        <span className="size-1.5 rounded-full bg-primary" />
      </div>
      <p className="max-w-[640px] text-[26px] font-bold text-ink">이 달 근무표가 아직 없어요</p>
      <p className="max-w-[560px] text-[18px] font-medium text-ink-sub">
        자동 생성으로 한 번에 만들거나, 빈 근무표에 직접 적을 수 있어요. 이미 짜 둔 근무표(지난달 실제 근무 등)는 빈 근무표를 만든 뒤 엑셀에서 가져오면 돼요.
      </p>
      <div className="flex flex-wrap items-start justify-center gap-3">
        <ScheduleGenerateButton yearMonth={yearMonth} />
        <ScheduleCreateEmptyButton yearMonth={yearMonth} />
      </div>
    </div>
  );
}
