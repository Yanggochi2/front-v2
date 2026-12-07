"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import { useGenerationStart } from "@/hooks/useGenerationStart";
import { useSubmit } from "@/hooks/useSubmit";
import { monthDates } from "@/lib/schedulePeriod";
import { getScheduleById, setDailyStaffing } from "@/services/scheduleApi";
import type { ApiSchedule } from "@/types/scheduleApi.type";
import GenerationOverlay from "./GenerationOverlay";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";
import StaffingShortageDialog from "./StaffingShortageDialog";

const SHIFTS = ["D", "E", "N"] as const;

function dateLabel(date: string) {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
}

export default function DailyStaffingButton({ scheduleId, yearMonth, disabled, onSaved }: {
  scheduleId: string;
  yearMonth: string;
  disabled: boolean;
  onSaved: (schedule: ApiSchedule) => void;
}) {
  const router = useRouter();
  const dates = monthDates(yearMonth);
  const [open, setOpen] = useState(false);
  const [schedule, setSchedule] = useState<ApiSchedule | null>(null);
  const [date, setDate] = useState(dates[0]);
  const [savedDate, setSavedDate] = useState<string | null>(null);
  const [values, setValues] = useState<Partial<Record<(typeof SHIFTS)[number], string>>>({});
  const { loading, error, submit } = useSubmit();
  const generation = useGenerationStart();

  function show() {
    setOpen(true);
    setSchedule(null);
    setValues({});
    setSavedDate(null);
    generation.dismissShortage();
    void submit(async () => setSchedule(await getScheduleById(scheduleId)));
  }

  async function save() {
    if (!schedule || !dates.includes(date)) return;
    const minimum = Object.fromEntries(SHIFTS.flatMap((shift) => {
      const value = values[shift] ?? schedule.dailyStaffing?.[date]?.[shift];
      return value === undefined || value === "" ? [] : [[shift, Number(value)]];
    }));
    await submit(async () => {
      const updated = await setDailyStaffing(scheduleId, date, schedule.version, minimum);
      setSchedule(updated);
      setValues({});
      setSavedDate(date);
      generation.setError(null);
      onSaved(updated);
    });
  }

  function close() {
    setOpen(false);
    if (savedDate) router.refresh();
  }

  const savedCoverage = savedDate === date ? schedule?.coverage.filter((entry) => entry.date === date) : undefined;
  const adjustableCells = savedDate === date && !Object.keys(values).length ? schedule?.cells.filter((cell) =>
    cell.date === date && cell.editable && cell.dutyCode !== "AL" && cell.dutyCode !== "ED"
  ) : undefined;
  const hasOtherBlanks = schedule?.cells.some((cell) => cell.date !== date && cell.editable && cell.dutyCode === null);

  const invalid = Object.values(values).some((value) => {
    const count = Number(value);
    return !Number.isInteger(count) || count < 0 || count > 100;
  });

  return (
    <>
      <ScheduleButton variant="neutral" size="xs" onClick={show} disabled={disabled}>날짜별 인원</ScheduleButton>
      {open && !generation.loading && !generation.shortage ? (
        <ScheduleConfirmDialog
          title="날짜별 최소 인원"
          description="선택한 날짜의 최소 인원을 저장합니다. 빈 항목에는 병동 기본값을 적용합니다. 저장한 뒤 해당 날짜의 실제 배정을 다시 짤 수 있어요."
          busy={loading}
          confirmDisabled={!schedule || !dates.includes(date) || invalid}
          error={error ?? generation.error}
          confirmLabel="최소 인원 저장"
          onConfirm={save}
          onClose={close}
        >
          <fieldset disabled={loading || !schedule} className="space-y-3">
            <label className="flex flex-wrap items-center gap-2 font-bold">
              날짜
              <select value={date}
                onChange={(event) => { setDate(event.target.value); setValues({}); }}
                className="rounded-lg border border-line bg-white px-3 py-2">
                {dates.map((day) => <option key={day} value={day}>{dateLabel(day)}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SHIFTS.map((shift) => (
                <label key={shift} className="flex min-w-0 flex-col gap-1 font-bold">
                  {shift}
                  <input type="number" min={0} max={100} step={1}
                    value={values[shift] ?? schedule?.dailyStaffing?.[date]?.[shift] ?? ""}
                    onChange={(event) => setValues({ ...values, [shift]: event.target.value })}
                    placeholder="기본값" className="min-w-0 rounded-lg border border-line px-2 py-2" />
                </label>
              ))}
            </div>
          </fieldset>
          {savedDate && savedCoverage ? (
            <div role="status" className="rounded-[14px] bg-canvas p-4 text-sm text-ink">
              <p className="font-bold">{dateLabel(savedDate)} 최소 인원을 저장했어요.</p>
              <ul className="mt-2 space-y-1">
                {savedCoverage.map(({ dutyCode, actualCount, minimumCount, requiredCount }) => (
                  <li key={dutyCode}>{dutyCode} 최소 {minimumCount ?? requiredCount}명 · 실제 배정 {actualCount}명</li>
                ))}
              </ul>
            </div>
          ) : null}
          {adjustableCells?.length ? (
            <div className="space-y-2 text-sm text-ink-sub">
              <p>선택한 날짜의 근무와 OFF를 다시 배치해요. 연차·교육과 다른 날짜에 입력한 근무는 유지해요.</p>
              {hasOtherBlanks ? <p>다른 날짜의 빈 칸도 채워질 수 있어요.</p> : null}
              <ScheduleButton size="xs" variant="primary-soft" disabled={loading}
                onClick={() => void generation.startCells(yearMonth, scheduleId, adjustableCells.map(({ nurseId, date }) => ({ nurseId, date })))}>
                해당 날짜 다시 배치
              </ScheduleButton>
            </div>
          ) : null}
        </ScheduleConfirmDialog>
      ) : null}
      <GenerationOverlay open={generation.loading} />
      <StaffingShortageDialog shortage={generation.shortage} busy={generation.loading} error={generation.error}
        onAllow={() => void generation.allowShortage()} onClose={generation.dismissShortage} />
    </>
  );
}
