"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/apiClient";
import { applyViolationFlags, countStaffingMismatchDays, forceScheduleOffs, patchScheduleCells, toCoverageStatuses, toIssues } from "@/services/scheduleApi";
import type { ApiCellBulkPatchResult, ApiCellChange, ApiFixedCell, ApiOffReviewGroup, ApiSchedule } from "@/types/scheduleApi.type";
import type { CoverageStatus, DutyCode, EditableDutyCode, ScheduleRow, ScheduleSheetData } from "@/types/schedule.type";

type CellChange = { row: number; col: number; prev: DutyCode | null; next: DutyCode | null };
// 되돌리기 한 번 = 한 번에 바꾼 칸 묶음. 칸 하나 수정은 1칸, 강제 OFF는 고른 칸 전부가 한 묶음이다.
type HistoryItem = CellChange[];
export type CellPos = { row: number; col: number };

const SAVE_ERROR_MESSAGE: Record<string, string> = {
  VERSION_CONFLICT: "다른 곳에서 수정됐어요. 새로고침해 주세요",
  SCHEDULE_LOCKED: "다른 사람이 편집 중이에요",
  PROTECTED_CELL: "이 칸은 바꿀 수 없어요",
  INVALID_SCHEDULE_STATE: "작성 중인 근무표만 고칠 수 있어요. 새로고침해 주세요",
  EXCESS_OFF_CONFIRMATION: "월 OFF 한도를 넘었어요. 실제 연차인지 확인해 주세요",
};
const SAVE_ERROR_DEFAULT = "저장하지 못했어요. 잠시 후 다시 시도해 주세요";
const saveErrorOf = (e: unknown) => (e instanceof ApiError && SAVE_ERROR_MESSAGE[e.code]) || SAVE_ERROR_DEFAULT;

// 입력칸에서 누른 단축키는 가로채지 않는다.
function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
}

// 근무표 셀 편집 상태. 화면을 먼저 바꾸고 서버에 저장하며, 실패하면 되돌린다.
// 되돌리기/다시 실행은 클라이언트 메모리 스택이다 (AGENTS.md 6.2). 서버에는 바뀐 값을 일반 변경으로 보낸다.
export function useScheduleEditor(sheet: ScheduleSheetData) {
  const api = sheet.api;
  const [rows, setRows] = useState<ScheduleRow[]>(sheet.rows);
  const [coverage, setCoverage] = useState<CoverageStatus[] | null>(sheet.coverage);
  const [staffingMismatchDays, setStaffingMismatchDays] = useState(sheet.staffingMismatchDays);
  const [offReview, setOffReview] = useState({ version: api.version, groups: sheet.excessOffGroups });
  const [blockedOff, setBlockedOff] = useState<{ version: number; changes: ApiCellChange[]; groups: ApiOffReviewGroup[] } | null>(null);
  const [issues, setIssues] = useState(sheet.issues);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [future, setFuture] = useState<HistoryItem[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pendingWrites, setPendingWrites] = useState(0);
  const versionRef = useRef(api.version);
  // 빠르게 연속으로 고쳐도 baseVersion이 어긋나지 않게 저장을 한 줄로 세운다.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    if (pendingWrites === 0) return;
    const preventUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", preventUnload);
    return () => window.removeEventListener("beforeunload", preventUnload);
  }, [pendingWrites]);

  function writeCells(changes: CellChange[], pick: "prev" | "next") {
    const byRow = new Map<number, Map<number, DutyCode | null>>();
    for (const c of changes) byRow.set(c.row, (byRow.get(c.row) ?? new Map()).set(c.col, c[pick]));
    setRows((prev) =>
      prev.map((r, i) => {
        const cols = byRow.get(i);
        return cols ? { ...r, cells: r.cells.map((c, j) => (cols.has(j) ? { ...c, duty: cols.get(j)! } : c)) } : r;
      }),
    );
  }

  function applyCoverage(res: Pick<ApiSchedule, "version" | "coverage" | "excessOffGroups">) {
    if (res.version < versionRef.current) return;
    versionRef.current = res.version;
    setCoverage((prev) => (prev ? toCoverageStatuses(res.coverage, api.dates) : prev));
    setStaffingMismatchDays(countStaffingMismatchDays(res.coverage));
    if (res.excessOffGroups) setOffReview({ version: res.version, groups: res.excessOffGroups });
  }

  // 칸 수정과 강제 OFF 응답에는 변경 뒤의 위반도 들어 있다.
  function applyResult(res: ApiCellBulkPatchResult) {
    applyCoverage(res);
    setRows((prev) => applyViolationFlags(prev, api.dates, res.violations));
    setIssues(toIssues(res.violations));
    setSaveError(null);
  }

  // 요청을 저장 줄 맨 뒤에 세운다. 성공하면 true, 실패하면 안내 문구를 띄우고 false.
  function enqueue(send: (baseVersion: number) => Promise<ApiCellBulkPatchResult>, attempted?: ApiCellChange[]): Promise<boolean> {
    setPendingWrites((count) => count + 1);
    const job = queueRef.current.then(async () => {
      try {
        applyResult(await send(versionRef.current));
        return true;
      } catch (e) {
        if (attempted && e instanceof ApiError && e.code === "EXCESS_OFF_CONFIRMATION") {
          const details = e.details as { excessOffGroups?: ApiOffReviewGroup[] };
          if (details?.excessOffGroups?.length) setBlockedOff({
            version: versionRef.current, changes: attempted, groups: details.excessOffGroups,
          });
        }
        setSaveError(saveErrorOf(e));
        return false;
      } finally {
        setPendingWrites((count) => count - 1);
      }
    });
    queueRef.current = job;
    return job;
  }

  function save(changes: CellChange[], pick: "prev" | "next"): Promise<boolean> {
    const body = changes.map((c) => ({ nurseId: rows[c.row].nurseKey, date: api.dates[c.col], dutyCode: c[pick] }));
    return enqueue((baseVersion) => patchScheduleCells(api.scheduleId, { baseVersion, changes: body }), body);
  }

  async function convertBlockedOff(cells: ApiFixedCell[]): Promise<boolean> {
    if (!blockedOff) return false;
    const key = (c: ApiFixedCell) => `${c.nurseId}|${c.date}`;
    const corrected = new Map(blockedOff.changes.map((c) => [key(c), c]));
    for (const cell of cells) corrected.set(key(cell), { ...cell, dutyCode: "AL" });
    const ok = await enqueue(() => patchScheduleCells(api.scheduleId, {
      baseVersion: blockedOff.version, changes: [...corrected.values()],
    }));
    if (ok) setBlockedOff(null);
    return ok;
  }

  // 여러 칸을 한 번에 같은 근무로 바꾼다. duty가 null이면 지우기(미배정).
  // 고칠 수 없는 칸과 이미 같은 값인 칸은 건너뛴다. 되돌리기 한 번에 전부 돌아간다.
  function setDuties(cells: CellPos[], duty: EditableDutyCode | null) {
    if (!api.editable) return;
    const item: HistoryItem = cells
      .filter(({ row, col }) => rows[row].cells[col].editable !== false && rows[row].cells[col].duty !== duty)
      .map(({ row, col }) => ({ row, col, prev: rows[row].cells[col].duty, next: duty }));
    if (item.length === 0) return;
    setHistory((h) => [...h, item]);
    setFuture([]);
    writeCells(item, "next");
    void save(item, "next").then((ok) => {
      if (ok) return;
      writeCells(item, "prev");
      setHistory((h) => h.filter((x) => x !== item));
    });
  }

  function setDuty(row: number, col: number, duty: EditableDutyCode | null) {
    setDuties([{ row, col }], duty);
  }

  // 강제 OFF: 고른 칸을 한 번에 OFF로 바꾸고 월 한도를 검증한다.
  // 화면은 저장이 끝난 뒤에 바꾼다 (여러 칸이라 실패 시 깜빡이지 않게). 되돌리기 한 번에 전부 돌아간다.
  function forceOff(cells: CellPos[], reason: string): Promise<boolean> {
    if (!api.editable) return Promise.resolve(false);
    const item: HistoryItem = cells
      .map(({ row, col }) => ({ row, col, prev: rows[row].cells[col].duty, next: "O" as const }))
      .filter((c) => c.prev !== "O");
    if (item.length === 0) return Promise.resolve(true);
    const body = item.map((c) => ({ nurseId: rows[c.row].nurseKey, date: api.dates[c.col] }));
    const trimmed = reason.trim();
    return enqueue((baseVersion) =>
      forceScheduleOffs(api.scheduleId, { baseVersion, cells: body, ...(trimmed ? { reason: trimmed } : {}) }),
    body.map((c) => ({ ...c, dutyCode: "O" })),
    ).then((ok) => {
      if (ok) {
        writeCells(item, "next");
        setHistory((h) => [...h, item]);
        setFuture([]);
      }
      return ok;
    });
  }

  function undo() {
    const last = history[history.length - 1];
    if (!api.editable || !last) return;
    setHistory(history.slice(0, -1));
    setFuture((f) => [...f, last]);
    writeCells(last, "prev");
    void save(last, "prev").then((ok) => {
      if (ok) return;
      writeCells(last, "next");
      setFuture((f) => f.filter((x) => x !== last));
      setHistory((h) => [...h, last]);
    });
  }

  function redo() {
    const next = future[future.length - 1];
    if (!api.editable || !next) return;
    setFuture(future.slice(0, -1));
    setHistory((h) => [...h, next]);
    writeCells(next, "next");
    void save(next, "next").then((ok) => {
      if (ok) return;
      writeCells(next, "prev");
      setHistory((h) => h.filter((x) => x !== next));
      setFuture((f) => [...f, next]);
    });
  }

  // 단축키: Ctrl/⌘+Z 되돌리기, Ctrl+Y 또는 ⌘+Shift+Z 다시 실행
  const shortcutRef = useRef({ undo, redo });
  useEffect(() => {
    shortcutRef.current = { undo, redo };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        shortcutRef.current.undo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        shortcutRef.current.redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return {
    rows,
    coverage,
    applyCoverage,
    staffingMismatchDays,
    offReview,
    blockedOff,
    convertBlockedOff,
    dismissBlockedOff: () => setBlockedOff(null),
    issues,
    saveError,
    saving: pendingWrites > 0,
    canUndo: api.editable && history.length > 0,
    canRedo: api.editable && future.length > 0,
    setDuty,
    setDuties,
    forceOff,
    undo,
    redo,
  };
}
