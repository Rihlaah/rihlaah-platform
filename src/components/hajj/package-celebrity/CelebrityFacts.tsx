import type { Fact } from '@/lib/services/hajj-package/page/package-summary-facts';

/** Label and value rows; a dash where nothing was given. */
export default function CelebrityFacts({ facts }: { facts: Fact[] }) {
  return (
    <dl className="flex flex-col gap-2.5">
      {facts.map(([term, value]) => (
        <div key={term} className="grid gap-x-6 md:grid-cols-[30%_1fr]">
          <dt className="text-sm leading-6 text-[var(--hajj-muted)]">{term}</dt>
          <dd className="font-medium break-words text-[var(--hajj-ink)]">
            <bdi>{value || '—'}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}
