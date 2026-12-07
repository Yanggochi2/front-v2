"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import { useSubmit } from "@/hooks/useSubmit";
import { monthDates } from "@/lib/schedulePeriod";
import { getScheduleById, setDailyStaffing } from "@/services/scheduleApi";
import type { ApiSchedule } from "@/types/scheduleApi.type";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";

const SHIFTS = ["D", "E", "N"] as const;

function dateLabel(date: string) {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
}

export default function DailyStaffingButton({ scheduleId, yearMonth, disabled }: {
  scheduleId: string;
  yearMonth: string;
  disabled: boolean;
}) {
  const router = useRouter();
  const dates = monthDates(yearMonth);
  const [open, setOpen] = useState(false);
  const [schedule, setSchedule] = useState<ApiSchedule | null>(null);
  const [date, setDate] = useState(dates[0]);
  const [savedDate, setSavedDate] = useState<string | null>(null);
  const [values, setValues] = useState<Partial<Record<(typeof SHIFTS)[number], string>>>({});
  const { loading, error, submit } = useSubmit();

  function show() {
    setOpen(true);
    setSchedule(null);
    setValues({});
    setSavedDate(null);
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
    });
  }

  function close() {
    setOpen(false);
    if (savedDate) router.refresh();
  }

  const savedCoverage = savedDate ? schedule?.coverage.filter((entry) => entry.date === savedDate) : undefined;

  const invalid = Object.values(values).some((value) => {
    const count = Number(value);
    return !Number.isInteger(count) || count < 0 || count > 100;
  });

  return (
    <>
      <ScheduleButton variant="neutral" size="sm" onClick={show} disabled={disabled}>날짜별 인원</ScheduleButton>
      {open ? (
        <ScheduleConfirmDialog
          title="날짜별 최소 인원"
          description="선택한 날짜의 최소 인원을 저장합니다. 빈 항목에는 병동 기본값을 적용합니다. 실제 배정은 칸을 직접 편집하거나 자동 생성할 때 바뀝니다."
          busy={loading}
          confirmDisabled={!schedule || !dates.includes(date) || invalid}
          error={error}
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
              <p className="mt-2 text-ink-sub">새 기준으로 다시 짜려면 자동 생성을 열고 어떤 칸을 그대로 둘지 확인해 주세요.</p>
            </div>
          ) : null}
        </ScheduleConfirmDialog>
      ) : null}
    </>
  );
}
