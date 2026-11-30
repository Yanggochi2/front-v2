"use client";

import { useOffTargetInfo } from "@/hooks/useOffTargetInfo";
import OffTargetCard from "./OffTargetCard";

// 자동 생성 창 안의 OFF 목표. 생성 전에 그 달 OFF 개수(자동 계산)를 확인한다. 직접 고치는 칸은 없앴다 (11/30 할일 5번).
export default function GenerateOffTarget({ yearMonth }: { yearMonth: string }) {
  const info = useOffTargetInfo(yearMonth);

  return (
    <div className="flex flex-col gap-2 rounded-[16px] bg-canvas px-4 py-3">
      <p className="text-[17px] font-bold text-ink">{Number(yearMonth.slice(5))}월 OFF 목표</p>
      {info.status === "loading" ? (
        <p className="text-[16px] font-medium text-ink-mute">불러오는 중…</p>
      ) : info.status === "error" ? (
        <p className="text-[16px] font-medium text-danger">OFF 목표를 불러오지 못했어요. 생성은 지금 정해진 목표대로 진행돼요.</p>
      ) : (
        <OffTargetCard yearMonth={yearMonth} initial={info.offTarget} locked={false} carry={info.carry} />
      )}
    </div>
  );
}
