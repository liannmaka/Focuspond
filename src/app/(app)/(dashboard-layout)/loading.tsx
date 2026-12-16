import { getTranslations } from "next-intl/server";

/**
 * Route-level fallback for the dashboard segment.
 *
 * It was a bare `<div>Loading...</div>` left over from the scaffold: unstyled
 * black text in the corner of an otherwise finished page, and the only string
 * in the app that no locale could reach. A skeleton says the same thing
 * without any words at all, which is also this project's standing answer to a
 * query that has not resolved (see the `undefined` is not empty note in
 * CLAUDE.md). The label stays for screen readers, which get nothing from a
 * pulsing rectangle.
 */
export default async function Loading() {
  const t = await getTranslations("common.app");

  return (
    <div
      role="status"
      aria-label={t("loading")}
      className="flex-1 overflow-hidden"
    >
      <div className="border-b border-line bg-surface-overlay px-6 py-4">
        <span className="block h-5 w-28 animate-pulse rounded bg-ambient-soft" />
      </div>
      <div className="space-y-6 px-6 pt-6">
        <span className="block h-9 w-full animate-pulse rounded-lg bg-ambient-soft" />
        <span className="block h-24 w-full animate-pulse rounded-lg bg-ambient-soft" />
        <span className="block h-16 w-2/3 animate-pulse rounded-lg bg-ambient-soft" />
      </div>
    </div>
  );
}
