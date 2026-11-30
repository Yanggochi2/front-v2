// 진행 중 표시용 돌아가는 원. 글자 색(currentColor)을 따라가서 버튼·카드 어디에 둬도 어울린다.
// 화면 읽기 프로그램에는 label(기본 "불러오는 중")로 알린다.
export default function Spinner({ className = "size-5", label = "불러오는 중" }: { className?: string; label?: string }) {
  return (
    <svg role="status" aria-label={label} viewBox="0 0 24 24" fill="none" className={`shrink-0 animate-spin ${className}`}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
