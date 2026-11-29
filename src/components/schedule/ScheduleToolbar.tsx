import type { ReactNode } from "react";
import ScheduleSegmented from "@/components/ui/ScheduleSegmented";
import ScheduleToggle from "@/components/ui/ScheduleToggle";
import type { ScheduleRowSort } from "@/types/schedule.type";
import { BRUSH_BG, BRUSH_RING, DUTY_ORDER, DUTY_STYLE, type Brush } from "./dutyStyle";

type Props = {
  // false면(확정·자동 생성 중·서버 연결 실패) 눌리지 않는 도구를 늘어놓는 대신 readOnlyNote 안내와 정렬만 보여 준다
  editable: boolean;
  readOnlyNote: string;
  brush: Brush | null;
  onBrushChange: (code: Brush | null) => void;
  // 칸 고르기 모드. 켜면 칸을 눌러(끌어서) 여러 칸을 고르고, 아래 막대에서 한 번에 처리한다
  // off: 강제 OFF 지정 (7차 미팅) · regen: 고른 칸만 다시 짜기 (11/16 미팅)
  pickMode: PickMode | null;
  onPickModeChange: (value: PickMode | null) => void;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
  checkOnly: boolean;
  onCheckOnlyChange: (value: boolean) => void;
  sort: ScheduleRowSort;
  onSortChange: (value: ScheduleRowSort) => void;
  onClearAll: () => void; // 근무표를 텅 빈 처음 상태로 (확인 창은 시트에서 연다)
};

export type PickMode = "off" | "regen";

const PICK_BUTTONS: { mode: PickMode; label: string; title: string }[] = [
  { mode: "off", label: "OFF 지정", title: "여러 칸을 골라 한 번에 OFF로 지정해요" },
  { mode: "regen", label: "골라서 다시 짜기", title: "고른 칸만 자동으로 다시 짜요. 나머지 근무는 그대로 둬요" },
];

// 숙련 그룹 묶음은 그대로 두고 묶음 안의 순서만 바꾼다. 기준은 lib/nurseSort.ts
const SORT_OPTIONS: { value: ScheduleRowSort; label: string }[] = [
  { value: "skill", label: "숙련도" },
  { value: "name", label: "이름" },
];

// 되돌리기·다시 실행 아이콘 (글자 화살표 ↶↷는 글꼴마다 작고 어긋나 보여 선 아이콘으로 그린다)
function HistoryIcon({ redo = false }: { redo?: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
      {redo ? (
        <>
          <path d="M15 14l5-5-5-5" />
          <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5 5.5 5.5 0 0 0 9.5 20H13" />
        </>
      ) : (
        <>
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5A5.5 5.5 0 0 1 20 14.5 5.5 5.5 0 0 1 14.5 20H11" />
        </>
      )}
    </svg>
  );
}

// 고칠 수 없는 근무표임을 알리는 자물쇠 아이콘
function LockIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

// 고칠 수 없는 근무표 안내 (수간호사 화면의 확정본, 공유 링크 화면)
export function ScheduleReadOnlyNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 pl-2 text-[16px] font-bold text-ink-sub">
      <LockIcon />
      {children}
    </p>
  );
}

export default function ScheduleToolbar({
  editable,
  readOnlyNote,
  brush,
  onBrushChange,
  pickMode,
  onPickModeChange,
  canUndo,
  onUndo,
  canRedo,
  onRedo,
  checkOnly,
  onCheckOnlyChange,
  sort,
  onSortChange,
  onClearAll,
}: Props) {
  const sortControl = (
    <div className="flex items-center gap-2">
      <p className="text-[16px] font-bold text-ink">정렬</p>
      <ScheduleSegmented options={SORT_OPTIONS} value={sort} onChange={onSortChange} ariaLabel="간호사 정렬" />
    </div>
  );

  if (!editable) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <ScheduleReadOnlyNote>{readOnlyNote}</ScheduleReadOnlyNote>
        {sortControl}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="pr-1 text-[16px] font-bold text-ink">칸 바꾸기</p>
        {DUTY_ORDER.map((code) => {
          const active = brush === code;
          // 1440px보다 좁은 화면(노트북)은 도구 모음이 한 줄에 들어가도록 "D 데이"를 "D"로 줄인다
          const [short, ...rest] = DUTY_STYLE[code].brushLabel.split(" ");
          return (
            <button
              key={code}
              type="button"
              aria-pressed={active}
              aria-label={DUTY_STYLE[code].brushLabel}
              onClick={() => onBrushChange(active ? null : code)}
              className={`flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-[16px] font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? `${BRUSH_BG[code]} shadow-[0_2px_8px_rgb(25_31_40/0.12)] ring-2 ${BRUSH_RING[code]}`
                  : "border border-line bg-white text-ink-sub hover:border-grid hover:text-ink"
              }`}
            >
              {/* 근무 색 견본: 시트 칸과 같은 색이라 눌러 둔 근무를 바로 알아본다 */}
              <span aria-hidden className={`size-4 rounded-[5px] border ${DUTY_STYLE[code].cell.split(" ")[0]} ${DUTY_STYLE[code].edge}`} />
              {short}
              {rest.length > 0 ? <span className="hidden min-[1440px]:inline">{rest.join(" ")}</span> : null}
            </button>
          );
        })}
        {/* 지우기: 누른 칸을 비운다 (OFF·D 같은 근무를 취소) */}
        <button
          type="button"
          aria-pressed={brush === "CLEAR"}
          onClick={() => onBrushChange(brush === "CLEAR" ? null : "CLEAR")}
          title="누르는 칸의 근무를 지워요 (빈 칸으로)"
          className={`flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-[16px] font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
            brush === "CLEAR"
              ? "bg-ink text-white shadow-[0_2px_8px_rgb(25_31_40/0.12)]"
              : "border border-line bg-white text-ink-sub hover:border-grid hover:text-ink"
          }`}
        >
          <span aria-hidden className="size-4 rounded-[5px] border border-dashed border-grid bg-white" />
          지우기
        </button>
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        {PICK_BUTTONS.map(({ mode, label, title }) => {
          const active = pickMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={active}
              onClick={() => onPickModeChange(active ? null : mode)}
              title={title}
              className={`flex h-11 items-center gap-2 rounded-[12px] px-3.5 text-[16px] font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                active
                  ? "bg-primary text-white shadow-[0_2px_8px_rgb(25_31_40/0.12)]"
                  : "border border-line bg-white text-ink-sub hover:border-grid hover:text-ink"
              }`}
            >
              <span aria-hidden className={`flex size-4 items-center justify-center rounded-[5px] border text-[11px] leading-none ${active ? "border-white" : "border-grid"}`}>
                ✓
              </span>
              {label}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {sortControl}
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          title="Ctrl+Z"
          aria-label="되돌리기"
          className="flex h-11 items-center gap-1.5 rounded-[12px] px-3 text-[16px] font-medium text-ink-sub transition-colors hover:bg-white hover:text-ink disabled:pointer-events-none disabled:opacity-40"
        >
          <HistoryIcon />
          <span className="hidden min-[1440px]:inline">되돌리기</span>
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          title="Ctrl+Y"
          aria-label="다시 실행"
          className="flex h-11 items-center gap-1.5 rounded-[12px] px-3 text-[16px] font-medium text-ink-sub transition-colors hover:bg-white hover:text-ink disabled:pointer-events-none disabled:opacity-40"
        >
          <HistoryIcon redo />
          <span className="hidden min-[1440px]:inline">다시 실행</span>
        </button>
        <button
          type="button"
          onClick={onClearAll}
          title="모든 칸을 비워 처음(텅 빈) 상태로 돌려요"
          className="flex h-11 items-center gap-1.5 rounded-[12px] border border-line bg-white px-3 text-[16px] font-bold text-ink-sub transition-colors hover:border-danger hover:text-danger"
        >
          전체 비우기
        </button>
        <span aria-hidden className="mx-1 h-6 w-px bg-line" />
        <ScheduleToggle checked={checkOnly} onChange={onCheckOnlyChange} label="확인 필요한 칸만 보기" />
      </div>
    </div>
  );
}
