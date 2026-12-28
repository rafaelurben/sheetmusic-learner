/*
 * (C) 2026. - Rafael Urben
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguagesIcon } from "lucide-react";
import { Button } from "@/shadcn/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/shadcn/components/ui/dropdown-menu";
import {
  getBrowserDetectedLanguage,
  getLanguagePreference,
  type LanguagePreference,
  setLanguagePreference,
} from "@/i18n";

function useLanguagePreferenceState() {
  const { t } = useTranslation("common");
  const [preference, setPreference] = useState<LanguagePreference>(() =>
    getLanguagePreference(),
  );

  const detected = getBrowserDetectedLanguage();
  const detectedLabel = t(`language.${detected}`);

  const handleSelect = (value: string) => {
    const next = value as LanguagePreference;
    setPreference(next);
    void setLanguagePreference(next);
  };

  return { t, preference, detectedLabel, handleSelect };
}

export function LanguageDropdownSubMenu() {
  const { t, preference, detectedLabel, handleSelect } =
    useLanguagePreferenceState();

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <LanguagesIcon />
        {t("language.label")}
      </DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={preference}
            onValueChange={handleSelect}
          >
            <DropdownMenuRadioItem value="system">
              {t("language.system", { detected: detectedLabel })}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="en">
              {t("language.en")}
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="de">
              {t("language.de")}
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  );
}

export function LanguageSwitcherButton() {
  const { t, preference, detectedLabel, handleSelect } =
    useLanguagePreferenceState();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" aria-label={t("language.label")}>
          <LanguagesIcon className="size-4" />
          <span>{t("language.label")}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={preference} onValueChange={handleSelect}>
          <DropdownMenuRadioItem value="system">
            {t("language.system", { detected: detectedLabel })}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="en">
            {t("language.en")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="de">
            {t("language.de")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
