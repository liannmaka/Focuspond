import { getTranslations } from "next-intl/server";
import Button from "@/components/ui/Button";

export default async function NotFound() {
  const t = await getTranslations("common.notFound");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-sora text-5xl font-bold">404</p>
      <h1 className="font-sora text-2xl font-semibold">{t("title")}</h1>
      <p className="max-w-md text-sm text-ink-muted">{t("body")}</p>
      <Button
        href="/"
        variant="primary"
        className="mt-2"
      >
        {t("home")}
      </Button>
    </div>
  );
}
