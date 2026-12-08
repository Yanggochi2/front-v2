import AdminButton from "@/components/ui/AdminButton";
import type { StaffingHint } from "@/types/ward.type";

type Staff = StaffingHint["recommended"];

const label = (s: Staff) => `D ${s.D} · E ${s.E} · N ${s.N}`;

type Props = {
  hint: StaffingHint;
  /** 지금 칸에 들어 있는 값. 추천값과 같으면 넣기 버튼을 막는다 */
  staff?: Staff;
  /** 추천값을 칸에만 채운다. 저장은 수간호사가 직접 누른다 */
  onApply?: (next: Staff) => void;
  showRecommendation?: boolean;
};

export default function StaffingHintBox({ hint, staff, onApply, showRecommendation = false }: Props) {
  const { recommended, current, surplus, surplusAfterRecommendation, dailyStaffingRecommended = [] } = hint;
  const month = `${Number(hint.yearMonth.slice(5))}월`;

  if (surplus === 0 && !showRecommendation) {
    return (
      <p className="w-full max-w-[840px] rounded-[16px] bg-ok-soft px-5 py-3 text-[16px] font-medium text-ok">
        저장된 필요 인원({label(current)})은 {month} 간호사로 날마다 채울 수 있어요.
      </p>
    );
  }

  const same = recommended.D === staff?.D && recommended.E === staff?.E && recommended.N === staff?.N;
  const noIncrease = surplus > 0 && label(recommended) === label(current);
  const status = surplus < 0 ? `근무일이 ${-surplus}일 모자라요.`
    : surplus > 0 ? `근무일이 ${surplus}일 남아요.` : "근무일 수가 정원과 맞아요.";
  return (
    <div className={`flex w-full max-w-[840px] flex-col gap-2 rounded-[16px] px-5 py-4 ${surplus < 0 ? "bg-danger-soft" : "bg-canvas"}`}>
      <p className={`text-[16px] font-bold ${surplus < 0 ? "text-danger" : "text-ink"}`}>
        {month} 저장된 정원은 {label(current)}이에요. {status}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-[17px] font-medium text-ink-sub">
          추천 정원 <b className="text-[19px] font-bold text-ink">{label(recommended)}</b>
        </p>
        {onApply ? <AdminButton onClick={() => onApply(recommended)} disabled={same}>추천값 넣기</AdminButton>
          : <AdminButton href={`/ward-settings?ym=${hint.yearMonth}`}>병동 설정에서 정원 검토</AdminButton>}
      </div>
      {surplus > 0 ? <p className="text-[15px] font-medium text-ink-mute">
        {noIncrease ? "월 기본 정원을 늘리기 어려우면 날짜별 정원을 확인해 주세요."
          : "남는 근무일로 데이·이브닝 정원을 조정할 수 있어요. 야간 정원과 날짜별 예외는 유지해요."}
      </p> : null}
      {surplus > 0 && surplusAfterRecommendation !== undefined ? (
        <p className="text-[15px] font-medium text-ink-sub">
          기본 추천 정원 적용 후 예상 초과 OFF {surplusAfterRecommendation}칸
        </p>
      ) : null}
      {dailyStaffingRecommended.length > 0 ? (
        <details className="text-[15px] text-ink-sub">
          <summary className="cursor-pointer font-medium">날짜별 데이 정원 제안 {dailyStaffingRecommended.length}일</summary>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-label="날짜별 데이 정원">
            {dailyStaffingRecommended.map(({ date, D }) => (
              <li key={date}>{Number(date.slice(5, 7))}월 {Number(date.slice(8))}일 D {D}명</li>
            ))}
          </ul>
          <div className="mt-2">
            <AdminButton href={`/schedule?view=month&ym=${hint.yearMonth}`}>근무표 날짜별 인원 확인</AdminButton>
          </div>
        </details>
      ) : null}
    </div>
  );
}
