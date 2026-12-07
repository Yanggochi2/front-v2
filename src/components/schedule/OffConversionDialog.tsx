import type { ApiGenerationPreflight } from "@/types/scheduleApi.type";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";

type Props = {
  preview: ApiGenerationPreflight | null;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

export default function OffConversionDialog({ preview, busy, error, onConfirm, onClose }: Props) {
  if (!preview || busy) return null;
  return (
    <ScheduleConfirmDialog
      title="초과 OFF를 연차로 사용하시겠습니까?"
      description={`OFF 목표를 넘은 ${preview.excessOffs.length}칸입니다. 확인하면 아래 날짜를 연차(AL)로 입력하고 자동 생성을 진행해요.`}
      confirmLabel="연차로 전환하고 생성"
      busy={busy}
      error={error}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <ul className="max-h-48 space-y-1 overflow-auto rounded-[14px] bg-canvas p-3 text-ink-sub">
        {preview.excessOffs.map(({ nurseId, name, date }) => <li key={`${nurseId}:${date}`}>{name} · {date}</li>)}
      </ul>
    </ScheduleConfirmDialog>
  );
}
