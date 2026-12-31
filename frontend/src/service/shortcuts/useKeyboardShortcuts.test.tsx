/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type KeyboardShortcutBinding,
  useKeyboardShortcuts,
  type UseKeyboardShortcutsOptions,
} from "./useKeyboardShortcuts.ts";

function TestHarness({
  bindings,
  options,
}: Readonly<{
  bindings: readonly KeyboardShortcutBinding[];
  options?: UseKeyboardShortcutsOptions;
}>) {
  useKeyboardShortcuts(bindings, options);
  return (
    <div>
      <input type="text" data-testid="input" />
      <textarea data-testid="textarea" />
      <select data-testid="select">
        <option value="a">A</option>
      </select>
      <button type="button" data-testid="button">
        Click
      </button>
      <div role="switch" aria-checked="false" tabIndex={0} data-testid="switch">
        Toggle
      </div>
    </div>
  );
}

describe("useKeyboardShortcuts", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderHarness(
    bindings: readonly KeyboardShortcutBinding[],
    options?: UseKeyboardShortcutsOptions,
  ) {
    act(() => {
      root.render(<TestHarness bindings={bindings} options={options} />);
    });
  }

  function dispatchKey(
    target: EventTarget,
    key: string,
    init: KeyboardEventInit = {},
  ) {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    });
    act(() => {
      target.dispatchEvent(event);
    });
    return event;
  }

  it("triggers single-letter shortcuts case-insensitively without Shift", () => {
    const onPlay = vi.fn();
    renderHarness([{ keys: ["p"], onTrigger: onPlay }]);

    dispatchKey(document.body, "p");
    expect(onPlay).toHaveBeenCalledTimes(1);

    // Shift+P should not trigger lowercase letter binding
    dispatchKey(document.body, "P", { shiftKey: true });
    expect(onPlay).toHaveBeenCalledTimes(1);
  });

  it("blocks all single-key shortcuts when focus is in an editable element", () => {
    const onPlay = vi.fn();
    const onGuide = vi.fn();
    renderHarness([
      { keys: ["p", " "], onTrigger: onPlay },
      { keys: ["?"], onTrigger: onGuide },
    ]);

    const input = container.querySelector('[data-testid="input"]');
    const textarea = container.querySelector('[data-testid="textarea"]');
    const select = container.querySelector('[data-testid="select"]');
    expect(input).not.toBeNull();
    expect(textarea).not.toBeNull();
    expect(select).not.toBeNull();
    if (!input || !textarea || !select) return;

    dispatchKey(input, "p");
    dispatchKey(input, " ");
    dispatchKey(input, "?", { shiftKey: true });
    dispatchKey(textarea, "p");
    dispatchKey(select, "p");

    expect(onPlay).not.toHaveBeenCalled();
    expect(onGuide).not.toHaveBeenCalled();
  });

  it("yields Space to focused buttons and switches while still allowing letter shortcuts like p", () => {
    const onPlay = vi.fn();
    renderHarness([{ keys: ["p", " "], onTrigger: onPlay }]);

    const button = container.querySelector('[data-testid="button"]');
    const switchEl = container.querySelector('[data-testid="switch"]');
    expect(button).not.toBeNull();
    expect(switchEl).not.toBeNull();
    if (!button || !switchEl) return;

    // Space on focused button/switch should NOT trigger play
    const spaceButtonEvent = dispatchKey(button, " ");
    const spaceSwitchEvent = dispatchKey(switchEl, " ");
    expect(onPlay).not.toHaveBeenCalled();
    expect(spaceButtonEvent.defaultPrevented).toBe(false);
    expect(spaceSwitchEvent.defaultPrevented).toBe(false);

    // 'p' on focused button SHOULD trigger play
    const pButtonEvent = dispatchKey(button, "p");
    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(pButtonEvent.defaultPrevented).toBe(true);
  });

  it("supports Swiss German AltGr (Ctrl+Alt) and macOS Option (Alt) for symbol keys like [ and ]", () => {
    const onSpeedDown = vi.fn();
    const onSpeedUp = vi.fn();
    const onGuide = vi.fn();
    renderHarness([
      { keys: ["[", "-"], onTrigger: onSpeedDown },
      { keys: ["]", "+"], onTrigger: onSpeedUp },
      { keys: ["?"], onTrigger: onGuide },
    ]);

    // Windows/Linux Swiss German AltGr + ü -> "[" (ctrlKey + altKey)
    dispatchKey(document.body, "[", { ctrlKey: true, altKey: true });
    expect(onSpeedDown).toHaveBeenCalledTimes(1);

    // macOS Swiss German Option + 6 -> "]" (altKey)
    dispatchKey(document.body, "]", { altKey: true });
    expect(onSpeedUp).toHaveBeenCalledTimes(1);

    // Swiss German Shift + ' -> "?" (shiftKey)
    dispatchKey(document.body, "?", { shiftKey: true });
    expect(onGuide).toHaveBeenCalledTimes(1);

    // Pure Ctrl+[ or Cmd+] must still be blocked
    dispatchKey(document.body, "[", { ctrlKey: true });
    dispatchKey(document.body, "]", { metaKey: true });
    expect(onSpeedDown).toHaveBeenCalledTimes(1);
    expect(onSpeedUp).toHaveBeenCalledTimes(1);
  });

  it("blocks letter shortcuts when Ctrl, Meta, or Alt are held", () => {
    const onPlay = vi.fn();
    renderHarness([{ keys: ["p"], onTrigger: onPlay }]);

    dispatchKey(document.body, "p", { ctrlKey: true });
    dispatchKey(document.body, "p", { metaKey: true });
    dispatchKey(document.body, "p", { altKey: true });

    expect(onPlay).not.toHaveBeenCalled();
  });

  it("skips shortcuts when ignoreWhenDialogOpen is true and a dialog is open", () => {
    const onOpenPlayer = vi.fn();
    renderHarness([{ keys: ["p"], onTrigger: onOpenPlayer }], {
      ignoreWhenDialogOpen: true,
    });

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.dataset.state = "open";
    document.body.appendChild(dialog);

    try {
      dispatchKey(document.body, "p");
      expect(onOpenPlayer).not.toHaveBeenCalled();

      dialog.dataset.state = "closed";
      dispatchKey(document.body, "p");
      expect(onOpenPlayer).toHaveBeenCalledTimes(1);
    } finally {
      dialog.remove();
    }
  });
});
