import AdminButton from "@/components/ui/AdminButton";
import type { StaffingHint } from "@/types/ward.type";

type Staff = StaffingHint["recommended"];

const label = (s: Staff) => `D ${s.D} · E ${s.E} · N ${s.N}`;

type Props = {
  hint: StaffingHint;
  /** 지금 칸에 들어 있는 값. 추천값과 같으면 넣기 버튼을 막는다 */
  staff: Staff;
  /** 추천값을 칸에만 채운다. 저장은 수간호사가 직접 누른다 */
  onApply: (next: Staff) => void;
};

// 하루 필요 인원 추천 (9차 미팅 "병동 적정 인원", #57).
// 11/17 미팅: 인원을 줄이는 것은 답이 아니다. 그래서 먼저 지금 값이 이 달 인원으로 채워지는지 알리고,
// 모자랄 때만 추천값을 보여 준다. 추천값은 칸에 채우기만 하고 저장할지는 수간호사가 정한다.
// 추천값은 평일 D 고정(차지·수간호사)을 빼고 센 값이라, 채워지는 달에 보여 주면 지금 값보다 낮아 보여 줄이라는 뜻으로 읽힌다.
export default function StaffingHintBox({ hint, staff, onApply }: Props) {
  const { recommended, current, surplus } = hint;
  const month = `${Number(hint.yearMonth.slice(5))}월`;

  if (surplus >= 0) {
    return (
      <p className="w-full max-w-[840px] rounded-[16px] bg-ok-soft px-5 py-3 text-[16px] font-medium text-ok">
        저장된 필요 인원({label(current)})은 {month} 간호사로 날마다 채울 수 있어요.
      </p>
    );
  }

  const same = recommended.D === staff.D && recommended.E === staff.E && recommended.N === staff.N;
  return (
    <div className="flex w-full max-w-[840px] flex-col gap-2 rounded-[16px] bg-danger-soft px-5 py-4">
      <p className="text-[16px] font-bold text-danger">
        저장된 필요 인원({label(current)})으로는 {month} 근무일이 {-surplus}일 모자라요.
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-[17px] font-medium text-ink-sub">
          {month} 간호사로 날마다 채울 수 있는 인원 <b className="text-[19px] font-bold text-ink">{label(recommended)}</b>
        </p>
        <AdminButton onClick={() => onApply(recommended)} disabled={same}>
          추천값 넣기
        </AdminButton>
      </div>
      <p className="text-[15px] font-medium text-ink-mute">
        간호사를 더 등록하거나, 추천값을 넣고 저장해 주세요. 추천값은 연차·OFF 개수를 빼고, 평일 D 고정(차지·수간호사)을 빼고 센 값이에요. 평일에는 이분들이 D에 더해져요.
      </p>
    </div>
  );
}
