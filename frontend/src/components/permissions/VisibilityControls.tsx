/*
 * (C) 2026. - Rafael Urben
 */
import { useTranslation } from "react-i18next";
import { Label } from "@/shadcn/components/ui/label.tsx";
import { Switch } from "@/shadcn/components/ui/switch.tsx";
import {
  computeNextVisibility,
  type VisibilityState,
} from "@/service/permissionUtils.ts";

interface VisibilityControlsProps {
  idPrefix: string;
  resourceLabel: "piece" | "room";
  isPublic: boolean;
  isDiscoverable: boolean;
  editable: boolean;
  disabled?: boolean;
  onChange: (next: VisibilityState) => void;
}

export default function VisibilityControls({
  idPrefix,
  resourceLabel,
  isPublic,
  isDiscoverable,
  editable,
  disabled = false,
  onChange,
}: Readonly<VisibilityControlsProps>) {
  const { t } = useTranslation(["home", "common"]);
  const publicInputId = `${idPrefix}-is-public`;
  const discoverableInputId = `${idPrefix}-is-discoverable`;
  const current: VisibilityState = { isPublic, isDiscoverable };

  return (
    <div className="space-y-2">
      <div
        className={`flex items-center justify-between gap-3 rounded-md border p-3 ${
          isPublic
            ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
            : "border-green-300 bg-green-50 text-green-900 dark:border-green-700 dark:bg-green-950/40 dark:text-green-200"
        }`}
      >
        <Label
          htmlFor={publicInputId}
          className="flex flex-col items-start gap-0.5"
        >
          <span>
            {isPublic
              ? t("common:visibility.public")
              : t("common:visibility.private")}
          </span>
          <span className="text-xs font-normal italic">
            {isPublic
              ? t(`home:visibility.publicDescription.${resourceLabel}`)
              : t(`home:visibility.privateDescription.${resourceLabel}`)}
          </span>
        </Label>
        {editable && (
          <Switch
            id={publicInputId}
            checked={isPublic}
            disabled={disabled}
            onCheckedChange={(checked) => {
              onChange(computeNextVisibility(current, { isPublic: checked }));
            }}
          />
        )}
      </div>

      <div
        className={`flex items-center justify-between gap-3 rounded-md border p-3 ${
          isDiscoverable
            ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
            : "border-border bg-muted/40 text-foreground"
        }`}
      >
        <Label
          htmlFor={discoverableInputId}
          className="flex flex-col items-start gap-0.5"
        >
          <span>
            {isDiscoverable
              ? t("common:visibility.discoverable")
              : t("home:visibility.unlisted")}
          </span>
          <span className="text-xs font-normal italic">
            {isDiscoverable
              ? t(`home:visibility.discoverableDescription.${resourceLabel}`)
              : isPublic
                ? t("home:visibility.unlistedDescription")
                : t("home:visibility.discoverableRequiresPublic")}
          </span>
        </Label>
        {editable && (
          <Switch
            id={discoverableInputId}
            checked={isDiscoverable}
            disabled={disabled || !isPublic}
            onCheckedChange={(checked) => {
              onChange(
                computeNextVisibility(current, { isDiscoverable: checked }),
              );
            }}
          />
        )}
      </div>
    </div>
  );
}
