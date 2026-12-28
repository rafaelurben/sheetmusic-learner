/*
 * (C) 2026. - Rafael Urben
 */

import { useTranslation } from "react-i18next";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/shadcn/components/ui/popover.tsx";

interface Props {
  title: string;
  description?: string;
  action: () => void;
  disabled?: boolean;
  variant?: "outline" | "destructive" | "ghost";
  size?: "small" | "normal";
}

export default function DeleteButton({
  title,
  description,
  action,
  disabled = false,
  variant = "outline",
  size = "small",
}: Readonly<Props>) {
  const { t } = useTranslation(["home", "common"]);
  const resolvedDescription = description
    ? `${description}.`
    : t("home:deleteButton.defaultDescription");

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant={variant}
          size={size == "small" ? "icon-sm" : "icon"}
          disabled={disabled}
          className={
            variant == "outline" || variant == "ghost"
              ? "text-destructive"
              : undefined
          }
        >
          <Trash2Icon />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <PopoverHeader>
          <PopoverTitle>{title}</PopoverTitle>
          <PopoverDescription>{resolvedDescription}</PopoverDescription>
        </PopoverHeader>

        <Button
          variant="destructive"
          onClick={action}
          size="sm"
          className="mt-2"
        >
          <Trash2Icon />
          <span>{t("common:actions.delete")}</span>
        </Button>
      </PopoverContent>
    </Popover>
  );
}
