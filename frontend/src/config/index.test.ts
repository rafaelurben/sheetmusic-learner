import { describe, expect, it, vi } from "vitest";

describe("loadConfig", () => {
  it("parses and logs backendVersion from frontend config", async () => {
    vi.resetModules();
    const { PublicApi } = await import("@/api/generated/openapi");
    const { loadConfig } = await import("./index");

    const apiSpy = vi
      .spyOn(PublicApi.prototype, "getFrontendConfig")
      .mockResolvedValue({
        backendVersion: "1.2.3-SNAPSHOT",
        oidc: {
          issuer: "http://localhost:4011",
          clientId: "test-client",
          scope: "openid",
        },
      });
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {
      // suppress log output during test
    });

    const loaded = await loadConfig();

    expect(apiSpy).toHaveBeenCalledOnce();
    expect(loaded.backendVersion).toBe("1.2.3-SNAPSHOT");
    expect(infoSpy).toHaveBeenCalledWith("Backend version: 1.2.3-SNAPSHOT");
  });

  it("exposes a valid frontend version constant", () => {
    expect(__APP_VERSION__).toMatch(/^\d+\.\d+\.\d+(-SNAPSHOT)?$/);
  });
});
