import ScheduleButton from "@/components/ui/ScheduleButton";

type Props = {
  mismatchDays: number;
  onClose: () => void;
};

// 자동 생성 직후 인원 적정성 알림 (11/17 미팅). 인원이 모자라면 규칙을 낮추는 대신 인원이 모자란다고 알린다.
export default function StaffingNoticeBar({ mismatchDays, onClose }: Props) {
  const mismatch = mismatchDays > 0;
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[16px] px-4 py-2.5 ring-1 ring-inset print:hidden ${
        mismatch ? "bg-danger-soft ring-danger/20" : "bg-ok-soft ring-ok/20"
      }`}
    >
      <p className={`text-[17px] font-bold ${mismatch ? "text-danger" : "text-ok"}`}>
        {mismatch ? "정원과 다른 날이 있어요" : "모든 교대의 정원을 맞췄어요"}
      </p>
      <p className="text-[16px] font-medium text-ink-sub">
        {mismatch
          ? `배정이 정원과 다른 날이 ${mismatchDays}일이에요. 표 하단의 D·E·N 인원을 확인해 주세요.`
          : "연차·교육을 유지하고, 근무가 배정되지 않은 칸은 OFF로 채웠어요."}
      </p>
      <div className="ml-auto flex items-center gap-2">
        {mismatch ? (
          <ScheduleButton variant="neutral" size="xs" href="/ward-settings">
            병동 설정
          </ScheduleButton>
        ) : null}
        <ScheduleButton variant="neutral" size="xs" onClick={onClose}>
          닫기
        </ScheduleButton>
      </div>
    </div>
  );
}
