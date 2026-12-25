/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import VisibilityControls from "@/components/permissions/VisibilityControls.tsx";

describe("VisibilityControls", () => {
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

  it("disables discoverable switch when private", () => {
    act(() => {
      root.render(
        <VisibilityControls
          idPrefix="room"
          resourceLabel="room"
          isPublic={false}
          isDiscoverable={false}
          editable={true}
          onChange={vi.fn()}
        />,
      );
    });

    const publicSwitch = container.querySelector("#room-is-public");
    const discoverableSwitch = container.querySelector("#room-is-discoverable");

    expect(publicSwitch).not.toBeNull();
    expect(discoverableSwitch).not.toBeNull();
    expect(publicSwitch).toHaveAttribute("aria-checked", "false");
    expect(discoverableSwitch).toBeDisabled();
  });

  it("clears discoverable when turning off public", () => {
    const onChange = vi.fn();

    act(() => {
      root.render(
        <VisibilityControls
          idPrefix="piece"
          resourceLabel="piece"
          isPublic={true}
          isDiscoverable={true}
          editable={true}
          onChange={onChange}
        />,
      );
    });

    const publicSwitch =
      container.querySelector<HTMLButtonElement>("#piece-is-public");
    expect(publicSwitch).not.toBeNull();

    act(() => {
      publicSwitch?.click();
    });

    expect(onChange).toHaveBeenCalledWith({
      isPublic: false,
      isDiscoverable: false,
    });
  });

  it("hides switches when not editable", () => {
    act(() => {
      root.render(
        <VisibilityControls
          idPrefix="room"
          resourceLabel="room"
          isPublic={true}
          isDiscoverable={false}
          editable={false}
          onChange={vi.fn()}
        />,
      );
    });

    expect(container.querySelector("#room-is-public")).toBeNull();
    expect(container.querySelector("#room-is-discoverable")).toBeNull();
    expect(container.textContent).toContain("Public");
    expect(container.textContent).toContain("Unlisted");
  });
});
