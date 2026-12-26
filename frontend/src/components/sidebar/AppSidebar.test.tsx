/*
 * (C) 2026. - Rafael Urben
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppSidebar } from "@/components/sidebar/AppSidebar.tsx";
import { SidebarProvider } from "@/shadcn/components/ui/sidebar.tsx";

const mockUseAuth = vi.fn();

vi.mock("react-oidc-context", () => ({
  useAuth: () => mockUseAuth() as unknown,
}));

vi.mock("@/components/dialogs/CreateRoomDialog.tsx", () => ({
  CreateRoomDialog: () => null,
}));

vi.mock("@/components/dialogs/CreatePieceDialog.tsx", () => ({
  CreatePieceDialog: () => null,
}));

vi.mock("@/components/sidebar/NavUser.tsx", () => ({
  NavUser: () => null,
}));

describe("AppSidebar admin link", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderSidebar() {
    act(() => {
      root.render(
        <MemoryRouter>
          <SidebarProvider>
            <AppSidebar />
          </SidebarProvider>
        </MemoryRouter>,
      );
    });
  }

  it("hides the Admin link for non-admin users", () => {
    mockUseAuth.mockReturnValue({
      user: {
        profile: {
          name: "Regular User",
          email: "user@example.test",
          roles: ["USER"],
        },
      },
    });

    renderSidebar();

    expect(container.querySelector('a[href="/admin"]')).toBeNull();
  });

  it("shows the Admin link for users with ADMIN role", () => {
    mockUseAuth.mockReturnValue({
      user: {
        profile: {
          name: "Admin User",
          email: "admin@example.test",
          roles: ["ADMIN"],
        },
      },
    });

    renderSidebar();

    const adminLink = container.querySelector('a[href="/admin"]');
    expect(adminLink).not.toBeNull();
    expect(adminLink?.textContent).toContain("Admin");
  });
});
