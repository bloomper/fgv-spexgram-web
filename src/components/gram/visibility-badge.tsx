import { useTranslations } from "next-intl";
import { Globe, Lock, UserCheck, Users } from "lucide-react";
import { Badge } from "@bloomper/fgv-web-ui/ui/badge";
import type { Visibility } from "@/gql/graphql";

/**
 * Who sees an album or item, as a small badge: shown to editors, and to members for what is public or only for those
 * active in the spex.
 */
export function VisibilityBadge({ visibility, className }: { visibility: Visibility; className?: string }) {
  const t = useTranslations("Visibility");
  const Icon =
    visibility === "PUBLIC" ? Globe : visibility === "MEMBERS" ? Users : visibility === "PARTICIPANTS" ? UserCheck : Lock;

  return (
    <Badge
      variant={visibility === "UNPUBLISHED" ? "destructive" : visibility === "PUBLIC" ? "default" : "secondary"}
      className={className}
    >
      <Icon aria-hidden /> {t(visibility)}
    </Badge>
  );
}
