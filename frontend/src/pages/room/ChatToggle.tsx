/*
 * (C) 2026. - Rafael Urben
 */

import { Button } from "@/shadcn/components/ui/button.tsx";
import { Kbd } from "@/shadcn/components/ui/kbd.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/shadcn/components/ui/tooltip.tsx";
import { MessageSquareIcon } from "lucide-react";
import { useSidebar } from "@/shadcn/components/ui/sidebar.tsx";
import { useTranslation } from "react-i18next";

export default function ChatToggle() {
  const { t } = useTranslation("room");
  const { toggleSidebar } = useSidebar();

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          data-sidebar="trigger"
          data-slot="sidebar-trigger"
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => {
            toggleSidebar();
          }}
        >
          <MessageSquareIcon />
          <span className="sr-only">{t("chat.toggle")}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        <span>{t("chat.toggle")}</span>
        <Kbd>C</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}
