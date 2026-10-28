import type { BookingGroup } from './csv-booking-grouper';

export interface GroupValidationIssue {
  reference: string;
  message: string;
}

function findDuplicateEmails(group: BookingGroup): string[] {
  const seen = new Map<string, number>();
  const duplicates: string[] = [];
  for (const { row } of group.rows) {
    const email = row.pilgrim_email.toLowerCase();
    const count = (seen.get(email) ?? 0) + 1;
    seen.set(email, count);
    if (count === 2) {
      duplicates.push(email);
    }
  }
  return duplicates;
}

function validateGroup(group: BookingGroup): GroupValidationIssue[] {
  const issues: GroupValidationIssue[] = [];
  if (group.rows.length === 0) {
    issues.push({ reference: group.reference, message: 'Boeking heeft geen pelgrimrijen' });
  }
  const duplicates = findDuplicateEmails(group);
  for (const email of duplicates) {
    issues.push({
      reference: group.reference,
      message: `Dubbel e-mailadres "${email}" binnen dezelfde boeking`,
    });
  }
  return issues;
}

export function validateGroups(groups: BookingGroup[]): GroupValidationIssue[] {
  return groups.flatMap(validateGroup);
}
