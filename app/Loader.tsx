import { BrandIcon } from "./Brand";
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
      <BrandIcon />
      {label}
    </span>
  );
}
