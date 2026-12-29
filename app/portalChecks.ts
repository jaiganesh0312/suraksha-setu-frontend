export function sessionTransition(
  previous: string | null | undefined,
  current: string | null,
) {
  if (previous === undefined || previous === current) return "accept";
  return current === null ? "lock" : "reload";
}

export function approval(
  billed: number,
  remaining: number,
  parts: { amount: number }[],
) {
  const validParts = parts.every(
    ({ amount }) => Number.isSafeInteger(amount) && amount > 0,
  );
  const amount = billed - parts.reduce((total, part) => total + part.amount, 0);
  return {
    amount,
    validParts,
    valid:
      validParts &&
      Number.isSafeInteger(amount) &&
      amount > 0 &&
      amount <= remaining,
  };
}

const signatures = {
  pdf: [37, 80, 68, 70, 45],
  png: [137, 80, 78, 71, 13, 10, 26, 10],
  jpg: [255, 216, 255],
};
export function matchesFile(ext: keyof typeof signatures, bytes: Uint8Array) {
  return signatures[ext].every((byte, i) => bytes[i] === byte);
}
