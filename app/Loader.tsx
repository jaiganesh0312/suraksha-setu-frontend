export default function Loader({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <span
      role="status"
      className={compact ? "setu-loader compact" : "setu-loader"}
    >
      <svg
        viewBox="0 0 64 38"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle
          className="loader-sun"
          cx="32"
          cy="10"
          r="6"
          fill="var(--accent)"
          stroke="none"
        />
        <path opacity=".22" d="M3 31Q32 1 61 31M13 32Q32 13 51 32" />
        <path className="span-trace" pathLength="1" d="M3 31Q32 1 61 31" />
        <path
          className="span-trace return"
          pathLength="1"
          d="M51 32Q32 13 13 32"
        />
      </svg>
      {label}
    </span>
  );
}
