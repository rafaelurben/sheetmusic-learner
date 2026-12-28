/*
 * (C) 2026. - Rafael Urben
 */
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { DoorOpenIcon, Music2Icon, ShieldIcon, UsersIcon } from "lucide-react";
import { cn } from "@/shadcn/lib/utils.ts";
import { Separator } from "@/shadcn/components/ui/separator.tsx";

const adminNavItems = [
  { to: "/admin/users", labelKey: "navigation.users", icon: UsersIcon },
  { to: "/admin/pieces", labelKey: "navigation.pieces", icon: Music2Icon },
  { to: "/admin/rooms", labelKey: "navigation.rooms", icon: DoorOpenIcon },
] as const;

export default function AdminLayout() {
  const { t } = useTranslation(["admin", "common"]);

  return (
    <div className="flex flex-col gap-6 p-2 pt-0">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <ShieldIcon className="size-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">
            {t("common:navigation.administration")}
          </h1>
        </div>
        <p className="text-sm text-muted-foreground">
          {t("layout.description")}
        </p>
      </div>

      <nav
        aria-label={t("layout.navAriaLabel")}
        className="flex flex-wrap items-center gap-2"
      >
        {adminNavItems.map(({ to, labelKey, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )
            }
          >
            <Icon className="size-4" />
            <span>{t(labelKey, { ns: "common" })}</span>
          </NavLink>
        ))}
      </nav>

      <Separator />

      <Outlet />
    </div>
  );
}
