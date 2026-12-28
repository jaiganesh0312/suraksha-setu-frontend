export function BrandIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 44 36"
      width="40"
      fill="none"
      stroke="var(--accent)"
      strokeWidth="4"
    >
      <path
        pathLength="1"
        d="M2 29Q22 -15 42 29M9 31Q22 1 35 31M16 33Q22 18 28 33"
      />
    </svg>
  );
}

export default function Brand() {
  return (
    <span className="setu-brand">
      <BrandIcon />
      SurakshaSetu
    </span>
  );
}
