export type WardSettingsData = {
  hospitalName: string;
  wardName: string;
  nurseCount: number;
  // TODO(🔶 RULE-01) 하루 필요 인원: 평일/주말/공휴일 구분 미확정
  dailyRequired: { D: number; E: number; N: number };
  // 응답에 없으면 행을 숨긴다
  ruleStartLabel?: string;
  // 공유 링크 코드를 정해 두었는지
  shareCodeSet: boolean;
};

type DailyStaff = { D: number; E: number; N: number };

// 하루 필요 인원 추천 (9차 미팅 "병동 적정 인원", #57). 백엔드 GET .../staffing-recommendation.
// 그 달 인원(연차·OFF 목표 반영)으로 날마다 채울 수 있는 D/E/N 인원이다. 평일 D 고정(차지·수간호사)은 빼고 센다.
export type StaffingHint = {
  /** 어느 달 근무표로 계산했는지 (YYYY-MM) */
  yearMonth: string;
  recommended: DailyStaff;
  /** 계산할 때 쓴 저장된 필요 인원 */
  current: DailyStaff;
  /** 남는(+)·모자란(-) 근무일 수. 저장된 필요 인원 기준 */
  surplus: number;
  surplusAfterRecommendation?: number;
  dailyStaffingRecommended?: { date: string; D: number }[];
};
