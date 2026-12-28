import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { publicMetadata } from "@/lib/gram/metadata.server";
import { SupportPage } from "@bloomper/fgv-web-ui/shell/support-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Support");

  return publicMetadata({ title: t("title"), description: t("description") });
}

export default async function Page() {
  await connection();

  return <SupportPage supportEmail={process.env.SUPPORT_EMAIL ?? ""} />;
}
