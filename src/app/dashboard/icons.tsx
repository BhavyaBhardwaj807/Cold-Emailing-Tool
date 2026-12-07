const paths = [
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a8 5 0 0 1 16 0v2",
  "M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5",
  "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
  "M3 21V4h11v17m0-12h7v12H2M7 8h3m-3 4h3m-3 4h3m7-3h1m-1 4h1",
  "M2 5h20v14H2zM2 6l10 8L22 6",
  "M3 19h18M5 15v-5m7 5V4m7 11V7",
  "M2 10 22 2l-8 20-4-8zM10 14 22 2",
  "M5 12h14m-6-6 6 6-6 6",
  "M3 6h18M3 12h18M3 18h18",
];
export function Icon({ i }: { i: number }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[i]} />
    </svg>
  );
}
