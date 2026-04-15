type TravelerCounts = Record<string, number>;

function isBabyType(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.includes('baby') || lower.includes("baby's");
}

export function calculatePilgrimsCount(
  explicitCount: number | undefined,
  travelers: TravelerCounts | undefined,
): number {
  if (explicitCount) {
    return explicitCount;
  }

  if (!travelers) {
    return 0;
  }

  return Object.entries(travelers).reduce((sum, [name, count]) => {
    if (isBabyType(name)) {
      return sum;
    }
    return sum + (typeof count === 'number' ? count : 0);
  }, 0);
}
