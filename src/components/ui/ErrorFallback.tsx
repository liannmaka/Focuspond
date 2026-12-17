"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import Button from "@/components/ui/Button";

type ErrorFallbackProps = {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  /**
   * Overrides the generic copy. Segments pass a catalog string, never a
   * literal: this component renders on both sides of the locale switch.
   */
  description?: string;
};

/**
 * Shared UI for App Router `error.tsx` boundaries. Error boundaries must be
 * Client Components, so this file carries the "use client" directive and the
 * per-segment `error.tsx` files simply render it.
 */
const ErrorFallback: React.FC<ErrorFallbackProps> = ({
  error,
  reset,
  title,
  description,
}) => {
  const t = useTranslations("common.error");

  useEffect(() => {
    // Surface the error for observability (swap for a real logger later).
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-sora text-2xl font-semibold">
        {title ?? t("title")}
      </h1>
      <p className="max-w-md text-sm text-ink-muted">
        {description ?? t("body")}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Button
          onClick={reset}
          variant="primary"
        >
          {t("retry")}
        </Button>
        <Button
          href="/"
          variant="outline"
        >
          {t("home")}
        </Button>
      </div>
    </div>
  );
};

export default ErrorFallback;
