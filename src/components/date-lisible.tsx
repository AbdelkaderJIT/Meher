import { formatJour, formatJourCourt, type Jour } from "@/lib/dates";

/** "26 février" on screen; the full date for screen readers and on hover. */
export function DateLisible({ jour, reference }: { jour: Jour; reference: Jour }) {
  return (
    <time dateTime={jour} title={formatJour(jour)} className="whitespace-nowrap">
      <span aria-hidden="true">{formatJourCourt(jour, reference)}</span>
      <span className="sr-only">{formatJour(jour)}</span>
    </time>
  );
}
