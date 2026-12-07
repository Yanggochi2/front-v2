"use client";

import Link from "next/link";
import type { StaffingShortage } from "@/hooks/useGenerationStart";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";

type Props = {
  shortage: StaffingShortage | null;
  busy: boolean;
  error: string | null;
  onAllow: () => void;
  onClose: () => void;
};

// 인원이 모자라 자동 생성이 막혔을 때의 경고 (11/23 미팅, 백엔드 #114 STAFFING_SHORTAGE).
// 필요 인원을 몰래 낮추지 않고 모자란 인원을 알린 뒤, 수간호사가 고르면 그대로 만든다.
export default function StaffingShortageDialog({ shortage, busy, error, onAllow, onClose }: Props) {
  // "그래도 만들기"를 눌러 다시 만드는 동안(busy)은 로딩 오버레이만 보이게 이 창을 숨긴다. 실패하면 다시 나타난다.
  if (!shortage || busy) return null;
  return (
    <ScheduleConfirmDialog
      title="최소 인원이 부족할 수 있어요"
      description={
        shortage.days.length === 0 && shortage.nursesNeeded
          ? `지금 인원으로는 하루 필요 인원을 한 달 내내 채울 수 없어요. 간호사가 약 ${shortage.nursesNeeded}명 더 필요해요.`
          : shortage.message
      }
      confirmLabel="그래도 만들기"
      busy={busy}
      error={error}
      onConfirm={onAllow}
      onClose={onClose}
    >
      {shortage.night ? (
        <div className="space-y-1 rounded-[14px] bg-danger-soft p-3 text-danger">
          <p className="font-bold">월 야간 배정 {shortage.night.missingNights}칸 부족</p>
          <p>필요 {shortage.night.requiredNights}칸 · 배정 가능 최대 {shortage.night.availableNights}칸</p>
          <p className="text-sm">소속 기간, 고정 근무, 적용 중인 월 야간 상한을 반영한 값이에요.</p>
        </div>
      ) : null}
      {shortage.days.length > 0 ? (
        <ul className="max-h-40 space-y-1 overflow-auto rounded-[14px] bg-danger-soft p-3 font-medium text-danger">
          {shortage.days.map(({ date, duties, available, minimum }) => (
            <li key={`${date}:${duties.join("/")}`}>{date} · {duties.join("/")} 가능 {available}명 / 최소 {minimum}명</li>
          ))}
        </ul>
      ) : null}
      <p className="rounded-[14px] bg-canvas px-4 py-3 text-[16px] font-medium text-ink-sub">
        그래도 만들면 가장 나은 근무표를 만들고, 인원이 모자란 날은 아래 인원 행에 빨갛게 남아요. 간호사를 더 등록하거나 병동 설정의{" "}
        {/* 병동 설정에서 이 달 인원으로 채울 수 있는 인원(추천값)을 볼 수 있다 (#57) */}
        <Link href="/ward-settings" className="font-bold text-primary underline underline-offset-2">
          하루 필요 인원
        </Link>을 확인한 뒤 다시 만들 수도 있어요.
      </p>
    </ScheduleConfirmDialog>
  );
}
