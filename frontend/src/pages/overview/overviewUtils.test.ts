/*
 * (C) 2026. - Rafael Urben
 */
import { describe, expect, it } from "vitest";
import { PermissionType } from "@/api/generated/openapi";
import {
  filterByRole,
  getPermissionLabel,
  getVisibilityInfo,
  matchesSearch,
  partitionByAccess,
} from "@/pages/overview/overviewUtils.ts";

describe("overviewUtils", () => {
  it("partitions items into directAccess and publicDiscoverable without duplicates and sorts by title", () => {
    const items = [
      {
        id: "1",
        title: "Zebra Public",
        isPublic: true,
        isDiscoverable: true,
        userPermissionType: undefined,
      },
      {
        id: "2",
        title: "Beta Owned Discoverable",
        isPublic: true,
        isDiscoverable: true,
        userPermissionType: PermissionType.Owner,
      },
      {
        id: "3",
        title: "Alpha Private Editor",
        isPublic: false,
        isDiscoverable: false,
        userPermissionType: PermissionType.Editor,
      },
      {
        id: "4",
        title: "Gamma Unlisted Reader",
        isPublic: true,
        isDiscoverable: false,
        userPermissionType: PermissionType.Reader,
      },
      {
        id: "5",
        title: "Hidden Unlisted",
        isPublic: true,
        isDiscoverable: false,
        userPermissionType: undefined,
      },
      {
        id: "6",
        title: "Alpha Public",
        isPublic: true,
        isDiscoverable: true,
        userPermissionType: undefined,
      },
    ];

    const { directAccess, publicDiscoverable } = partitionByAccess(items);

    expect(directAccess.map((item) => item.id)).toEqual(["3", "2", "4"]);
    expect(publicDiscoverable.map((item) => item.id)).toEqual(["6", "1"]);
  });

  it("filters items by role", () => {
    const items = [
      { id: "1", userPermissionType: PermissionType.Owner },
      { id: "2", userPermissionType: PermissionType.Editor },
      { id: "3", userPermissionType: PermissionType.Reader },
    ];

    expect(filterByRole(items, "ALL").map((item) => item.id)).toEqual([
      "1",
      "2",
      "3",
    ]);
    expect(
      filterByRole(items, PermissionType.Owner).map((item) => item.id),
    ).toEqual(["1"]);
    expect(
      filterByRole(items, PermissionType.Editor).map((item) => item.id),
    ).toEqual(["2"]);
    expect(
      filterByRole(items, PermissionType.Reader).map((item) => item.id),
    ).toEqual(["3"]);
  });

  it("matches search case-insensitively and ignores whitespace-only queries", () => {
    expect(matchesSearch(["Moonlight Sonata", "Beethoven"], "")).toBe(true);
    expect(matchesSearch(["Moonlight Sonata", "Beethoven"], "   ")).toBe(true);
    expect(matchesSearch(["Moonlight Sonata", "Beethoven"], "beeth")).toBe(
      true,
    );
    expect(matchesSearch([null, undefined, "Chopin"], "chop")).toBe(true);
    expect(matchesSearch(["Moonlight Sonata", "Beethoven"], "mozart")).toBe(
      false,
    );
  });

  it("returns permission labels and visibility info", () => {
    expect(getPermissionLabel(PermissionType.Owner)).toBe("Owner");
    expect(getPermissionLabel(PermissionType.Editor)).toBe("Editor");
    expect(getPermissionLabel(PermissionType.Reader)).toBe("Reader");

    expect(getVisibilityInfo(false, false)).toEqual({
      kind: "private",
      label: "Private",
    });
    expect(getVisibilityInfo(true, false)).toEqual({
      kind: "unlisted",
      label: "Unlisted",
    });
    expect(getVisibilityInfo(true, true)).toEqual({
      kind: "discoverable",
      label: "Discoverable",
    });
  });
});
