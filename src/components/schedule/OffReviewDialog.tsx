"use client";

import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import StaffingHintBox from "@/components/ward/StaffingHintBox";
import { useSubmit } from "@/hooks/useSubmit";
import { getScheduleStaffingHint } from "@/services/scheduleApi";
import type { ApiFixedCell, ApiOffReviewGroup } from "@/types/scheduleApi.type";
import type { StaffingHint } from "@/types/ward.type";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";

type Props = {
  groups: ApiOffReviewGroup[];
  scheduleId: string;
  yearMonth: string;
  busy: boolean;
  error: string | null;
  projected?: StaffingHint;
  requireAll?: boolean;
  shortfall?: number;
  onConvert: (cells: ApiFixedCell[]) => void;
  onContinue?: () => void;
  onClose: () => void;
};

export default function OffReviewDialog({ groups, scheduleId, yearMonth, busy, error, projected, requireAll, shortfall, onConvert, onContinue, onClose }: Props) {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [showHint, setShowHint] = useState(groups.length === 0);
  const [hint, setHint] = useState<StaffingHint | null>(null);
  const { loading, error: hintError, submit } = useSubmit();
  const total = groups.reduce((sum, group) => sum + group.excessCount, 0);
  const chosen = Object.entries(selected).flatMap(([nurseId, dates]) => dates.map((date) => ({ nurseId, date })));

  function loadHint() {
    setShowHint(true);
    if (projected) return;
    void submit(async () => setHint(await getScheduleStaffingHint(scheduleId, yearMonth)));
  }

  if (busy && onContinue) return null;
  return (
    <ScheduleConfirmDialog
      title={showHint ? "파트별 추천 인원" : "초과 OFF 중 연차가 있나요?"}
      description={showHint ? (shortfall ? `현재 정원으로는 월 OFF 한도를 맞출 수 없어요. 최소 ${shortfall}칸을 조정해 주세요.`
        : projected && !groups.length
        ? `현재 정원으로 생성하면 월 OFF 목표보다 약 ${projected.surplus}칸이 더 배정될 수 있어요.`
        : "연차 전환 없이 OFF를 유지해요. 현재 병동의 파트별 정원을 확인해 주세요.")
        : `OFF 목표를 넘은 휴무가 ${total}칸이에요. 실제 연차로 쓰는 날짜만 선택해 주세요.`}
      confirmLabel={showHint ? "그대로 생성" : "선택한 날짜만 연차로 전환"}
      busy={busy}
      error={error ?? hintError}
      confirmDisabled={showHint ? loading : chosen.length === 0 || (!!requireAll && chosen.length !== total)}
      onConfirm={showHint ? onContinue : () => onConvert(chosen)}
      onClose={onClose}
    >
      {showHint ? (
        <div className="space-y-3">
          {loading ? <p role="status">추천 인원을 불러오는 중이에요.</p> : null}
          {projected ? <StaffingHintBox hint={projected} showRecommendation /> : hint ? <StaffingHintBox hint={hint} showRecommendation /> : null}
          {shortfall && !projected && !hint ? (
            <ScheduleButton size="xs" href={`/ward-settings?ym=${yearMonth}`}>병동 설정에서 정원 검토</ScheduleButton>
          ) : null}
          {hintError ? (
            <div className="flex flex-wrap gap-2">
              <ScheduleButton size="xs" onClick={loadHint}>다시 불러오기</ScheduleButton>
              <ScheduleButton size="xs" href={`/ward-settings?ym=${yearMonth}`}>병동 설정에서 정원 검토</ScheduleButton>
            </div>
          ) : null}
          {groups.length ? <ScheduleButton size="xs" onClick={() => setShowHint(false)}>연차 날짜 다시 선택</ScheduleButton> : null}
        </div>
      ) : (
        <>
          <div className="max-h-60 space-y-2 overflow-auto rounded-[14px] bg-canvas p-3 text-ink-sub">
            {groups.map(({ nurseId, name, dates, excessCount }) => {
              const picked = selected[nurseId] ?? [];
              return (
                <details key={nurseId}>
                  <summary className="cursor-pointer font-bold">{name} · OFF 초과 {excessCount}일{picked.length ? ` · 연차 ${picked.length}일 선택` : ""}</summary>
                  <div className="grid grid-cols-2 gap-2 py-2">
                    {dates.map((date) => {
                      const checked = picked.includes(date);
                      return (
                        <label key={date} className="flex items-center gap-2">
                          <input type="checkbox" checked={checked} disabled={busy || (!checked && picked.length >= excessCount)}
                            onChange={() => setSelected((previous) => ({ ...previous,
                              [nurseId]: checked ? picked.filter((day) => day !== date) : [...picked, date],
                            }))} />
                          {date}
                        </label>
                      );
                    })}
                  </div>
                </details>
              );
            })}
          </div>
          <ScheduleButton size="xs" onClick={loadHint} disabled={busy}>연차 없음 · 추천 인원 보기</ScheduleButton>
        </>
      )}
    </ScheduleConfirmDialog>
  );
}
