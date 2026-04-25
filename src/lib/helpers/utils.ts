// Utility functions for the Rihlaah MVP

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString('nl-NL', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatTime(date: Date | string): string {
  return new Date(date).toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const BASE_36 = 36;
const ID_LENGTH = 9;

export function generateId(): string {
  return Math.random().toString(BASE_36).substr(2, ID_LENGTH);
}
