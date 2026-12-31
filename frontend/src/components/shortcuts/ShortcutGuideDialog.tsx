/*
 * (C) 2026. - Rafael Urben
 */
import { Fragment, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { Separator } from "@/shadcn/components/ui/separator.tsx";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Kbd, KbdGroup } from "@/shadcn/components/ui/kbd.tsx";
import { useMainStore } from "@/zustand/mainStore.ts";
import {
  formatKeyToken,
  isMacPlatform,
  SHORTCUT_DEFINITIONS,
  type ShortcutDefinition,
  type ShortcutScope,
} from "@/service/shortcuts/shortcutRegistry.ts";
import { cn } from "@/shadcn/lib/utils.ts";

const SCOPE_TITLE_KEYS: Record<ShortcutScope, string> = {
  global: "scopes.global",
  "viewer-playback": "scopes.viewerPlayback",
  "viewer-view": "scopes.viewerView",
  room: "scopes.room",
  piece: "scopes.piece",
};

function ShortcutKeys({
  keyGroups,
  isMac,
  labels,
}: Readonly<{
  keyGroups: ShortcutDefinition["keyGroups"];
  isMac: boolean;
  labels: { space: string; esc: string; or: string };
}>) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {keyGroups.map((group, groupIndex) => (
        <Fragment key={group.join("+")}>
          {groupIndex > 0 && (
            <span className="text-xs text-muted-foreground">{labels.or}</span>
          )}
          <KbdGroup>
            {group.map((token, tokenIndex) => (
              <Fragment key={`${token}-${String(tokenIndex)}`}>
                {tokenIndex > 0 && (
                  <span className="text-xs text-muted-foreground">+</span>
                )}
                <Kbd>{formatKeyToken(token, isMac, labels)}</Kbd>
              </Fragment>
            ))}
          </KbdGroup>
        </Fragment>
      ))}
    </div>
  );
}

function ShortcutScopeSection({
  scope,
  items,
  isReadonlyPlayback,
  isMac,
  keyLabels,
}: Readonly<{
  scope: ShortcutScope;
  items: readonly ShortcutDefinition[];
  isReadonlyPlayback: boolean;
  isMac: boolean;
  keyLabels: { space: string; esc: string; or: string };
}>) {
  const { t } = useTranslation("shortcuts");

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t(SCOPE_TITLE_KEYS[scope] as never)}
        </h3>
        {isReadonlyPlayback && (
          <Badge variant="secondary" className="text-[10px]">
            {t("guide.editorOnly")}
          </Badge>
        )}
      </div>
      <div className="flex flex-col gap-1">
        {items.map((shortcut) => (
          <div
            key={shortcut.id}
            className={cn(
              "flex items-center justify-between gap-3 rounded-md px-1 py-0.5 text-sm",
              isReadonlyPlayback && "opacity-60",
            )}
          >
            <span>{t(`actions.${shortcut.id}` as never)}</span>
            <ShortcutKeys
              keyGroups={shortcut.keyGroups}
              isMac={isMac}
              labels={keyLabels}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ShortcutGuideDialog() {
  const { t } = useTranslation("shortcuts");
  const open = useMainStore((s) => s.shortcutGuideOpen);
  const setOpen = useMainStore((s) => s.setShortcutGuideOpen);
  const activeViewerMode = useMainStore((s) => s.activeViewerMode);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const isMac = useMemo(() => isMacPlatform(), []);
  const keyLabels = useMemo(
    () => ({
      space: t("keys.space"),
      esc: t("keys.esc"),
      or: t("keys.or"),
    }),
    [t],
  );

  const byScope = useMemo(() => {
    const map = new Map<ShortcutScope, ShortcutDefinition[]>();
    for (const def of SHORTCUT_DEFINITIONS) {
      const list = map.get(def.scope) ?? [];
      list.push(def);
      map.set(def.scope, list);
    }
    return map;
  }, []);

  // Balanced two-column layout: 11 items in viewer-playback, 11 items across the remaining scopes.
  const leftScopes: readonly ShortcutScope[] =
    activeViewerMode === "none"
      ? ["global", "piece", "room", "viewer-view"]
      : ["viewer-playback"];
  const rightScopes: readonly ShortcutScope[] =
    activeViewerMode === "none"
      ? ["viewer-playback"]
      : ["viewer-view", "global", "room", "piece"];

  const renderColumn = (scopes: readonly ShortcutScope[]) => (
    <div className="flex flex-col gap-3">
      {scopes.map((scope, index) => {
        const items = byScope.get(scope) ?? [];
        if (items.length === 0) return null;
        return (
          <Fragment key={scope}>
            {index > 0 && <Separator />}
            <ShortcutScopeSection
              scope={scope}
              items={items}
              isReadonlyPlayback={
                scope === "viewer-playback" && activeViewerMode === "readonly"
              }
              isMac={isMac}
              keyLabels={keyLabels}
            />
          </Fragment>
        );
      })}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        className="sm:max-w-3xl"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          scrollContainerRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("guide.title")}</DialogTitle>
          <DialogDescription>{t("guide.description")}</DialogDescription>
        </DialogHeader>

        <div
          ref={scrollContainerRef}
          tabIndex={0}
          className="grid max-h-[75vh] grid-cols-1 gap-6 overflow-y-auto pr-1 outline-none md:grid-cols-2"
        >
          {renderColumn(leftScopes)}
          {renderColumn(rightScopes)}
        </div>
      </DialogContent>
    </Dialog>
  );
}
