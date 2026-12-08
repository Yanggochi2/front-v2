import type { ApiFixedCell, ApiGenerationPreflight, ApiOffReviewGroup } from "@/types/scheduleApi.type";
import OffReviewDialog from "./OffReviewDialog";

type Props = {
  preview: ApiGenerationPreflight | null;
  scheduleId: string;
  yearMonth: string;
  busy: boolean;
  error: string | null;
  onConfirm: (cells: ApiFixedCell[]) => void;
  onClose: () => void;
};

function legacyGroups(entries: ApiGenerationPreflight["excessOffs"]): ApiOffReviewGroup[] {
  const groups = new Map<string, ApiOffReviewGroup>();
  for (const { nurseId, name, date } of entries) {
    const group = groups.get(nurseId) ?? { nurseId, name, dates: [], excessCount: 0 };
    group.dates.push(date);
    group.excessCount += 1;
    groups.set(nurseId, group);
  }
  return [...groups.values()];
}

export default function OffConversionDialog({ preview, scheduleId, yearMonth, busy, error, onConfirm, onClose }: Props) {
  if (!preview) return null;
  const surplus = preview.staffingSurplus;
  const groups = preview.excessOffGroups ?? legacyGroups(preview.excessOffs);
  return <OffReviewDialog key={preview.baseVersion} groups={groups}
    scheduleId={scheduleId} yearMonth={yearMonth} busy={busy} error={error}
    requireAll
    shortfall={preview.offLimitShortfall}
    projected={surplus ? { yearMonth, current: surplus.current, recommended: surplus.recommended,
      surplus: surplus.estimatedExcessOffs, surplusAfterRecommendation: surplus.surplusAfterRecommendation,
      dailyStaffingRecommended: surplus.dailyStaffingRecommended } : undefined}
    onConvert={onConfirm} onContinue={!groups.length && !preview.offLimitShortfall ? () => onConfirm([]) : undefined} onClose={onClose} />;
}
