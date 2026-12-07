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
  const [values, setValues] = useState<Partial<Record<(typeof SHIFTS)[number], string>>>({});
  const { loading, error, submit } = useSubmit();

  function show() {
    setOpen(true);
    setSchedule(null);
    setValues({});
    void submit(async () => setSchedule(await getScheduleById(scheduleId)));
  }

  async function save() {
    if (!schedule || !dates.includes(date)) return;
    const minimum = Object.fromEntries(SHIFTS.flatMap((shift) => {
      const value = values[shift] ?? schedule.dailyStaffing?.[date]?.[shift];
      return value === undefined || value === "" ? [] : [[shift, Number(value)]];
    }));
    if (await submit(() => setDailyStaffing(scheduleId, date, schedule.version, minimum))) {
      setOpen(false);
      router.refresh();
    }
  }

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
          description="지정한 날짜의 데이·이브닝·나이트 최소 인원을 설정합니다. 비워 둔 근무는 병동 기본값을 적용합니다."
          busy={loading}
          confirmDisabled={!schedule || !dates.includes(date) || invalid}
          error={error}
          confirmLabel="저장"
          onConfirm={save}
          onClose={() => setOpen(false)}
        >
          <fieldset disabled={loading || !schedule} className="space-y-3">
            <label className="flex flex-wrap items-center gap-2 font-bold">
              날짜
              <input type="date" min={dates[0]} max={dates.at(-1)} value={date}
                onChange={(event) => { setDate(event.target.value); setValues({}); }}
                className="rounded-lg border border-line px-3 py-2" />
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
        </ScheduleConfirmDialog>
      ) : null}
    </>
  );
}
