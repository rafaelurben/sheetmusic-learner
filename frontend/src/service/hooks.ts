/*
 * (C) 2026. - Rafael Urben
 */
import { useMemo } from "react";
import { useAuth } from "react-oidc-context";
import { isAdminUser } from "@/service/authUtils.ts";

/**
 * Get a list of objects sorted by their position attribute
 */
export function useSorted<T extends { position: number }>(objects?: T[]): T[] {
  return useMemo(
    () =>
      [...(objects ?? [])].sort(
        (left, right) => left.position - right.position,
      ),
    [objects],
  );
}

/**
 * Returns whether the currently authenticated user has the ADMIN OIDC role.
 */
export function useIsAdmin(): boolean {
  const auth = useAuth();
  return useMemo(() => isAdminUser(auth.user), [auth.user]);
}
