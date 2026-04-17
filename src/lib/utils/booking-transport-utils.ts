export interface TransportItem {
  route_name?: string;
  transport_type?: string;
  [key: string]: unknown;
}

export function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = [];
  const [sY, sM, sD] = startStr.split('-').map(Number);
  const [eY, eM, eD] = endStr.split('-').map(Number);
  const dt = new Date(sY, sM - 1, sD, 12, 0, 0);
  const endDt = new Date(eY, eM - 1, eD, 12, 0, 0);

  while (dt <= endDt) {
    arr.push(new Date(dt));
    dt.setDate(dt.getDate() + 1);
  }

  return arr;
}

export function toYMD(d: string | Date): string {
  let date: Date;

  if (typeof d === 'string') {
    const [y, m, dayNum] = d.split('T')[0].split('-').map(Number);
    date = new Date(y, m - 1, dayNum, 12, 0, 0);
  } else {
    date = d;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export function isIntercityTransport(t: TransportItem): boolean {
  if (!t.route_name) {
    return false;
  }

  const lowerName = t.route_name.toLowerCase();
  const type = (t.transport_type || '').toLowerCase();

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
