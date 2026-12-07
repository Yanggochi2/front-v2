import Link from "next/link";
import type { ReactNode } from "react";
import OnboardingCard from "@/components/ui/OnboardingCard";

type Props = {
  title: string;
  children: ReactNode;
};

export default function PolicyDocument({ title, children }: Props) {
  return (
    <OnboardingCard className="w-full max-w-3xl px-8 py-10">
      <article className="space-y-6 text-lg leading-relaxed text-ink-sub">
        <header className="space-y-3">
          <h1 className="text-[30px] font-bold text-ink">{title}</h1>
          <p className="rounded-xl bg-canvas px-4 py-3 text-base font-medium">
            검토용 초안입니다. 운영자 정보와 시행일은 정식 게시 전에 확정합니다.
          </p>
        </header>
        <div className="space-y-6 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-1">
          {children}
        </div>
        <Link href="/signup" className="inline-block font-bold text-primary underline underline-offset-4">
          회원가입으로 이동
        </Link>
      </article>
    </OnboardingCard>
  );
}
