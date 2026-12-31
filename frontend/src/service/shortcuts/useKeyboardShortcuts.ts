/*
 * (C) 2026. - Rafael Urben
 */
import { useEffect, useRef } from "react";

export interface KeyboardShortcutBinding {
  /** Keys matched against event.key (single letters a-z are matched case-insensitively). */
  keys: readonly string[];
  onTrigger: (event: KeyboardEvent) => void;
  /** Whether to call event.preventDefault() when triggered. Defaults to true. */
  preventDefault?: boolean;
  /** Allow triggering while focus is inside an editable field. Defaults to false. */
  allowInEditable?: boolean;
  /**
   * Yield to focused interactive elements (buttons, switches, sliders, links, etc.).
   * Defaults to true when matching Space (" ") or Enter, false otherwise.
   */
  yieldToInteractive?: boolean;
  /** Whether this individual binding is currently active. Defaults to true. */
  enabled?: boolean;
}

export interface UseKeyboardShortcutsOptions {
  enabled?: boolean;
  /** Skip handling when a modal dialog ([role="dialog"|"alertdialog"][data-state="open"]) is open. */
  ignoreWhenDialogOpen?: boolean;
}

const SINGLE_LETTER_RE = /^[a-z]$/i;
const SYMBOL_KEY_RE = /^[^a-z0-9\s]$/i;

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  return (
    target.closest(
      '[contenteditable="true"], [role="textbox"], [role="searchbox"]',
    ) !== null
  );
}

export function isInteractiveControlTarget(
  target: EventTarget | null,
): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  return (
    target.closest(
      'button, a[href], summary, [role="button"], [role="switch"], [role="slider"], [role="combobox"], [role="menuitem"], [role="option"], [role="tab"]',
    ) !== null
  );
}

export function hasOpenModalDialog(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return (
    document.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
    ) !== null
  );
}

/**
 * Checks whether modifier keys disqualify a single-key shortcut.
 * For symbol keys (e.g. "?", "[", "]", "+", "-", ",", "."), AltGr (Ctrl+Alt on
 * Windows/Linux) and Option (Alt on macOS) are allowed so layouts like Swiss
 * German (de-CH) can type "[" and "]" via AltGr+ü/¨ or Option+5/6.
 */
export function hasDisallowedModifiers(
  event: KeyboardEvent,
  matchedKey: string,
): boolean {
  if (event.metaKey) {
    return true;
  }

  const isSymbolKey = SYMBOL_KEY_RE.test(matchedKey);
  if (isSymbolKey) {
    // Allow plain Alt (macOS Option) and Ctrl+Alt (Windows/Linux AltGr),
    // but block pure Ctrl+<symbol> shortcuts (e.g. Ctrl+Plus zoom).
    if (event.ctrlKey && !event.altKey) {
      return true;
    }
    return false;
  }

  // Letters, digits, Space, Arrow keys: block Ctrl and Alt.
  return event.ctrlKey || event.altKey;
}

export function matchShortcutKey(
  event: KeyboardEvent,
  keys: readonly string[],
): string | null {
  for (const key of keys) {
    if (SINGLE_LETTER_RE.test(key)) {
      if (!event.shiftKey && event.key.toLowerCase() === key.toLowerCase()) {
        return key;
      }
    } else if (event.key === key) {
      return key;
    }
  }
  return null;
}

export function useKeyboardShortcuts(
  bindings: readonly KeyboardShortcutBinding[],
  options?: UseKeyboardShortcutsOptions,
): void {
  const enabled = options?.enabled ?? true;
  const ignoreWhenDialogOpen = options?.ignoreWhenDialogOpen ?? false;

  const bindingsRef = useRef(bindings);
  useEffect(() => {
    bindingsRef.current = bindings;
  }, [bindings]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) {
        return;
      }

      if (ignoreWhenDialogOpen && hasOpenModalDialog()) {
        return;
      }

      const editable = isEditableTarget(event.target);
      const interactive = isInteractiveControlTarget(event.target);

      for (const binding of bindingsRef.current) {
        if (binding.enabled === false) {
          continue;
        }

        const matchedKey = matchShortcutKey(event, binding.keys);
        if (matchedKey === null) {
          continue;
        }

        if (hasDisallowedModifiers(event, matchedKey)) {
          continue;
        }

        if (editable && !binding.allowInEditable) {
          continue;
        }

        const shouldYieldToInteractive =
          binding.yieldToInteractive ??
          (matchedKey === " " || matchedKey === "Enter");
        if (interactive && shouldYieldToInteractive) {
          continue;
        }

        if (binding.preventDefault ?? true) {
          event.preventDefault();
        }
        binding.onTrigger(event);
        return;
      }
    };

    globalThis.addEventListener("keydown", handleKeyDown);
    return () => {
      globalThis.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled, ignoreWhenDialogOpen]);
}
