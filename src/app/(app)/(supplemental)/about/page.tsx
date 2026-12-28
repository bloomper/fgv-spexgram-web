import type { Metadata } from "next";
import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { publicMetadata } from "@/lib/gram/metadata.server";
import { AboutPage } from "@bloomper/fgv-web-ui/shell/about-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("About");

  return publicMetadata({ title: t("title"), description: t("description") });
}

export default async function Page() {
  await connection();

  return <AboutPage feedbackEmail={process.env.FEEDBACK_EMAIL ?? ""} />;
}
