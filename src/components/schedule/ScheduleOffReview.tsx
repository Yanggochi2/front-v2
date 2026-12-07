"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import { useSubmit } from "@/hooks/useSubmit";
import { patchScheduleCells } from "@/services/scheduleApi";
import type { ApiFixedCell, ApiOffReviewGroup } from "@/types/scheduleApi.type";
import OffReviewDialog from "./OffReviewDialog";

type Props = {
  scheduleId: string;
  yearMonth: string;
  review: { version: number; groups: ApiOffReviewGroup[] };
  autoOpen: boolean;
  disabled: boolean;
};

export default function ScheduleOffReview({ scheduleId, yearMonth, review, autoOpen, disabled }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { submit, loading, error, setError } = useSubmit();
  const count = review.groups.reduce((sum, group) => sum + group.excessCount, 0);

  function close() {
    setOpen(false);
    setDismissed(true);
  }

  async function convert(cells: ApiFixedCell[]) {
    if (disabled) return;
    if (await submit(() => patchScheduleCells(scheduleId, {
      baseVersion: review.version,
      changes: cells.map((cell) => ({ ...cell, dutyCode: "AL" })),
    }))) {
      close();
      router.refresh();
    }
  }

  return (
    <div className="flex items-center justify-end print:hidden">
      <ScheduleButton size="xs" disabled={disabled || loading} onClick={() => { setError(null); setOpen(true); }}>
        초과 OFF {count}칸 검토
      </ScheduleButton>
      {open || (autoOpen && !dismissed && !disabled) ? (
        <OffReviewDialog key={review.version} groups={review.groups} scheduleId={scheduleId} yearMonth={yearMonth}
          busy={loading || disabled} error={error} onConvert={(cells) => void convert(cells)} onClose={close} />
      ) : null}
    </div>
  );
}
