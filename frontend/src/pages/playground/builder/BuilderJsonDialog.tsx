/*
 * (C) 2026. - Rafael Urben
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shadcn/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shadcn/components/ui/dialog.tsx";
import { CheckIcon, CopyIcon } from "lucide-react";
import { toast } from "sonner";
import type { PlaygroundScoreState } from "./localStructureReducer.ts";
import { reconcileBarsWithStructure } from "./scoreUtils.ts";

interface BuilderJsonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: PlaygroundScoreState;
  onApply: (nextState: PlaygroundScoreState) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePlaygroundJson(
  raw: string,
): { ok: true; state: PlaygroundScoreState } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid JSON",
    };
  }

  if (
    !isRecord(parsed) ||
    !isRecord(parsed.structure) ||
    !Array.isArray(parsed.bars)
  ) {
    return {
      ok: false,
      error: 'Expected an object with "structure" and "bars" fields.',
    };
  }

  const structure = parsed.structure;
  if (
    typeof structure.totalBars !== "number" ||
    structure.totalBars < 1 ||
    !Array.isArray(structure.meterChanges) ||
    !Array.isArray(structure.tempoEvents) ||
    !Array.isArray(structure.repeatRules) ||
    !Array.isArray(structure.pauseRules)
  ) {
    return {
      ok: false,
      error:
        'Invalid "structure": requires totalBars (>= 1), meterChanges, tempoEvents, repeatRules, and pauseRules.',
    };
  }

  const normalizedStructure: PlaygroundScoreState["structure"] = {
    schemaVersion:
      typeof structure.schemaVersion === "number" ? structure.schemaVersion : 1,
    version: typeof structure.version === "number" ? structure.version : 1,
    totalBars: Math.floor(structure.totalBars),
    meterChanges:
      structure.meterChanges as PlaygroundScoreState["structure"]["meterChanges"],
    tempoEvents:
      structure.tempoEvents as PlaygroundScoreState["structure"]["tempoEvents"],
    repeatRules:
      structure.repeatRules as PlaygroundScoreState["structure"]["repeatRules"],
    pauseRules:
      structure.pauseRules as PlaygroundScoreState["structure"]["pauseRules"],
    sections: Array.isArray(structure.sections)
      ? (structure.sections as PlaygroundScoreState["structure"]["sections"])
      : [],
  };

  const rawBars = parsed.bars as PlaygroundScoreState["bars"];
  const reconciledBars = reconcileBarsWithStructure(
    rawBars,
    normalizedStructure,
  );

  return {
    ok: true,
    state: {
      structure: normalizedStructure,
      bars: reconciledBars,
    },
  };
}

function BuilderJsonDialogBody({
  state,
  onApply,
  onClose,
}: Readonly<{
  state: PlaygroundScoreState;
  onApply: (nextState: PlaygroundScoreState) => void;
  onClose: () => void;
}>) {
  const { t } = useTranslation(["playground", "common"]);
  const [jsonText, setJsonText] = useState(() =>
    JSON.stringify(state, null, 2),
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      toast.success(t("playground:builder.json.copied"));
      window.setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch {
      toast.error(t("playground:builder.json.copyFailed"));
    }
  };

  const handleApply = () => {
    const res = parsePlaygroundJson(jsonText);
    if (!res.ok) {
      setErrorMessage(res.error);
      return;
    }
    setErrorMessage(null);
    onApply(res.state);
    toast.success(t("playground:builder.json.applied"));
    onClose();
  };

  return (
    <>
      <div className="space-y-2 py-2">
        <textarea
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value);
            if (errorMessage) {
              setErrorMessage(null);
            }
          }}
          spellCheck={false}
          rows={18}
          aria-label={t("playground:builder.json.title")}
          className="w-full rounded-md border border-input bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {errorMessage && (
          <p className="text-xs font-medium text-destructive">{errorMessage}</p>
        )}
      </div>

      <DialogFooter className="flex-wrap gap-2 sm:justify-between">
        <Button
          type="button"
          variant="outline"
          className="gap-1.5"
          onClick={() => {
            void handleCopy();
          }}
        >
          {copied ? (
            <CheckIcon className="size-3.5" />
          ) : (
            <CopyIcon className="size-3.5" />
          )}
          {t("playground:builder.json.copy")}
        </Button>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common:actions.cancel")}
          </Button>
          <Button type="button" onClick={handleApply}>
            {t("playground:builder.json.apply")}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

export default function BuilderJsonDialog({
  open,
  onOpenChange,
  state,
  onApply,
}: Readonly<BuilderJsonDialogProps>) {
  const { t } = useTranslation("playground");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("builder.json.title")}</DialogTitle>
          <DialogDescription>{t("builder.json.description")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <BuilderJsonDialogBody
            state={state}
            onApply={onApply}
            onClose={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
