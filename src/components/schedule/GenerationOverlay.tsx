"use client";

import { useEffect, useState } from "react";
import Spinner from "@/components/ui/Spinner";
import { GENERATE_ESTIMATED_MINUTES } from "@/constants/schedule.constants";

// 자동 생성 중 화면 전체를 덮는 로딩 (11/23 미팅 후속). 뒤의 화면은 누르거나 키를 눌러도 반응하지 않는다.
// open이 true인 동안만 그린다. 생성 중에는 근무표·확인 창 위에 올라가야 해서 z-index를 확인 창(z-50)보다 높게 둔다.
export default function GenerationOverlay({ open }: { open: boolean }) {
  if (!open) return null;
  return <Overlay />;
}

function Overlay() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // 뒤 화면의 단축키(Ctrl+Z 되돌리기, Esc, D·E·N·O 입력 등)가 생성 중에 동작하지 않게 막는다.
  // 새로고침·창 닫기 같은 브라우저 기본 단축키(Ctrl/⌘ 조합)는 그대로 둔다.
  useEffect(() => {
    const block = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key !== "z" && key !== "y") return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", block, true);
    return () => window.removeEventListener("keydown", block, true);
  }, []);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-labelledby="generation-overlay-title"
      className="fixed inset-0 z-[60] flex cursor-wait items-center justify-center bg-ink/50 backdrop-blur-[3px] print:hidden"
    >
      <div className="flex w-[440px] flex-col items-center gap-5 rounded-[28px] bg-white px-10 py-12 text-center shadow-pop">
        <Spinner className="size-16 text-primary" label="근무표 만드는 중" />
        <div className="flex flex-col gap-2">
          <h2 id="generation-overlay-title" className="text-[24px] font-bold text-ink">
            근무표를 만들고 있어요
          </h2>
          <p className="text-[17px] font-medium text-ink-sub">
            보통 {GENERATE_ESTIMATED_MINUTES}분 안에 끝나요.
            <br />
            끝날 때까지 창을 닫거나 다른 곳을 누르지 마세요.
          </p>
        </div>
        <p className="rounded-full bg-primary-soft px-4 py-1.5 text-[15px] font-bold text-primary tabular-nums">{seconds}초 지남</p>
      </div>
    </div>
  );
}
