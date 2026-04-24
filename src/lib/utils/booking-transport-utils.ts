export interface TransportItem {
  route_name?: string;
  transport_type?: string;
  [key: string]: unknown;
}

const NOON_HOUR = 12;

export function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = [];
  const [sY, sM, sD] = startStr.split('-').map(Number);
  const [eY, eM, eD] = endStr.split('-').map(Number);
  const dt = new Date(sY, sM - 1, sD, NOON_HOUR, 0, 0);
  const endDt = new Date(eY, eM - 1, eD, NOON_HOUR, 0, 0);

  while (dt <= endDt) {
    arr.push(new Date(dt));
    dt.setDate(dt.getDate() + 1);
  }

  return arr;
}

export function toYMD(dateInput: string | Date): string {
  let date: Date;

  if (typeof dateInput === 'string') {
    const [year, monthNum, dayNum] = dateInput.split('T')[0].split('-').map(Number);
    date = new Date(year, monthNum - 1, dayNum, NOON_HOUR, 0, 0);
  } else {
    date = dateInput;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function isIntercityTransport(item: TransportItem): boolean {
  if (!item.route_name) {
    return false;
  }

  const lowerName = item.route_name.toLowerCase();
  const type = (item.transport_type || '').toLowerCase();

  if (lowerName.includes('airport') || lowerName.includes('luchthaven')) {
    return false;
  }

  if (type === 'trein') {
    return true;
  }

  if (lowerName.includes('station')) {
    return false;
  }

  return true;
}
