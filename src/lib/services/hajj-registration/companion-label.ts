// Card #683 (round 2): how the mails and the organiser's alert name the number of co-travellers.

export function companionsLabel(count: number): string {
  if (count === 0) {
    return 'geen medereizigers';
  }
  return count === 1 ? '1 medereiziger' : `${count} medereizigers`;
}
