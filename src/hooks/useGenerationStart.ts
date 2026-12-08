"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ApiError } from "@/lib/apiClient";
import { setRegenNotice } from "@/hooks/useRegenNotice";
import { setStaffingNotice } from "@/hooks/useStaffingNotice";
import { useSubmit } from "@/hooks/useSubmit";
import { settleGeneration, startGenerationForCells, startGenerationForMonth, waitForGeneration } from "@/services/generationApi";
import type { ApiDailyShortage, ApiFixedCell, ApiGenerationJob, ApiGenerationPreflight, ApiNightShortage, ApiStaffingShortageDetails, ApprovedOffReview } from "@/types/scheduleApi.type";

// 인원이 모자라 서버가 생성을 막았을 때(422 STAFFING_SHORTAGE) 보여 줄 경고 (11/23 미팅, 백엔드 #114).
// 수간호사가 그래도 만들겠다고 하면 같은 요청을 allowShortage: true로 다시 보낸다.
export type StaffingShortage = {
  /** 서버 문구. 예: "지금 인원으로는 하루 필요 인원을 채울 수 없습니다. 간호사 약 2명이 더 필요합니다" */
  message: string;
  /** 몇 명 더 필요한지. 모르면 null */
  nursesNeeded: number | null;
  days: ApiDailyShortage[];
  night: ApiNightShortage | null;
};

type Begin = (idempotencyKey: string, allowShortage: boolean, approved?: ApprovedOffReview) => Promise<ApiGenerationJob>;
type Pending = { yearMonth: string; begin: Begin; staffingNotice: boolean; approved?: ApprovedOffReview };

function toShortage(e: unknown): StaffingShortage | null {
  if (!(e instanceof ApiError && e.code === "STAFFING_SHORTAGE")) return null;
  const details = e.details as ApiStaffingShortageDetails | undefined;
  const needed = details?.nursesNeeded;
  return { message: e.message, nursesNeeded: typeof needed === "number" && needed > 0 ? needed : null,
    days: details?.dailyShortages ?? [],
    night: details?.nightShortage ?? null };
}

// 자동 생성 시작 버튼용. 시작한 뒤 작업 상태에 맞는 화면(근무표 / 진행 / 실패)으로 이동한다.
// 부분 결과는 정원 미달만 있는 경우 근무표에 반영한다 (settleGeneration).
// 인원 부족으로 막히면 오류 대신 shortage를 채운다. 쓰는 화면이 StaffingShortageDialog로 보여 주고
// allowShortage()로 다시 보내거나 dismissShortage()로 닫는다.
export function useGenerationStart() {
  const router = useRouter();
  const { submit, loading: submitting, error, setError } = useSubmit();
  // 생성이 끝나 화면을 옮기는 동안도 loading으로 본다. 그렇지 않으면 로딩 오버레이가 먼저 사라져 옛 화면이 잠깐 보인다.
  const [navigating, startNavigation] = useTransition();
  const loading = submitting || navigating;
  const [shortage, setShortage] = useState<StaffingShortage | null>(null);
  // 경고를 보고 "그래도 만들기"를 누르면 다시 보낼 요청
  const [pending, setPending] = useState<Pending | null>(null);
  const [conversion, setConversion] = useState<ApiGenerationPreflight | null>(null);

  // 한 번 누를 때마다 새 키. 같은 클릭이 두 번 가도 작업은 하나만 생긴다.
  // staffingNotice: 근무표로 가면 인원 적정성 알림을 띄운다
  async function run(yearMonth: string, begin: Begin, staffingNotice: boolean, allowShortage = false,
                     approved?: ApprovedOffReview) {
    const key = crypto.randomUUID();
    let href: string | null = null;
    let blocked = false;
    const ok = await submit(async () => {
      let job: ApiGenerationJob;
      try {
        job = await begin(key, allowShortage, approved);
      } catch (e) {
        if (e instanceof ApiError && e.code === "EXCESS_OFF_CONFIRMATION") {
          blocked = true;
          setConversion(e.details as ApiGenerationPreflight);
          setPending({ yearMonth, begin, staffingNotice });
          return;
        }
        const found = allowShortage ? null : toShortage(e);
        if (!found) throw e;
        blocked = true;
        setShortage(found);
        setPending({ yearMonth, begin, staffingNotice, approved });
        setConversion(null);
        return;
      }
      // 끝날 때까지 여기서 기다린다. 그동안 loading이 이어져 로딩 오버레이가 계속 보인다 (진행 화면으로 옮기지 않는다)
      const next = await settleGeneration(await waitForGeneration(job), yearMonth);
      if (staffingNotice && next.version !== null) setStaffingNotice({ scheduleId: job.scheduleId, version: next.version });
      href = next.href;
    });
    if (ok && href) {
      const target: string = href;
      startNavigation(() => {
        router.push(target);
        router.refresh();
      });
    }
    // 인원 부족 경고를 띄웠으면 아직 만들지 않았다
    return ok && !blocked;
  }

  // keepEntered: 지금 근무가 들어 있는 칸은 그대로 두고 빈 칸만 채운다. 끝나면 인원 적정성 알림을 띄운다
  const start = (yearMonth: string, keepEntered = false) =>
    run(yearMonth, (key, allow, approved) => startGenerationForMonth(yearMonth, key, keepEntered, allow, approved), true);

  // 고른 칸만 다시 짠다. 나머지 근무는 그대로 둔다. 끝나면 몇 칸이 바뀌었는지 근무표 화면에 알려 준다
  const startCells = (yearMonth: string, scheduleId: string, cells: ApiFixedCell[]) =>
    run(yearMonth, async (key, allow, approved) => {
      const { job, changed } = await startGenerationForCells(scheduleId, cells, key, allow, approved);
      setRegenNotice(changed === null ? null : { scheduleId, picked: cells.length, changed });
      return job;
    }, true);

  // 경고를 보고도 만든다. 모자란 날은 하단 인원 행에 미달로 남는다
  async function allowShortage() {
    if (!pending) return false;
    const ok = await run(pending.yearMonth, pending.begin, pending.staffingNotice, true, pending.approved);
    if (ok) dismissShortage();
    return ok;
  }

  function dismissShortage() {
    setShortage(null);
    setConversion(null);
    setPending(null);
    setError(null);
  }

  async function approveConversion(cells: ApiFixedCell[]) {
    if (!pending || !conversion) return false;
    const ok = await run(pending.yearMonth, pending.begin, pending.staffingNotice, false, { baseVersion: conversion.baseVersion, cells });
    if (ok) dismissShortage();
    return ok;
  }

  return { start, startCells, loading, error, setError, shortage, allowShortage, dismissShortage,
    conversion, approveConversion };
}
