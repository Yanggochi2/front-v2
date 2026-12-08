"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { movePeriod, scheduleHref } from "@/lib/schedulePeriod";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ScheduleButton from "@/components/ui/ScheduleButton";
import ScheduleChip from "@/components/ui/ScheduleChip";
import ScheduleSegmented from "@/components/ui/ScheduleSegmented";
import { ACKNOWLEDGEABLE_HARD_RULES } from "@/constants/schedule.constants";
import { useGenerationStart } from "@/hooks/useGenerationStart";
import { regenNoticeText, setRegenNotice, useRegenNotice } from "@/hooks/useRegenNotice";
import { setStaffingNotice, useStaffingNotice } from "@/hooks/useStaffingNotice";
import { type CellPos, useScheduleEditor } from "@/hooks/useScheduleEditor";
import { compareNurses } from "@/lib/nurseSort";
import type { EditableDutyCode, ScheduleIssue, ScheduleRowSort, ScheduleSheetData, ScheduleView } from "@/types/schedule.type";
import type { ScheduleStatus } from "@/types/scheduleApi.type";
import ForcedOffBar from "./ForcedOffBar";
import DailyStaffingButton from "./DailyStaffingButton";
import GenerationOverlay from "./GenerationOverlay";
import PartialRegenBar from "./PartialRegenBar";
import ScheduleBottomBar from "./ScheduleBottomBar";
import StaffingNoticeBar from "./StaffingNoticeBar";
import StaffingShortageDialog from "./StaffingShortageDialog";
import OffConversionDialog from "./OffConversionDialog";
import ScheduleOffReview from "./ScheduleOffReview";
import ScheduleCellPopover from "./ScheduleCellPopover";
import ScheduleConfirmDialog from "./ScheduleConfirmDialog";
import ScheduleGrid, { monthlyOffDates, type CellRange } from "./ScheduleGrid";
import OffReviewDialog from "./OffReviewDialog";
import ScheduleHeadcount from "./ScheduleHeadcount";
import ScheduleFileMenu from "./ScheduleFileMenu";
import RangeBar from "./RangeBar";
import ScheduleImportButton from "./ScheduleImportButton";
import ScheduleIssues from "./ScheduleIssues";
import ScheduleLegend from "./ScheduleLegend";
import ScheduleShareButtons from "./ScheduleShareButtons";
import ScheduleShareLink from "./ScheduleShareLink";
import ScheduleToolbar, { type PickMode } from "./ScheduleToolbar";

type Popover = { row: number; col: number; top: number; left: number; above: boolean };

// 근무 버튼 6개(D·E·N·OFF·연차·교육)가 한 줄에 들어가는 너비
const POPOVER_WIDTH = 470;
const POPOVER_HEIGHT = 196;
// 위반 메시지 한 줄당 늘어나는 팝오버 높이 (위/아래 배치 계산용)
const POPOVER_PROBLEM_LINE = 26;

// 고르는 창이 열려 있을 때 누르면 바로 그 근무로 바꾸는 키. 한글 입력 상태여도 같은 자리 키로 받는다.
const KEY_DUTY: Record<string, EditableDutyCode> = { KeyD: "D", KeyE: "E", KeyN: "N", KeyO: "O" };

// 다른 주의 위반으로 옮길 때 주소에 싣는 값 (옮긴 뒤 그 칸이나 그날을 다시 찾는다)
const FOCUS_DATE = "focusDate";
const FOCUS_NURSE = "focusNurse";

// 칸 바꾸기(브러시) 중 안내. 받침에 따라 조사가 달라 근무마다 적는다.
const BRUSH_HINT: Record<EditableDutyCode, string> = {
  D: "누르는 칸마다 D 데이로 바뀌어요",
  E: "누르는 칸마다 E 이브닝으로 바뀌어요",
  N: "누르는 칸마다 N 나이트로 바뀌어요",
  O: "누르는 칸마다 OFF 휴무로 바뀌어요",
  AL: "누르는 칸마다 연차로 바뀌어요",
  ED: "누르는 칸마다 교육으로 바뀌어요",
};

const NAV_BTN =
  "flex size-11 items-center justify-center rounded-full border border-line bg-white text-[22px] font-bold text-ink-sub shadow-[0_1px_2px_rgb(25_31_40/0.05)] transition-colors hover:border-grid hover:bg-canvas hover:text-ink print:hidden";

// 제목 옆 근무표 상태 표시 (수간호사 화면)
const STATUS_CHIP: Record<ScheduleStatus, { label: string; tone: "gray" | "brand" }> = {
  DRAFT: { label: "작성 중", tone: "gray" },
  GENERATING: { label: "자동 생성 중", tone: "brand" },
  CONFIRMED: { label: "확정", tone: "brand" },
  ARCHIVED: { label: "지난 근무표", tone: "gray" },
};

// 고칠 수 없는 근무표일 때 도구 줄에 보여 줄 안내 (근무표 상태로 편집 가능 여부를 정한다, AGENTS.md 6.2)
const READONLY_NOTE: Partial<Record<ScheduleStatus, string>> = {
  CONFIRMED: "확정된 근무표예요. 고치려면 확정을 취소해 주세요",
  GENERATING: "자동 생성 중에는 고칠 수 없어요",
  ARCHIVED: "지난 근무표는 고칠 수 없어요",
};
const OFFLINE_NOTE = "서버에 연결되면 고칠 수 있어요";

// 사유 입력칸에서 누른 Esc는 칸 고르기 모드를 끄지 않는다.
function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}

// 로그인한 수간호사의 근무표 화면. 간호사는 공유 링크로 확정본만 본다 (10/26 계약).
export default function ScheduleSheet({ sheet }: { sheet: ScheduleSheetData }) {
  const router = useRouter();
  const editor = useScheduleEditor(sheet);
  const { rows, setDuty } = editor;
  const [offDetailsKey, setOffDetailsKey] = useState<string | null>(null);
  const offDetails = rows.find((row) => row.nurseKey === offDetailsKey);
  const [brush, setBrush] = useState<EditableDutyCode | null>(null);
  // 칸 고르기 모드(강제 OFF 지정 · 골라서 다시 짜기)와 고른 칸 ("행 index:열" → 위치). 칸 바꾸기(브러시)와 동시에 켜지지 않는다.
  const [pickMode, setPickMode] = useState<PickMode | null>(null);
  // 끌어서 고르는 중이면 그 방향(고르기/풀기). 마우스를 떼면 null
  const dragRef = useRef<"add" | "remove" | null>(null);
  // 끌기를 시작한 칸과, 끌기 전에 골라 둔 칸. 끄는 동안 시작 칸~지금 칸의 사각형을 이 위에 더하거나 뺀다
  const pickAnchorRef = useRef<CellPos | null>(null);
  const pickBaseRef = useRef<Map<string, CellPos>>(new Map());
  // 방금 마우스로 누른 칸은 pointerdown에서 이미 처리했으니 뒤따르는 click을 건너뛴다 (키보드로 누르면 click만 온다)
  const pointerPickedRef = useRef(false);
  const [picked, setPicked] = useState<Map<string, CellPos>>(new Map());
  const [forceBusy, setForceBusy] = useState(false);
  const [forceNotice, setForceNotice] = useState<string | null>(null);
  const [checkOnly, setCheckOnly] = useState(false);
  const [sort, setSort] = useState<ScheduleRowSort>(sheet.defaultSort);
  const [popover, setPopover] = useState<Popover | null>(null);
  // 평소 끌어서 고른 직사각형 범위 (화면에 보이는 순서 기준). 끌기를 시작한 칸은 anchor, 끌었는지는 dragged
  // 줄 순서·보이는 줄이 바뀌면(정렬·필터) 화면 순서 기준인 범위가 엉뚱한 칸을 가리키므로, 고른 때의 상태(key)와 달라지면 없는 것으로 본다.
  const [rangeState, setRangeState] = useState<{ range: CellRange; key: string } | null>(null);
  const rangeAnchorRef = useRef<{ row: number; col: number } | null>(null);
  const rangeDraggedRef = useRef(false);
  // 위반 목록에서 고른 날(열). 다음에 아무 데나 누르거나 Esc를 누르면 지운다.
  const [spotCol, setSpotCol] = useState<number | null>(null);
  const [showEmptyGuide, setShowEmptyGuide] = useState(sheet.unassigned);
  // 빈 근무표 안내 카드 자리. 하단 인원 행(D/E/N 인원)을 가리지 않게 둔다.
  // 표 아래에 빈 자리가 넉넉하면(간호사가 적은 병동) 그 가운데에 큰 카드로, 아니면 표 머리 바로 아래에 낮은 가로 카드로.
  // null이면 아직 재지 않은 것 (처음 그릴 때 한 번)
  const gridAreaRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const guideBigHeight = useRef(0);
  const [guide, setGuide] = useState<{ top: number; compact: boolean } | null>(null);
  const generation = useGenerationStart();
  const api = sheet.api;
  const editable = api.editable;
  const hint = !editable
    ? undefined
    : pickMode
      ? undefined
      : brush
      ? `${BRUSH_HINT[brush]}. Esc를 누르면 멈춰요`
      : "칸을 누르면 근무를 고를 수 있어요. 끌면 여러 칸을 한 번에 고를 수 있어요";
  const names = useMemo(() => new Map(rows.map((r) => [r.nurseKey, r.name])), [rows]);
  // 골라서 다시 짜기 결과 안내. 다음에 아무 데나 누르면 지운다.
  const regenNotice = useRegenNotice(api.scheduleId);
  // 자동 생성 직후 인원 적정성 알림. 닫을 때까지 남는다
  const staffingNotice = useStaffingNotice(api.scheduleId, api.version);
  const reviewGeneratedOffs = useStaffingNotice(api.scheduleId, api.version, true);
  useEffect(() => {
    if (!regenNotice) return;
    const clear = () => setRegenNotice(null);
    window.addEventListener("pointerdown", clear);
    return () => window.removeEventListener("pointerdown", clear);
  }, [regenNotice]);

  const closePopover = useCallback(() => setPopover(null), []);

  function pick(code: EditableDutyCode | null) {
    if (!popover) return;
    setDuty(popover.row, popover.col, code);
    closePopover();
  }
  // 키 입력 처리는 창이 열릴 때 한 번 붙이므로, 최신 pick을 ref로 넘긴다.
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });

  useEffect(() => {
    if (!popover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closePopover();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const code = e.code === "Delete" ? null : KEY_DUTY[e.code];
      if (code === undefined) return;
      e.preventDefault();
      pickRef.current(code);
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[role="dialog"], table button')) closePopover();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", closePopover);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", closePopover);
    };
  }, [popover, closePopover]);

  // 칸 바꾸기(브러시)는 Esc로 멈춘다. 고르는 창이 열려 있으면 창부터 닫는다.
  useEffect(() => {
    if (!brush || popover) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setBrush(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [brush, popover]);

  useEffect(() => {
    if (spotCol === null) return;
    const clear = () => setSpotCol(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && clear();
    window.addEventListener("pointerdown", clear);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", clear);
      window.removeEventListener("keydown", onKey);
    };
  }, [spotCol]);

  function openPopover(row: number, col: number, el: HTMLElement) {
    // 화면 비율(zoom)이 걸려 있어도 위치가 맞도록, 화면 기준 좌표를 비율로 나눠 쓴다.
    const rect = el.getBoundingClientRect();
    const f = el.offsetWidth ? rect.width / el.offsetWidth : 1;
    const height = POPOVER_HEIGHT + (rows[row].cells[col].violations?.length ?? 0) * POPOVER_PROBLEM_LINE;
    const above = rect.bottom + (8 + height) * f > window.innerHeight;
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - (POPOVER_WIDTH * f) / 2, window.innerWidth - (POPOVER_WIDTH + 8) * f));
    setPopover({ row, col, left: left / f, above, top: (above ? rect.top - 8 * f : rect.bottom + 8 * f) / f });
  }

  function changeBrush(code: EditableDutyCode | null) {
    setBrush(code);
    if (code) stopPick();
  }

  // 모드를 바꾸면 고른 칸을 비운다 (모드마다 고를 수 있는 칸이 다르다)
  function changePickMode(mode: PickMode | null) {
    if (!mode) return stopPick();
    setBrush(null);
    closePopover();
    setForceNotice(null);
    generation.setError(null);
    setPicked(new Map());
    setPickMode(mode);
  }

  function stopPick() {
    setPickMode(null);
    setPicked(new Map());
    setForceNotice(null);
    generation.setError(null);
  }

  // 강제 OFF: 이미 OFF인 칸은 바꿀 게 없어 고르지 않는다.
  // 골라서 다시 짜기: 연차·교육은 자동 생성이 항상 남기므로 고르지 않는다.
  function canPick(row: number, col: number) {
    const { duty, editable: cellEditable } = rows[row].cells[col];
    // 소속 기간 밖처럼 고칠 수 없는 칸은 끌고 지나가도 고르지 않는다
    if (cellEditable === false) return false;
    return pickMode === "off" ? duty !== "O" : duty !== "AL" && duty !== "ED";
  }

  // on을 주면 그 상태로 맞추고(끌어서 고르기), 안 주면 뒤집는다.
  function setPick(row: number, col: number, on?: boolean) {
    if (!canPick(row, col)) return;
    const key = `${row}:${col}`;
    setForceNotice(null);
    generation.setError(null);
    setPicked((prev) => {
      const has = prev.has(key);
      if (on === has) return prev;
      const next = new Map(prev);
      if (has) next.delete(key);
      else next.set(key, { row, col });
      return next;
    });
  }

  // 시작 칸과 끝 칸을 모서리로 하는 사각형 안의 칸 (사선으로 끌어도 빠짐없이). 화면에 보이는 줄 순서 기준.
  function rectCells(a: CellPos, b: CellPos): CellPos[] {
    const order = gridRows.map((g) => g.index);
    const ia = order.indexOf(a.row);
    const ib = order.indexOf(b.row);
    if (ia < 0 || ib < 0) return [];
    const out: CellPos[] = [];
    for (let i = Math.min(ia, ib); i <= Math.max(ia, ib); i++) {
      for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) out.push({ row: order[i], col: c });
    }
    return out;
  }

  // 칸에서 마우스를 누르면 그 칸을 뒤집고, 누른 채 끌면 시작 칸~지금 칸의 사각형을 같은 방향으로 맞춘다
  // (11/16 미팅 "드래그 선택", 11/30 미팅 "사선 방향 사각형"). 끌기 전에 골라 둔 칸은 그대로 둔다.
  function handleCellPointer(row: number, col: number, phase: "down" | "enter") {
    if (!pickMode) return;
    if (phase === "down") {
      pointerPickedRef.current = true;
      pickAnchorRef.current = { row, col };
      pickBaseRef.current = new Map(picked);
      // 고를 수 없는 칸(이미 OFF 등)에서 끌기 시작해도 지나가는 칸은 고른다
      const on = !canPick(row, col) || !picked.has(`${row}:${col}`);
      dragRef.current = on ? "add" : "remove";
      setPick(row, col, on);
      return;
    }
    const anchor = pickAnchorRef.current;
    if (!anchor || !dragRef.current) return;
    const next = new Map(pickBaseRef.current);
    for (const c of rectCells(anchor, { row, col })) {
      if (!canPick(c.row, c.col)) continue;
      if (dragRef.current === "add") next.set(`${c.row}:${c.col}`, c);
      else next.delete(`${c.row}:${c.col}`);
    }
    setForceNotice(null);
    generation.setError(null);
    setPicked(next);
  }

  useEffect(() => {
    if (!pickMode) return;
    const onUp = () => {
      dragRef.current = null;
      pickAnchorRef.current = null;
      // 같은 칸에서 뗐으면 바로 뒤에 click이 온다. 그 click까지만 건너뛰도록 한 박자 뒤에 푼다.
      setTimeout(() => (pointerPickedRef.current = false), 0);
    };
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [pickMode]);

  function submitPartialRegen() {
    if (editor.saving) return;
    const cells = [...picked.values()].map(({ row, col }) => ({ nurseId: rows[row].nurseKey, date: api.dates[col] }));
    void generation.startCells(sheet.yearMonth, api.scheduleId, cells);
  }

  async function submitForceOff(reason: string) {
    const cells = [...picked.values()];
    setForceBusy(true);
    const ok = await editor.forceOff(cells, reason);
    setForceBusy(false);
    if (ok) {
      setPicked(new Map());
      setForceNotice(`${cells.length}칸을 OFF로 지정했어요. 인원 부족 같은 문제가 생겼다면 위반 목록에서 볼 수 있어요`);
    }
    return ok;
  }

  // 칸 고르기 중에는 Esc로 그만둔다. 다시 짜는 중에는 그대로 둔다.
  const pickBusy = forceBusy || generation.loading;
  useEffect(() => {
    if (!pickMode || pickBusy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isTypingTarget(e.target)) return;
      setPickMode(null);
      setPicked(new Map());
      setForceNotice(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickMode, pickBusy]);

  function handleCellClick(row: number, col: number, el: HTMLElement) {
    // 끌어서 범위를 고른 직후의 click은 고르는 창을 열지 않는다
    if (rangeDraggedRef.current) return;
    if (pickMode) {
      if (pointerPickedRef.current) pointerPickedRef.current = false;
      else if (!pickBusy) setPick(row, col);
      return;
    }
    if (brush) {
      setDuty(row, col, brush);
      closePopover();
      return;
    }
    openPopover(row, col, el);
  }

  // 위반 목록에서 고른 항목을 시트에서 찾아 준다. 간호사 위반은 그 칸의 고르는 창을 열고,
  // 병동 위반(인원 부족 등)은 그날 열을 짚는다. 주간 보기에서 다른 주의 날이면 그 주로 옮긴다.
  function focusIssue(issue: ScheduleIssue) {
    if (!issue.date) return;
    const col = api.dates.indexOf(issue.date);
    if (col < 0) {
      // 옮긴 주에서 다시 찾을 수 있게 날짜와 간호사를 주소에 실어 보낸다 (아래 첫 렌더 효과에서 읽고 지운다)
      const q = new URLSearchParams({ [FOCUS_DATE]: issue.date });
      if (issue.nurseKey) q.set(FOCUS_NURSE, issue.nurseKey);
      router.push(`${scheduleHref("week", { yearMonth: sheet.yearMonth, week: Math.ceil(Number(issue.date.slice(8)) / 7) })}&${q}`);
      return;
    }
    const row = issue.nurseKey ? rows.findIndex((r) => r.nurseKey === issue.nurseKey) : -1;
    const el = row >= 0 && rows[row].cells[col].editable !== false ? document.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`) : null;
    if (!el || !editable) {
      setSpotCol(col);
      return;
    }
    closePopover();
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    // 시트가 스크롤되면 고르는 창이 닫히므로 스크롤이 끝난 다음 프레임에 연다.
    requestAnimationFrame(() => requestAnimationFrame(() => openPopover(row, col, el)));
  }
  const focusIssueRef = useRef(focusIssue);
  useEffect(() => {
    focusIssueRef.current = focusIssue;
  });

  // 다른 주의 위반을 골라 이 주로 옮겨 왔으면, 그 칸이나 그날을 이어서 찾아 준다.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const date = q.get(FOCUS_DATE);
    if (!date) return;
    const nurseKey = q.get(FOCUS_NURSE);
    q.delete(FOCUS_DATE);
    q.delete(FOCUS_NURSE);
    // state를 null로 넘겨야 Next 라우터도 바뀐 주소를 알아서, 나중에 router.refresh()가 focus 값을 되살리지 않는다.
    window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
    // 주소에서 값을 지운 뒤라 개발 모드처럼 효과가 두 번 돌아도 한 번만 찾는다. 그래서 정리 함수로 취소하지 않는다.
    requestAnimationFrame(() => focusIssueRef.current({ id: "", date, nurseKey, message: "" }));
  }, []);

  const gridRows = useMemo(() => {
    const all = rows.map((row, index) => ({ row, index }));
    // 숙련 그룹 묶음(서버 순서대로 붙어 있음)은 유지하고 묶음 안에서만 정렬한다.
    const groupOrder = [...new Set(rows.map((r) => r.group))];
    all.sort(
      (a, b) =>
        groupOrder.indexOf(a.row.group) - groupOrder.indexOf(b.row.group) ||
        compareNurses(sort, a.row, b.row),
    );
    return checkOnly ? all.filter(({ row }) => row.needsCheck || row.cells.some((c) => c.flag)) : all;
  }, [rows, checkOnly, sort]);

  // 평소(브러시·칸 고르기 꺼짐)에 칸에서 끌면 시작 칸~끝 칸의 직사각형을 고른다 (사선 포함, 11/23 미팅).
  // 끌지 않고 누르기만 하면 지금처럼 그 칸의 고르는 창이 열린다.
  const rangeActive = editable && !brush && !pickMode;
  const rangeKey = `${checkOnly}|${sort}|${rangeActive}`;
  const range = rangeState?.key === rangeKey ? rangeState.range : null;
  const setRange = (r: CellRange | null) => setRangeState(r ? { range: r, key: rangeKey } : null);
  function handleRangePointer(row: number, col: number, phase: "down" | "enter") {
    if (phase === "down") {
      rangeAnchorRef.current = { row, col };
      rangeDraggedRef.current = false;
      setRange(null);
      return;
    }
    const a = rangeAnchorRef.current;
    if (!a || (!rangeDraggedRef.current && a.row === row && a.col === col)) return;
    rangeDraggedRef.current = true;
    closePopover();
    setRange({ r1: Math.min(a.row, row), r2: Math.max(a.row, row), c1: Math.min(a.col, col), c2: Math.max(a.col, col) });
  }
  // 고른 범위 안에서 고칠 수 있는 칸 (소속 기간 밖처럼 못 고치는 칸은 뺀다)
  const rangeCells = useMemo<CellPos[]>(
    () =>
      range
        ? gridRows.slice(range.r1, range.r2 + 1).flatMap(({ row, index }) =>
            row.cells.flatMap((c, col) => (col >= range.c1 && col <= range.c2 && c.editable !== false ? [{ row: index, col }] : [])),
          )
        : [],
    [range, gridRows],
  );
  // 키 입력 처리는 한 번만 붙이므로, 지금 범위를 지우는 함수를 ref로 넘긴다 (지울 범위가 없으면 null).
  const clearRangeRef = useRef<(() => void) | null>(null);
  function applyRange(duty: EditableDutyCode | null) {
    editor.setDuties(rangeCells, duty);
    setRange(null);
  }
  useEffect(() => {
    if (!rangeActive) return;
    const onUp = () => {
      rangeAnchorRef.current = null;
      // 끌었다면 바로 뒤따르는 click(칸의 고르는 창 열기)만 건너뛰도록 한 박자 뒤에 푼다.
      setTimeout(() => (rangeDraggedRef.current = false), 0);
    };
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.key === "Escape") setRangeState(null);
      // 범위를 고른 채 Backspace·Delete를 누르면 고른 칸을 모두 지운다. 뒤에 다른 창이 떠 있거나 생성 중이면 건드리지 않는다.
      else if ((e.key === "Backspace" || e.key === "Delete") && !e.ctrlKey && !e.metaKey && !e.altKey && clearRangeRef.current) {
        e.preventDefault();
        clearRangeRef.current();
      }
    };
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
  }, [rangeActive]);

  // 전체 비우기(11/23 미팅 "태초 상태로"): 고칠 수 있는 칸을 모두 미배정으로 돌린다. 확인을 거치고, 되돌리기 한 번에 복구된다.
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const clearAllCells = useMemo<CellPos[]>(
    () => rows.flatMap((r, row) => r.cells.flatMap((c, col) => (c.duty !== null && c.editable !== false ? [{ row, col }] : []))),
    [rows],
  );
  function confirmClearAll() {
    editor.setDuties(clearAllCells, null);
    setClearAllOpen(false);
  }
  useEffect(() => {
    clearRangeRef.current = range && rangeCells.length > 0 && !clearAllOpen && !generation.loading ? () => applyRange(null) : null;
  });

  // 표 높이와 영역 높이가 바뀔 때마다(창 크기, 보기 전환, 행 수) 카드 자리를 다시 정한다. ResizeObserver는 붙이자마자 한 번 부른다.
  useEffect(() => {
    if (!showEmptyGuide) return;
    const area = gridAreaRef.current;
    const table = area?.querySelector("table");
    if (!area || !table) return;
    const observer = new ResizeObserver(() => {
      const card = guideRef.current;
      if (!card) return;
      // 큰 카드 높이는 큰 카드로 그려져 있을 때만 잰다 (처음에는 항상 큰 카드다)
      if (card.dataset.compact !== "true") guideBigHeight.current = card.offsetHeight;
      const free = area.clientHeight - table.offsetHeight;
      setGuide(
        free >= guideBigHeight.current + 32
          ? { top: table.offsetHeight + (free - guideBigHeight.current) / 2, compact: false }
          : { top: (table.tHead?.offsetHeight ?? 48) + 12, compact: true },
      );
    });
    observer.observe(area);
    observer.observe(table);
    return () => observer.disconnect();
  }, [showEmptyGuide]);

  const isMonth = sheet.view === "month";
  const period = { yearMonth: sheet.yearMonth, week: sheet.activeWeek };
  const prevHref = scheduleHref(sheet.view, movePeriod(period, sheet.view, -1));
  const nextHref = scheduleHref(sheet.view, movePeriod(period, sheet.view, 1));
  const viewOptions: { value: ScheduleView; label: string; href: string }[] = [
    { value: "week", label: "주간", href: scheduleHref("week", period) },
    { value: "month", label: "월간", href: scheduleHref("month", period) },
  ];
  const weekOptions = Array.from({ length: sheet.weekCount }, (_, i) => ({
    value: String(i + 1),
    label: `${i + 1}주`,
    href: scheduleHref("week", { yearMonth: sheet.yearMonth, week: i + 1 }),
  }));

  return (
    <>
      {/* 24인치(1920×1080) 브라우저 창에서 월간 근무표가 스크롤 없이 한 화면에 들어오도록 머리 2줄 + 시트 + 범례 1줄로 둔다.
          인쇄는 A4 가로 한 장에 30명·하단 인원 행·범례가 함께 들어가도록 86%로 줄인다. */}
      <div className="flex min-h-0 w-full flex-1 flex-col print:[zoom:0.86]">
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 rounded-[24px] border border-line bg-white px-5 pt-3.5 pb-3 shadow-card print:border-0 print:p-0 print:shadow-none">
          {/* 1줄: 기간 이동 · 상태 · 보기 전환 / 공유 · 확정 */}
          <div className="flex min-h-12 flex-wrap items-center gap-x-2.5 gap-y-2">
            <div className="flex items-center gap-1.5">
              <Link href={prevHref} aria-label="이전" className={NAV_BTN}>
                ‹
              </Link>
              <h2 className="px-1 text-center text-[28px] leading-normal font-bold tracking-[-0.02em] whitespace-nowrap text-ink">{sheet.title}</h2>
              <Link href={nextHref} aria-label="다음" className={NAV_BTN}>
                ›
              </Link>
            </div>
            <span className="print:hidden">
              <ScheduleChip tone={STATUS_CHIP[api.status].tone}>{STATUS_CHIP[api.status].label}</ScheduleChip>
            </span>
            <ScheduleHeadcount rows={rows} />
            <span aria-hidden className="h-7 w-px bg-line print:hidden" />
            <div className="flex items-center gap-2 print:hidden">
              <ScheduleSegmented
                options={viewOptions}
                value={isMonth ? "month" : "week"}
                ariaLabel="보기 전환"
                itemClassName="w-16"
              />
              {isMonth ? null : (
                <ScheduleSegmented options={weekOptions} value={String(sheet.activeWeek)} ariaLabel="주 선택" itemClassName="w-14" />
              )}
            </div>
            <div className="ml-auto flex items-center gap-2 print:hidden">
              {editable ? <DailyStaffingButton scheduleId={api.scheduleId} yearMonth={sheet.yearMonth}
                disabled={editor.saving} onSaved={editor.applyCoverage} /> : null}
              <ScheduleFileMenu>
                {editable ? (
                  <ScheduleImportButton
                    scheduleId={api.scheduleId}
                    monthLabel={`${Number(sheet.yearMonth.slice(5))}월`}
                    nurses={rows.map((r) => ({ id: r.nurseKey, name: r.name }))}
                    disabled={editor.saving}
                  />
                ) : null}
                <ScheduleShareButtons scheduleId={api.scheduleId} yearMonth={sheet.yearMonth} canExport stacked />
                <ScheduleShareLink scheduleId={api.scheduleId} shareable={api.status === "CONFIRMED" || api.status === "ARCHIVED"} />
              </ScheduleFileMenu>
              {api.status === "DRAFT" && editor.issues.length > 0 ? (
                <ScheduleIssues issues={editor.issues} names={names} onPick={focusIssue} />
              ) : null}
              <ScheduleBottomBar
                scheduleId={api.scheduleId}
                yearMonth={sheet.yearMonth}
                status={api.status}
                saving={editor.saving}
                hardViolationCount={editor.issues.filter((issue) => !ACKNOWLEDGEABLE_HARD_RULES.includes(issue.ruleCode ?? "")).length}
                // 간호사가 없는 위반 = 그날 인원 부족 같은 병동 위반
                staffShortage={editor.issues.some((i) => !i.nurseKey)}
                keepEnteredDefault={api.hasEnteredCells || rows.some((row) => row.cells.some((cell) => cell.duty !== null))}
              />
            </div>
          </div>
          {/* 2줄: 칸 고치기 도구. 고칠 수 없는 근무표면 그 이유와 정렬만 */}
          <div className="rounded-[18px] bg-canvas px-2.5 py-1.5 ring-1 ring-line ring-inset print:hidden">
            <ScheduleToolbar
              editable={editable}
              readOnlyNote={READONLY_NOTE[api.status] ?? OFFLINE_NOTE}
              brush={brush}
              onBrushChange={changeBrush}
              pickMode={pickMode}
              onPickModeChange={pickBusy ? () => {} : changePickMode}
              onClearAll={() => setClearAllOpen(true)}
              clearAllDisabled={clearAllCells.length === 0 || pickBusy}
              canUndo={editor.canUndo}
              onUndo={editor.undo}
              canRedo={editor.canRedo}
              onRedo={editor.redo}
              checkOnly={checkOnly}
              onCheckOnlyChange={setCheckOnly}
              sort={sort}
              onSortChange={setSort}
            />
          </div>
          {editor.saving ? <p role="status" className="text-sm text-ink-sub print:hidden">근무표 저장 중…</p> : null}
          {editor.saveError ? (
            <p role="alert" className="text-[16px] font-bold text-danger">
              {editor.saveError}
            </p>
          ) : null}
          {staffingNotice && editor.staffingMismatchDays !== null ? (
            <StaffingNoticeBar
              mismatchDays={editor.staffingMismatchDays}
              onClose={() => setStaffingNotice(null)}
            />
          ) : null}
          {editable && editor.offReview.groups.length > 0 ? (
            <ScheduleOffReview scheduleId={api.scheduleId} yearMonth={sheet.yearMonth} review={editor.offReview}
              autoOpen={reviewGeneratedOffs} disabled={editor.saving || generation.loading} />
          ) : null}
          <div ref={gridAreaRef} className="relative min-h-0 flex-1 print:flex-none">
            <ScheduleGrid
              view={sheet.view}
              days={sheet.days}
              rows={gridRows}
              coverage={editor.coverage}
              // 고르는 창이 열려 있으면 지금 바꾸는 칸을 버건디 테두리로 표시한다
              selected={popover ? { row: popover.row, col: popover.col } : sheet.selectedCell}
              spotCol={spotCol}
              painting={!!brush}
              picked={pickMode ? new Set(picked.keys()) : undefined}
              onCellPointer={editable && pickMode && !pickBusy ? handleCellPointer : undefined}
              range={range}
              onRangePointer={rangeActive ? handleRangePointer : undefined}
              onCellClick={editable ? handleCellClick : undefined}
              onOffDetails={setOffDetailsKey}
              onScroll={closePopover}
            />
            {checkOnly && gridRows.length === 0 ? (
              <p className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 rounded-full bg-canvas px-5 py-2.5 text-[17px] font-bold text-ink-sub ring-1 ring-line ring-inset">
                확인이 필요한 칸이 없어요
              </p>
            ) : null}
            {showEmptyGuide ? (
              <div
                ref={guideRef}
                data-compact={guide?.compact || undefined}
                style={guide ? { top: guide.top } : undefined}
                className={`absolute left-1/2 flex -translate-x-1/2 rounded-[24px] border border-line bg-white shadow-pop print:hidden ${guide ? "" : "top-1/3"} ${
                  guide?.compact
                    ? "w-[min(760px,calc(100%-2rem))] items-center gap-4 px-5 py-4 text-left"
                    : "w-[min(432px,calc(100%-2rem))] flex-col items-center gap-3 p-6 text-center"
                }`}
              >
                {guide?.compact ? null : (
                  <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-primary-soft text-[26px] font-bold text-primary ring-8 ring-primary-soft/40">＋</span>
                )}
                <div className={guide?.compact ? "flex min-w-0 flex-1 flex-col gap-1" : "contents"}>
                  <p className={`font-bold text-ink ${guide?.compact ? "text-[19px]" : "text-[22px]"}`}>아직 비어 있어요</p>
                  <p className={`font-medium text-ink-sub ${guide?.compact ? "text-[15px]" : "text-[16px]"}`}>
                    칸을 눌러 근무를 넣거나, 자동 생성으로 한 번에 채워요. 이미 짜 둔 근무표는 위의 ‘엑셀에서 가져오기’로 넣을 수 있어요.
                  </p>
                  {generation.error ? (
                    <p role="alert" className="text-[16px] font-bold text-danger">
                      {generation.error}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 gap-2">
                  <ScheduleButton
                    variant="brand"
                    size="sm"
                    onClick={() => generation.start(sheet.yearMonth)}
                    disabled={generation.loading || editor.saving}
                  >
                    {generation.loading ? "만드는 중…" : "자동 생성"}
                  </ScheduleButton>
                  <ScheduleButton variant="neutral" size="sm" onClick={() => setShowEmptyGuide(false)}>
                    직접 채우기
                  </ScheduleButton>
                </div>
              </div>
            ) : null}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-1">
            {pickMode === "off" ? (
              <div className="min-w-0 flex-1">
                <ForcedOffBar
                  count={picked.size}
                  busy={forceBusy}
                  notice={forceNotice}
                  onSubmit={submitForceOff}
                  onClear={() => setPicked(new Map())}
                  onClose={stopPick}
                />
              </div>
            ) : null}
            {pickMode === "regen" ? (
              <div className="min-w-0 flex-1">
                <PartialRegenBar
                  count={picked.size}
                  busy={generation.loading}
                  error={generation.error}
                  onSubmit={submitPartialRegen}
                  onClear={() => setPicked(new Map())}
                  onClose={stopPick}
                />
              </div>
            ) : null}
            {range && rangeActive ? (
              <div className="min-w-[600px] flex-1">
                <RangeBar count={rangeCells.length} onApply={applyRange} onClose={() => setRange(null)} />
              </div>
            ) : null}
            {regenNotice && !pickMode ? (
              <p role="status" className="text-[16px] font-bold text-primary print:hidden">
                {regenNoticeText(regenNotice)}
              </p>
            ) : hint && !range ? (
              <p className={`text-[15px] print:hidden ${brush ? "font-bold text-primary" : "font-medium text-ink-mute"}`}>{hint}</p>
            ) : null}
            <div className="ml-auto">
              <ScheduleLegend
                isMonth={isMonth}
                canManage={editable}
                hasToday={sheet.days.some((d) => d.isToday)}
                hasCarry={isMonth && rows.some((r) => (r.offCarry ?? 0) > 0)}
                hasLocked={rows.some((r) => r.cells.some((c) => c.lockedNote))}
              />
            </div>
          </div>
        </section>
      </div>
      {clearAllOpen ? (
        <ScheduleConfirmDialog
          title="근무표를 비울까요?"
          description={`고칠 수 있는 ${clearAllCells.length}칸의 근무를 모두 지우고 빈 상태로 돌려요. 되돌리기(Ctrl+Z)로 한 번에 복구할 수 있어요.`}
          confirmLabel="비우기"
          busy={false}
          error={null}
          onConfirm={confirmClearAll}
          onClose={() => setClearAllOpen(false)}
        />
      ) : null}
      {offDetails?.offAffiliation && offDetails.offTarget !== undefined ? (
        <ScheduleConfirmDialog
          title={`${offDetails.name} OFF 산정 근거`}
          description="교대 간호사의 기본 OFF 목표는 이번 달 소속 일수에 비례해 계산합니다. 주간 고정 근무와 휴직에는 각자의 근무 기준을 적용합니다."
          busy={false}
          error={null}
          onClose={() => setOffDetailsKey(null)}
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-[14px] bg-canvas p-4 text-[16px] text-ink">
            <dt className="font-bold">소속 시작일</dt><dd>{offDetails.offAffiliation.start}</dd>
            {offDetails.offAffiliation.end ? (
              <><dt className="font-bold">소속 종료일</dt><dd>{offDetails.offAffiliation.end}</dd></>
            ) : null}
            <dt className="font-bold">이번 달 소속</dt><dd>{offDetails.offAffiliation.days}일 / {offDetails.offAffiliation.monthDays}일</dd>
            {offDetails.offAffiliation.wardTarget !== undefined ? (
              <><dt className="font-bold">병동 월 기준</dt><dd>{offDetails.offAffiliation.wardTarget}개</dd></>
            ) : null}
            <dt className="font-bold">이번 달 OFF 목표</dt><dd>{offDetails.offTarget}개</dd>
            <dt className="font-bold">월 사용 OFF</dt><dd>{monthlyOffDates(offDetails).length}개</dd>
            <dt className="font-bold">OFF 날짜</dt><dd>{monthlyOffDates(offDetails).map((d) => `${Number(d.slice(8))}일`).join(", ") || "없음"}</dd>
            {(offDetails.offCarry ?? 0) > 0 ? (
              <><dt className="font-bold">지난달 이월 OFF</dt><dd>{offDetails.offCarry}개</dd></>
            ) : null}
          </dl>
        </ScheduleConfirmDialog>
      ) : null}
      {editor.blockedOff ? (
        <OffReviewDialog key={editor.blockedOff.version} groups={editor.blockedOff.groups}
          scheduleId={api.scheduleId} yearMonth={sheet.yearMonth} busy={editor.saving} error={editor.saveError}
          requireAll onClose={editor.dismissBlockedOff}
          onConvert={(cells) => void editor.convertBlockedOff(cells).then((ok) => { if (ok) router.refresh(); })} />
      ) : null}
      {popover ? (
        <ScheduleCellPopover
          top={popover.top}
          left={popover.left}
          above={popover.above}
          title={`${rows[popover.row].name} · ${Number(sheet.yearMonth.slice(5))}월 ${sheet.days[popover.col].date}일 (${sheet.days[popover.col].weekday})`}
          current={rows[popover.row].cells[popover.col].duty}
          problems={rows[popover.row].cells[popover.col].violations}
          onPick={pick}
        />
      ) : null}
      <GenerationOverlay open={generation.loading} />
      {/* 빈 근무표의 자동 생성·골라서 다시 짜기가 인원 부족으로 막혔을 때 */}
      <StaffingShortageDialog
        shortage={generation.shortage}
        busy={generation.loading}
        error={generation.error}
        onAllow={() => void generation.allowShortage()}
        onClose={generation.dismissShortage}
      />
      <OffConversionDialog preview={generation.conversion} scheduleId={api.scheduleId} yearMonth={sheet.yearMonth}
        busy={generation.loading} error={generation.error}
        onConfirm={(cells) => void generation.approveConversion(cells)} onClose={generation.dismissShortage} />
    </>
  );
}
