"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { BUTTON_BASE, BUTTON_TONE } from "@/components/ui/buttonStyles";

export default function ScheduleFileMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  return (
    <details
      ref={menu}
      className="relative shrink-0 print:hidden"
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open && !(event.target as HTMLElement).closest('[role="dialog"]')) {
          event.currentTarget.open = false;
          summary.current?.focus();
        }
      }}
    >
      <summary
        ref={summary}
        className={`${BUTTON_BASE} ${BUTTON_TONE.secondary} min-h-12 list-none gap-2 rounded-[14px] px-4 py-2 text-[16px] whitespace-nowrap [&::-webkit-details-marker]:hidden`}
      >
        파일·공유 <span aria-hidden>▾</span>
      </summary>
      <div className="absolute top-full right-0 z-40 mt-2 grid w-52 gap-2 rounded-2xl border border-line bg-white p-2 shadow-pop">
        {children}
      </div>
    </details>
  );
}
