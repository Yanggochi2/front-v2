"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import ScheduleToggle from "@/components/ui/ScheduleToggle";
import { useGenerationStart } from "@/hooks/useGenerationStart";
import { useSubmit } from "@/hooks/useSubmit";
import { cancelScheduleConfirmation, confirmSchedule, getAllViolations, getScheduleById } from "@/services/scheduleApi";
import type { ApiViolation, ScheduleStatus } from "@/types/scheduleApi.type";
import GenerationOverlay from "./GenerationOverlay";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";
import StaffingShortageDialog from "./StaffingShortageDialog";
import OffConversionDialog from "./OffConversionDialog";

type DialogKind = "confirm" | "cancel" | "generate" | "blocked";

type Props = {
  scheduleId: string; // 비어 있으면 서버에 연결하지 못한 상태
  yearMonth: string;
  status: ScheduleStatus;
  hardViolationCount: number; // 0보다 크면 확정 버튼을 막는다
  staffShortage: boolean; // 남은 위반에 하루 인원 부족(병동 위반)이 있다. 막힌 이유를 알려 줄 때 병동 설정을 함께 안내한다
  keepEnteredDefault: boolean; // 자동 생성 창의 "넣어 둔 칸 지키기" 처음 값
  saving: boolean;
};

// 시트 아래 CTA. 화면 높이 안에 시트가 다 들어오도록 고정 배치 대신 흐름 안에 둔다.
export default function ScheduleBottomBar({ scheduleId, yearMonth, status, hardViolationCount, staffShortage, keepEnteredDefault, saving }: Props) {
  const router = useRouter();
  const { submit, loading, error, setError } = useSubmit();
  const generation = useGenerationStart();
  // 같은 확정 시도는 같은 Idempotency-Key를 쓴다. 창을 열 때 만든다.
  const [dialog, setDialog] = useState<{ kind: DialogKind; key: string } | null>(null);
  const [keepEntered, setKeepEntered] = useState(keepEnteredDefault);
  const [preview, setPreview] = useState<{
    key: string; version: number; emptyCount: number; warnings: ApiViolation[]; staffing: ApiViolation[];
  } | null>(null);
  const confirmation = preview?.key === dialog?.key ? preview : null;
  const offline = scheduleId === "";
  const blocked = hardViolationCount > 0;

  function open(kind: DialogKind) {
    setError(null);
    generation.setError(null);
    setKeepEntered(keepEnteredDefault);
    const key = crypto.randomUUID();
    setDialog({ kind, key });
    if (kind !== "confirm") return;
    void submit(async () => {
      const [schedule, warnings, hard] = await Promise.all([
        getScheduleById(scheduleId), getAllViolations(scheduleId, "SOFT"), getAllViolations(scheduleId, "HARD"),
      ]);
      setPreview({
        key,
        version: schedule.version,
        emptyCount: schedule.cells.filter((cell) => cell.dutyCode === null && cell.editable).length,
        warnings,
        staffing: hard.filter((violation) => violation.ruleCode === "COVERAGE"),
      });
    });
  }

  async function run(reason: string) {
    if (!dialog || (dialog.kind === "confirm" && (!confirmation || saving))) return;
    const ok = await submit(() =>
      dialog.kind === "confirm" && confirmation
        ? confirmSchedule(scheduleId, {
            baseVersion: confirmation.version,
            acknowledgedSoftViolationIds: confirmation.warnings.map((v) => v.id),
            acknowledgedStaffingViolationIds: confirmation.staffing.map((v) => v.id),
          }, dialog.key)
        : cancelScheduleConfirmation(scheduleId, { reason }),
    );
    if (!ok) return;
    setDialog(null);
    router.refresh();
  }

  // 남은 위반 수(ScheduleIssues)와 공개 안내(도구 줄)는 시트 머리에서 따로 보여 준다.
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3">
      <div className="flex items-center gap-2">
        {status === "DRAFT" ? (
          <>
            <ScheduleButton
              variant="primary-soft"
              size="xs"
              onClick={() => open("generate")}
              disabled={offline || saving}
            >
              자동 생성
            </ScheduleButton>
            {/* 막힌 확정 버튼은 회색으로 두되(11/13 미팅), 누르면 왜 막혔는지 알려 준다.
                막힌 버튼은 pointer-events가 꺼져 있어 누르면 감싼 span이 받는다 */}
            <span
              className={blocked && !offline ? "cursor-pointer" : undefined}
              title={blocked && !offline ? `필수 규칙 위반 ${hardViolationCount}건을 고쳐야 확정할 수 있어요` : undefined}
              onClick={blocked && !offline ? () => open("blocked") : undefined}
            >
              <ScheduleButton variant="primary" size="xs" onClick={() => open("confirm")} disabled={offline || blocked || saving}>
                확정하기
              </ScheduleButton>
            </span>
          </>
        ) : null}
        {status === "CONFIRMED" ? (
          <ScheduleButton variant="primary-soft" size="xs" onClick={() => open("cancel")}>
            확정 취소
          </ScheduleButton>
        ) : null}
      </div>
      {dialog?.kind === "confirm" ? (
        <ScheduleConfirmDialog
          title="근무표를 확정할까요?"
          description="확정하면 공유 링크를 만들어 간호사들에게 보여 줄 수 있어요. 확정한 뒤에는 고칠 수 없고, 고치려면 확정을 취소해야 해요."
          confirmLabel={confirmation && (confirmation.warnings.length || confirmation.staffing.length) ? "경고 확인 후 확정" : "확정하기"}
          busy={loading}
          confirmDisabled={!confirmation || saving}
          error={error}
          onConfirm={run}
          onClose={() => setDialog(null)}
        >
          {confirmation?.emptyCount ? (
            <p role="alert" className="rounded-[14px] bg-danger-soft px-4 py-3 text-[16px] font-bold text-danger">
              빈 칸이 {confirmation.emptyCount}칸 남아 있어요. 그대로 확정하면 그 칸은 근무가 없는 채로 공유돼요. 먼저 채우려면 닫고 ‘자동 생성’을 눌러 주세요.
            </p>
          ) : null}
          {confirmation?.staffing.length ? (
            <div role="alert" className="rounded-[14px] bg-danger-soft p-4 text-danger">
              <p className="mb-2 font-bold">인원이 부족한 근무가 {confirmation.staffing.length}건 있어요</p>
              <p className="mb-2 text-sm">그대로 확정하면 인원이 부족한 근무표가 공유 가능 상태가 됩니다.</p>
              <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                {confirmation.staffing.map((warning) => <li key={warning.id}>{warning.date} {warning.message}</li>)}
              </ul>
            </div>
          ) : null}
          {confirmation?.warnings.length ? (
            <div className="rounded-[14px] bg-canvas p-4 text-ink">
              <p className="mb-2 font-bold">권장 규칙 경고 {confirmation.warnings.length}건</p>
              <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm">
                {confirmation.warnings.map((warning) => <li key={warning.id}>{warning.date} {warning.message}</li>)}
              </ul>
            </div>
          ) : null}
        </ScheduleConfirmDialog>
      ) : null}
      {dialog?.kind === "blocked" ? (
        <ScheduleConfirmDialog
          title="아직 확정할 수 없어요"
          description={`필수 규칙 위반이 ${hardViolationCount}건 남아 있어요. 모두 고쳐야 확정할 수 있어요. 위쪽 ‘규칙 위반 ${hardViolationCount}건’을 누르면 어디가 문제인지 보여요.`}
          confirmLabel={staffShortage ? "병동 설정 열기" : "확인"}
          busy={false}
          error={null}
          onConfirm={() => (staffShortage ? router.push("/ward-settings") : setDialog(null))}
          onClose={() => setDialog(null)}
        >
          {staffShortage ? (
            <p className="rounded-[14px] bg-canvas px-4 py-3 text-[16px] font-medium text-ink-sub">
              날마다 인원이 모자라다면, 병동 설정의 <b className="text-ink">하루 필요 인원</b>이 간호사 수에 비해 많은지 확인해 주세요. 줄인 뒤 ‘자동 생성’을 누르면 돼요.
            </p>
          ) : null}
        </ScheduleConfirmDialog>
      ) : null}
      <GenerationOverlay open={generation.loading} />
      {/* 인원이 모자라 막히면 자동 생성 창 대신 경고를 띄운다. 닫으면 자동 생성 창도 닫는다 */}
      <StaffingShortageDialog
        shortage={generation.shortage}
        busy={generation.loading}
        error={generation.error}
        onAllow={() => void generation.allowShortage()}
        onClose={() => {
          generation.dismissShortage();
          setDialog(null);
        }}
      />
      {/* 생성 중에는 로딩 오버레이만 보이게 확인 창을 숨긴다. 끝나고 오류가 나면 다시 나타나 오류를 보여 준다 */}
      <OffConversionDialog
        preview={generation.conversion}
        busy={generation.loading}
        error={generation.error}
        onConfirm={() => void generation.approveConversion()}
        onClose={() => { generation.dismissShortage(); setDialog(null); }}
      />
      {dialog?.kind === "generate" && !generation.shortage && !generation.conversion && !generation.loading ? (
        <ScheduleConfirmDialog
          title="자동 생성할까요?"
          description={
            keepEntered
              ? "근무가 들어 있는 칸은 그대로 두고 빈 칸만 채워요. 연차·교육도 그대로 남아요."
              : "연차·교육만 남기고 나머지 칸을 모두 새로 짜요. 직접 넣은 오프도 바뀌어요."
          }
          confirmLabel="자동 생성"
          busy={generation.loading}
          error={generation.error}
          onConfirm={() => generation.start(yearMonth, keepEntered)}
          onClose={() => setDialog(null)}
        >
          <ScheduleToggle checked={keepEntered} onChange={setKeepEntered} label="넣어 둔 근무는 그대로 두기 (종이 달력 오프 등)" />
        </ScheduleConfirmDialog>
      ) : null}
      {dialog?.kind === "cancel" ? (
        <ScheduleConfirmDialog
          title="확정을 취소할까요?"
          description="취소하면 다시 고칠 수 있는 상태가 되고, 만들어 둔 공유 링크는 더 이상 열리지 않아요. 다시 확정한 뒤 새 링크를 만들어 주세요."
          confirmLabel="확정 취소"
          reasonLabel="취소 사유"
          busy={loading}
          error={error}
          onConfirm={run}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </div>
  );
}
