/*
 * (C) 2026. - Rafael Urben
 */
import { NavLink, Outlet } from "react-router-dom";
import { DoorOpenIcon, Music2Icon, ShieldIcon, UsersIcon } from "lucide-react";
import { cn } from "@/shadcn/lib/utils.ts";
import { Separator } from "@/shadcn/components/ui/separator.tsx";

const adminNavItems = [
  { to: "/admin/users", label: "Users", icon: UsersIcon },
  { to: "/admin/pieces", label: "Pieces", icon: Music2Icon },
  { to: "/admin/rooms", label: "Rooms", icon: DoorOpenIcon },
] as const;

export default function AdminLayout() {
  return (
    <div className="flex flex-col gap-6 p-2 pt-0">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <ShieldIcon className="size-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Administration</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Inspect all users, pieces, and rooms, and restore deleted resources.
        </p>
      </div>

      <nav
        aria-label="Admin sections"
        className="flex flex-wrap items-center gap-2"
      >
        {adminNavItems.map(({ to, label, icon: Icon }) => (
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
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <Separator />

      <Outlet />
    </div>
  );
}
