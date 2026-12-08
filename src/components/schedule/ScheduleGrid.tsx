import ScheduleChip from "@/components/ui/ScheduleChip";
import type { CoverageDuty, CoverageStatus, ScheduleDay, ScheduleRow, ScheduleView } from "@/types/schedule.type";
import { DUTY_STYLE } from "./dutyStyle";

export type GridRow = { row: ScheduleRow; index: number };
// 끌어서 고른 직사각형 칸 범위. 행은 화면에 보이는 순서(위에서부터)라 정렬·필터가 바뀌면 달라진다.
export type CellRange = { r1: number; r2: number; c1: number; c2: number };

type Props = {
  view: ScheduleView;
  days: ScheduleDay[];
  rows: GridRow[];
  coverage: CoverageStatus[] | null;
  selected: { row: number; col: number } | null;
  spotCol?: number | null; // 위반 목록에서 고른 날. 그 열을 옅은 빨강으로 짚어 준다
  painting?: boolean; // 칸 바꾸기(브러시)를 고른 상태. 누르면 바로 바뀌는 칸임을 커서로 알린다
  picked?: ReadonlySet<string>; // 고르는 중인 칸 ("행 index:열", 강제 OFF·골라서 다시 짜기). 있으면 칸을 누를 때 고르기/풀기가 된다
  // 칸 고르기 중 끌어서 여러 칸을 고를 때 쓴다. down: 칸에서 마우스를 누름, enter: 누른 채 다른 칸으로 들어옴
  onCellPointer?: (row: number, col: number, phase: "down" | "enter") => void;
  // 평소(칸 고르기·브러시가 꺼진 상태) 끌어서 직사각형 범위를 고를 때 쓴다. row는 화면에 보이는 순서(위에서부터)
  range?: CellRange | null;
  onRangePointer?: (row: number, col: number, phase: "down" | "enter") => void;
  onCellClick?: (row: number, col: number, el: HTMLElement) => void; // 없으면 보기 전용
  onOffDetails?: (nurseKey: string) => void;
  onScroll: () => void;
  checkColumn?: boolean; // 주간 오른쪽의 "확인 필요" 열. 확인할 일이 없는 공유 화면은 false
  // 이름으로 찾은 사람(nurseKey). 하나라도 있으면 그 줄을 진하게, 나머지 줄은 흐리게 보여 준다 (공유 화면, 11/16 미팅)
  focusRows?: ReadonlySet<string>;
};

const DAY_TEXT = { default: "text-ink", sat: "text-brand", sun: "text-danger", holiday: "text-danger" } as const;
const WEEKDAY_TEXT = { default: "text-ink-sub", sat: "text-brand", sun: "text-danger", holiday: "text-danger" } as const;
// 토·일·공휴일 열을 본문에서도 구분하도록 머리글과 근무가 없는 칸에 옅은 배경을 깐다.
// 빈 칸은 근무 색(N 연보라·E 연주황)과 헷갈리지 않게 30%로 아주 옅게. 하단 인원 행은 인원 칩이 잘 보이도록 흰색 그대로.
const HEAD_BG = { default: "bg-canvas", sat: "bg-brand-soft", sun: "bg-danger-soft", holiday: "bg-danger-soft" } as const;
const EMPTY_BG = { default: "bg-white", sat: "bg-brand-soft/30", sun: "bg-danger-soft/30", holiday: "bg-danger-soft/30" } as const;

// 표가 영역 높이에 맞춰 행을 늘릴 때 한 행이 커질 수 있는 최대 높이(px). 이름 머리·인원 행 높이와 함께
// 표 높이를 정해, "확인 필요한 칸만 보기"처럼 행이 적을 때 몇 줄이 화면 가득 늘어나지 않게 한다.
const MAX_ROW_PX = { month: 40, week: 56 } as const;
const HEAD_PX = 48;
// 하단 인원 행 높이. 월간은 30명과 함께 한 화면에 들어오도록 낮게 둔다.
const COVERAGE_ROW_PX = { month: 26, week: 40 } as const;
// 창 높이가 820px 이하(1366×768 노트북 등)인 월간은 28명이 한 화면에 들어오도록 행·글자를 한 단계 줄인다 (SHORT 클래스들)
const COVERAGE_ROW_H = { month: "h-[26px] [@media(max-height:820px)]:h-[22px]", week: "h-10" } as const;

// 하단 인원 행. 세로 스크롤에도 보이도록 아래에서부터 쌓아 고정한다 (bottom = 아래 행 높이의 합).
const COVERAGE_ROWS: { duty: CoverageDuty; bottom: Record<ScheduleView, string> }[] = [
  { duty: "D", bottom: { month: "bottom-[52px] [@media(max-height:820px)]:bottom-[44px]", week: "bottom-20" } },
  { duty: "E", bottom: { month: "bottom-[26px] [@media(max-height:820px)]:bottom-[22px]", week: "bottom-10" } },
  { duty: "N", bottom: { month: "bottom-0", week: "bottom-0" } },
];

// 숙련 그룹이 시작되는 행에 그룹 이름과 굵은 윗선을 단다.
// 표가 영역 높이에 맞춰 행을 늘리므로 구분용 행을 따로 넣지 않는다.
function groupStarts(rows: GridRow[]): Map<number, { name: string; count: number }> {
  const starts = new Map<number, { name: string; count: number }>();
  let current: { name: string; count: number } | null = null;
  rows.forEach(({ row }, i) => {
    if (!row.group) {
      current = null;
      return;
    }
    if (current && i > 0 && rows[i - 1].row.group === row.group) {
      current.count += 1;
      return;
    }
    current = { name: row.group, count: 1 };
    starts.set(i, current);
  });
  return starts;
}

export default function ScheduleGrid({ view, days, rows, coverage, selected, spotCol = null, painting = false, picked, onCellPointer, range = null, onRangePointer, onCellClick, onOffDetails, onScroll, checkColumn = true, focusRows }: Props) {
  const isMonth = view === "month";
  const nameW = isMonth ? "w-[152px]" : "w-[151px]";
  // 월간: 28~30명이(수간호사 화면은 하단 인원 행까지) 24인치(브라우저 창 높이 약 940px) 한 화면에 들어오도록 최소 높이만 정하고,
  // 남는 높이는 표가 영역 높이까지(행당 MAX_ROW_PX 이하로) 행에 나눠 준다. 주간은 넉넉한 높이로 두고 넘치면 안에서 스크롤한다.
  const rowH = isMonth ? (coverage ? "h-[27px] print:h-6" : "h-7 print:h-6") + " [@media(max-height:820px)]:h-[21px]" : "h-10";
  // 칸 안의 근무 타일. 월간은 칸을 거의 채우고, 주간은 넓은 칸 가운데에 알약 모양으로 둔다.
  const tile = isMonth
    ? { pad: "p-[3px] [@media(max-height:820px)]:p-px", radius: "rounded-[6px]", shape: "w-full" }
    : { pad: "p-1", radius: "rounded-[10px]", shape: "w-full max-w-[148px]" };
  const headH = isMonth ? "h-12 [@media(max-height:820px)]:h-10" : "h-12";
  const starts = groupStarts(rows);
  // 수간호사 화면은 남은 OFF(11/2 미팅), OFF 목표를 받지 않는 공유 화면은 그 달 OFF 수를 보인다
  const showRemaining = rows.some(({ row }) => row.offTarget !== undefined);
  // 월간: 이름 옆에는 남은 OFF(목표가 있을 때만), 맨 오른쪽 고정 열에는 그 달 총 OFF 수
  const remainingBeside = isMonth && showRemaining;
  const focusing = !!focusRows && focusRows.size > 0;
  const tableMaxPx = HEAD_PX + (coverage ? COVERAGE_ROWS.length * COVERAGE_ROW_PX[view] : 0) + rows.length * MAX_ROW_PX[view];

  return (
    <div onScroll={onScroll} className="absolute inset-0 overflow-auto rounded-[16px] border border-line print:static print:overflow-visible print:rounded-none">
      {/* 시트 전체가 화면 안에 들어오도록 표를 영역 크기에 맞춘다. 영역이 너무 작을 때만 안에서 스크롤한다. */}
      <table style={{ height: `min(100%, ${tableMaxPx}px)`, "--schedule-min-width": `${224 + days.length * (isMonth ? 30 : 72)}px` } as React.CSSProperties}
        className={`w-full min-w-(--schedule-min-width) table-fixed border-separate border-spacing-0 print:min-w-0 ${picked || onRangePointer ? "select-none" : ""}`}>
        <thead>
          <tr>
            <th
              scope="col"
              className={`sticky top-0 left-0 z-30 border-r border-b border-line bg-canvas pl-4 text-left text-[17px] font-bold text-ink-sub ${nameW} ${headH} ${remainingBeside ? "pr-3" : ""}`}
            >
              {remainingBeside ? (
                // 남은 OFF는 이름 칸 오른쪽 빈 자리에 둔다
                <span className="flex items-center justify-between gap-1">
                  이름
                  <span className="text-[13px] font-medium">남은 OFF</span>
                </span>
              ) : (
                "이름"
              )}
            </th>
            {days.map((d, i) => (
              <th
                key={d.date}
                scope="col"
                title={d.holidayName}
                className={`sticky top-0 z-20 border-r border-b border-line p-0 font-normal transition-colors ${headH} ${
                  spotCol === i ? "bg-danger-soft shadow-[inset_0_-3px_0_var(--color-danger)]" : d.isToday ? "bg-primary-soft" : HEAD_BG[d.tone]
                }`}
              >
                <div className="flex flex-col items-center justify-center gap-0.5 leading-none">
                  {/* 주간 보기는 칸이 넓어 요일 자리에 공휴일 이름을 쓴다. 월간은 색으로만 구분하고 이름은 title로 */}
                  <span className={`max-w-full truncate px-1 text-[15px] font-medium ${isMonth ? "[@media(max-height:820px)]:text-[13px]" : ""} ${WEEKDAY_TEXT[d.tone]}`}>
                    {d.holidayName && !isMonth ? `${d.weekday} · ${d.holidayName}` : d.weekday}
                  </span>
                  {/* 오늘은 날짜를 버건디 원으로 표시한다 */}
                  <span
                    className={`flex items-center justify-center rounded-full font-bold ${isMonth ? "size-7 text-[18px] [@media(max-height:820px)]:size-6 [@media(max-height:820px)]:text-[16px]" : "size-8 text-[20px]"} ${
                      d.isToday ? "bg-primary text-white" : DAY_TEXT[d.tone]
                    }`}
                  >
                    {d.date}
                  </span>
                </div>
              </th>
            ))}
            {isMonth ? (
              <th scope="col" className={`sticky top-0 right-0 z-30 w-[72px] border-b border-line bg-canvas text-[16px] font-bold text-ink-sub ${headH}`}>
                {showRemaining ? "월 사용 OFF" : "월 휴무"}
              </th>
            ) : checkColumn ? (
              <th scope="col" className="w-[112px] border-b border-transparent bg-white" aria-label="확인 필요" />
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ row, index }, i) => {
            const start = starts.get(i);
            const groupTop = start ? "border-t-2 border-t-primary" : "";
            const focused = focusing && focusRows.has(row.nurseKey);
            // 흐리게는 칸 안의 글자·타일에만 건다. 고정 열(이름·총 OFF)에 투명도를 주면 가로 스크롤 때 뒤가 비친다.
            const dim = focusing && !focused;
            return (
              <tr key={row.nurseKey} className="group" data-focus-row={focused || undefined}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 border-r border-b border-line text-left leading-tight text-[20px] font-bold transition-colors group-hover:bg-primary-soft ${
                    focused ? "bg-primary-soft text-primary shadow-[inset_4px_0_0_var(--color-primary)]" : dim ? "bg-white text-ink-faint print:text-ink" : "bg-white text-ink"
                  } ${isMonth ? "[@media(max-height:820px)]:text-[17px] [@media(max-height:820px)]:leading-none" : ""} ${nameW} ${rowH} ${groupTop} pl-4`}
                >
                  {start ? (
                    // 낮은 화면의 월간은 행 높이가 모자라 그룹 이름을 숨기고 굵은 윗선으로만 구분한다
                    <span className={`mb-0.5 block w-fit rounded-full bg-primary-soft px-1.5 leading-tight font-bold text-primary ${isMonth ? "text-[11px] [@media(max-height:820px)]:hidden" : "text-[13px]"}`}>
                      {start.name} · {start.count}명
                    </span>
                  ) : null}
                  {remainingBeside ? (
                    <span className="flex items-center justify-between gap-1 pr-3">
                      <span title={row.name} className="min-w-0 truncate">{row.name}</span>
                      <span className="shrink-0 rounded-[8px] bg-surface px-1.5 py-[3px] text-center text-[16px] leading-none font-bold text-ink-sub [@media(max-height:820px)]:text-[14px]">
                        <RemainingOff row={row} onDetails={row.offAffiliation && onOffDetails ? () => onOffDetails(row.nurseKey) : undefined} />
                      </span>
                    </span>
                  ) : (
                    row.name
                  )}
                </th>
                {row.cells.map((cell, col) => {
                  const isSelected = selected?.row === index && selected.col === col;
                  const isPicked = picked?.has(`${index}:${col}`) ?? false;
                  const inRange = !!range && i >= range.r1 && i <= range.r2 && col >= range.c1 && col <= range.c2;
                  const editable = !!onCellClick && cell.editable !== false;
                  const day = days[col];
                  const style = cell.duty ? DUTY_STYLE[cell.duty] : null;
                  const label = style ? (isMonth ? style.monthLabel : style.weekLabel) : "";
                  const labelSize = isMonth
                    ? cell.duty === "AL" || cell.duty === "ED"
                      ? "text-[15px] [@media(max-height:820px)]:text-[13px]"
                      : "text-[20px] [@media(max-height:820px)]:text-[17px]"
                    : cell.duty === "AL" || cell.duty === "ED" ? "text-[18px]" : "text-[22px]";
                  return (
                    <td
                      key={col}
                      title={cell.lockedNote ?? cell.violations?.join("\n")}
                      className={`relative border-r border-b border-line transition-colors ${tile.pad} ${rowH} ${groupTop} ${
                        spotCol === col
                          ? "bg-danger-soft"
                          : focused
                            ? "bg-primary-soft"
                          : day.isToday
                            ? "bg-primary-soft"
                            : `${EMPTY_BG[day.tone]} group-hover:bg-primary-soft/40`
                      }`}
                    >
                      <button
                        type="button"
                        disabled={!editable}
                        data-cell={`${index}:${col}`}
                        aria-pressed={picked ? isPicked : undefined}
                        onClick={(e) => onCellClick?.(index, col, e.currentTarget)}
                        onPointerDown={
                          onCellPointer
                            ? (e) => e.button === 0 && onCellPointer(index, col, "down")
                            : onRangePointer
                              ? (e) => e.button === 0 && onRangePointer(i, col, "down")
                              : undefined
                        }
                        onPointerEnter={
                          onCellPointer
                            ? (e) => e.buttons === 1 && onCellPointer(index, col, "enter")
                            : onRangePointer
                              ? (e) => e.buttons === 1 && onRangePointer(i, col, "enter")
                              : undefined
                        }
                        aria-label={`${row.name} ${day.date}일 ${label || "미배정"}${cell.charge ? " 차지" : ""}`}
                        className={`group/cell flex size-full items-center justify-center focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-default ${
                          painting || picked ? "enabled:cursor-crosshair" : "enabled:cursor-pointer"
                        } ${tile.radius}`}
                      >
                        {/* 빈 칸(미배정)은 고칠 수 있을 때만 점선 타일로 보여 준다.
                            소속 기간 밖이라 잠긴 칸(lockedNote)은 빗금으로 칠해 빈칸과 구분한다. 확정 등으로 전체가 잠긴 근무표에서는 칠하지 않는다. */}
                        <span
                          className={`relative flex h-full items-center justify-center gap-1.5 leading-none transition-[filter,background-color,border-color] duration-100 ${dim ? "opacity-35 print:opacity-100" : ""} ${tile.shape} ${tile.radius} ${labelSize} ${
                            style
                              ? `${style.cell} ${style.ring} ${editable ? "group-hover/cell:brightness-95" : ""}`
                              : editable
                                ? "border border-dashed border-grid text-ink group-hover/cell:border-primary group-hover/cell:bg-primary-soft"
                                : cell.lockedNote
                                  ? "bg-[repeating-linear-gradient(135deg,var(--color-grid)_0_1.5px,transparent_1.5px_6px)] text-ink print:bg-none"
                                  : "text-ink"
                          }`}
                        >
                          {label}
                          {/* 주간은 차지 표시를 타일 안에 글자로 붙인다 */}
                          {!isMonth && cell.charge ? (
                            <span aria-hidden className="rounded-full bg-primary px-1.5 py-0.5 text-[12px] leading-tight font-bold text-white">
                              차지
                            </span>
                          ) : null}
                          {cell.flag === "violation" ? (
                            <span aria-hidden className="pointer-events-none absolute -inset-px rounded-[inherit] ring-[3px] ring-danger ring-inset" />
                          ) : null}
                          {/* 고른 칸(강제 OFF·골라서 다시 짜기): 버건디 테두리 + 옅은 덮개 + 체크. 근무 색 위에서도 보이도록 테두리를 굵게 */}
                          {isPicked ? (
                            <span aria-hidden className="pointer-events-none absolute -inset-px flex items-start justify-start rounded-[inherit] bg-primary/15 ring-[3px] ring-primary ring-inset">
                              <span className="m-px flex size-3.5 items-center justify-center rounded-full bg-primary text-[10px] leading-none font-bold text-white">✓</span>
                            </span>
                          ) : null}
                          {inRange ? (
                            <span aria-hidden className="pointer-events-none absolute -inset-px rounded-[inherit] bg-primary/15 ring-[3px] ring-primary ring-inset" />
                          ) : null}
                          {isSelected ? (
                            <span aria-hidden className="pointer-events-none absolute -inset-px rounded-[inherit] ring-[3px] ring-primary ring-inset" />
                          ) : null}
                        </span>
                      </button>
                      {/* 월간은 칸이 좁아 차지(C) 표시를 타일 모서리에 얹는다 */}
                      {isMonth && cell.charge ? (
                        <span aria-hidden className="pointer-events-none absolute top-1 right-1 rounded-full bg-primary px-1 text-[10px] leading-tight font-bold text-white">
                          C
                        </span>
                      ) : null}
                    </td>
                  );
                })}
                {isMonth ? (
                  <td className={`sticky right-0 z-10 border-b border-line text-center text-[20px] leading-none font-bold transition-colors group-hover:bg-primary-soft [@media(max-height:820px)]:text-[17px] ${
                    focused ? "bg-primary-soft text-primary" : dim ? "bg-white text-ink-faint print:text-ink-sub" : "bg-white text-ink-sub"
                  } ${rowH} ${groupTop}`}>
                    <TotalOff row={row} />
                  </td>
                ) : checkColumn ? (
                  <td className={`pl-4 ${rowH}`}>
                    {row.needsCheck ? <ScheduleChip tone="danger" shape="square">확인 필요</ScheduleChip> : null}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
        {coverage ? (
          <tfoot>
            {COVERAGE_ROWS.map(({ duty, bottom }) => {
              // 아래에 고정한 인원 줄이 표 중간에 떠 보이지 않게(#79), 맨 윗줄(D)에 위쪽 그림자를 줘서 간호사 줄이 그 아래로 지나가는 고정 줄로 보이게 한다.
              // 고정은 그대로 둔다: 노트북 화면(1440×900, 32명)에서도 스크롤하지 않고 인원을 봐야 한다
              const rowCls = `${COVERAGE_ROW_H[view]} ${bottom[view]} ${
                duty === "D" ? "border-t-2 border-t-grid shadow-[0_-8px_12px_-6px_rgb(25_31_40/0.22)] print:shadow-none" : ""
              }`;
              return (
                <tr key={duty}>
                  <th
                    scope="row"
                    className={`sticky left-0 z-20 border-r border-b border-line bg-canvas pl-4 text-left font-bold text-ink-sub ${isMonth ? "text-[15px]" : "text-[16px]"} ${rowCls}`}
                  >
                    <span className="flex items-center gap-2">
                      <span aria-hidden className={`${isMonth ? "size-3" : "size-3.5"} rounded-[4px] ${DUTY_STYLE[duty].cell.split(" ")[0]} ${DUTY_STYLE[duty].ring}`} />
                      {duty} 배정/정원
                    </span>
                  </th>
                  {coverage.map((c, i) => {
                    const count = c.counts[duty];
                    const mismatch = !!count && count.actual !== count.minimum;
                    return (
                      <td
                        key={days[i].date}
                        title={count ? `${duty} 실제 ${count.actual}명 · 정원 ${count.minimum}명` : undefined}
                        className={`sticky z-10 border-r border-b border-line text-center transition-colors ${rowCls} ${
                          spotCol === i ? "bg-danger-soft" : days[i].isToday ? "bg-primary-soft" : "bg-white"
                        }`}
                      >
                        {!count ? (
                          <span className="text-[15px] text-ink-faint">-</span>
                        ) : isMonth ? (
                          // 월간은 칸이 좁고 행이 낮아 칩 대신 숫자만. 정원 미달과 초과를 모두 표시한다.
                          // "11/11"처럼 다섯 글자 이상이면 좁은 칸에서 "11/1"로 잘려 보여, 글자와 여백을 줄인다
                          <span
                            className={`inline-block rounded-[6px] font-bold ${
                              `${count.actual}/${count.minimum}`.length >= 5
                                ? "px-0.5 text-[12px] leading-[18px] tracking-[-0.04em]"
                                : "px-1.5 text-[15px] leading-[20px] [@media(max-height:820px)]:text-[14px] [@media(max-height:820px)]:leading-[18px]"
                            } ${mismatch ? "bg-danger-soft text-danger ring-1 ring-danger/25 ring-inset" : "text-ink-mute"}`}
                          >
                            {count.actual}/{count.minimum}
                          </span>
                        ) : (
                          <ScheduleChip tone={mismatch ? "danger" : "gray"} shape="square">
                            {count.actual}/{count.minimum}
                          </ScheduleChip>
                        )}
                      </td>
                    );
                  })}
                  <td className={`border-b border-line bg-white ${isMonth ? "sticky right-0 z-20" : ""} ${rowCls}`} />
                </tr>
              );
            })}
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

// 그 달에 넣은 OFF(O) 개수. 연차(AL)·교육(ED)은 O로 세지 않는다 (백엔드 remainingOff와 같은 기준).
// 저장 전에 칸을 고쳐도 바로 바뀌도록 지금 칸으로 센다 (월간은 그 달 모든 날짜를 갖고 있다).
const countOffs = (row: ScheduleRow) => (row.offDatesOutsideView?.length ?? 0)
  + row.cells.filter((c) => c.duty === "O" && c.offDate !== null).length;

export function monthlyOffDates(row: ScheduleRow): string[] {
  return [...(row.offDatesOutsideView ?? []), ...row.cells.flatMap((c) => c.duty === "O" && c.offDate ? [c.offDate] : [])].sort();
}

// 남은 OFF = max(OFF 목표 - 넣은 O, 0). 백엔드 statistics.remainingOff와 같은 식이다. 이름 칸 옆에 둔다.
// 지난달에서 넘어온 OFF(이월)가 있으면 숫자 뒤에 "+이월"을 작게 붙인다 (목표에 이미 들어 있음).
function RemainingOff({ row, onDetails }: { row: ScheduleRow; onDetails?: () => void }) {
  const offs = countOffs(row);
  if (row.offTarget === undefined) return <>{offs}</>;
  const carry = row.offCarry ?? 0;
  const title = carry > 0
    ? `OFF ${offs}개 넣음 · 목표 ${row.offTarget}개 · 지난달 이월 ${carry}개`
    : `OFF ${offs}개 넣음 · 목표 ${row.offTarget}개`;
  const balance = offs > row.offTarget ? `초과 ${offs - row.offTarget}` : row.offTarget - offs;
  const content = (
    <>{balance}{carry > 0 ? <sup className="ml-px text-[11px] font-bold text-primary">+{carry}</sup> : null}</>
  );
  const color = offs > row.offTarget ? "text-danger" : "";
  return onDetails ? (
    <button
      type="button"
      aria-label={`${row.name} 남은 OFF ${balance} · 산정 근거 보기`}
      aria-haspopup="dialog"
      title={`${title} · 소속일과 산정 근거 보기`}
      className={`${color} cursor-pointer underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-primary print:no-underline`}
      onClick={onDetails}
    >
      {content}
    </button>
  ) : <span title={title} className={color}>{content}</span>;
}

// 총 OFF = 그 달에 넣은 OFF 개수. 맨 오른쪽 고정 열에 둔다. 목표를 받은 화면은 목표를 넘으면 빨갛게, 마우스를 올리면 목표도 보여 준다.
function TotalOff({ row }: { row: ScheduleRow }) {
  const offs = countOffs(row);
  const over = row.offTarget !== undefined && offs > row.offTarget;
  return (
    <span title={row.offTarget === undefined ? `OFF ${offs}개` : `OFF ${offs}개 · 목표 ${row.offTarget}개`} className={over ? "text-danger" : ""}>
      {offs}
    </span>
  );
}
