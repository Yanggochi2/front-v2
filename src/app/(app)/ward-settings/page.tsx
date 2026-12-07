import AdminPageHeader from "@/components/ui/AdminPageHeader";
import ApiOfflineBanner from "@/components/ui/ApiOfflineBanner";
import WardSettingsView from "@/components/ward/WardSettingsView";
import { getWardSettings } from "@/services/wardApi";
import type { WardSettingsData } from "@/types/ward.type";

export default async function WardSettingsPage({ searchParams }: { searchParams: Promise<{ ym?: string }> }) {
  const { ym } = await searchParams;
  const hintMonth = typeof ym === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym) ? ym : undefined;
  let ward: WardSettingsData | null = null;
  try {
    ward = await getWardSettings();
  } catch {
    ward = null;
  }

  return (
    <div className="flex min-w-0 flex-col gap-8 px-12 pt-12 pb-10">
      <AdminPageHeader title="병동 설정" subtitle="하루 필요 인원, 병동 코드와 수간호사 권한을 관리해요" />
      {ward ? (
        <WardSettingsView ward={ward} hintMonth={hintMonth} />
      ) : (
        <>
          <ApiOfflineBanner retryHref="/ward-settings" />
          <WardSettingsView ward={null} />
        </>
      )}
    </div>
  );
}
