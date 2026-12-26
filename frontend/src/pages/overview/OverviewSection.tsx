/*
 * (C) 2026. - Rafael Urben
 */
import type { ReactNode } from "react";
import { PermissionType } from "@/api/generated/openapi";
import { Badge } from "@/shadcn/components/ui/badge.tsx";
import { Button } from "@/shadcn/components/ui/button.tsx";
import { Card, CardContent, CardHeader } from "@/shadcn/components/ui/card.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shadcn/components/ui/empty.tsx";
import { Skeleton } from "@/shadcn/components/ui/skeleton.tsx";
import type { RoleFilter } from "@/pages/overview/overviewUtils.ts";

interface OverviewSectionProps {
  title: string;
  description: string;
  count: number;
  isLoaded: boolean;
  isEmpty: boolean;
  isFiltered: boolean;
  emptyIcon: ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  filteredEmptyDescription: string;
  emptyAction?: ReactNode;
  headerAction?: ReactNode;
  sectionId?: string;
  children: ReactNode;
}

export function OverviewSection({
  title,
  description,
  count,
  isLoaded,
  isEmpty,
  isFiltered,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  filteredEmptyDescription,
  emptyAction,
  headerAction,
  sectionId,
  children,
}: Readonly<OverviewSectionProps>) {
  return (
    <section
      id={sectionId}
      aria-labelledby={sectionId ? `${sectionId}-heading` : undefined}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <h2
              id={sectionId ? `${sectionId}-heading` : undefined}
              className="text-lg font-semibold tracking-tight"
            >
              {title}
            </h2>
            {isLoaded ? (
              <Badge variant="secondary" aria-label={`${count} items`}>
                {count}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {headerAction ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {headerAction}
          </div>
        ) : null}
      </div>

      {!isLoaded ? (
        <div
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
        >
          {[0, 1, 2].map((index) => (
            <Card key={index}>
              <CardHeader className="gap-2">
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-4 w-1/3" />
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isEmpty ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">{emptyIcon}</EmptyMedia>
            <EmptyTitle>{emptyTitle}</EmptyTitle>
            <EmptyDescription>
              {isFiltered ? filteredEmptyDescription : emptyDescription}
            </EmptyDescription>
          </EmptyHeader>
          {!isFiltered && emptyAction ? (
            <EmptyContent>{emptyAction}</EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {children}
        </div>
      )}
    </section>
  );
}

const ROLE_FILTER_OPTIONS: { value: RoleFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: PermissionType.Owner, label: "Owner" },
  { value: PermissionType.Editor, label: "Editor" },
  { value: PermissionType.Reader, label: "Reader" },
];

interface RoleFilterButtonsProps {
  value: RoleFilter;
  onChange: (next: RoleFilter) => void;
}

export function RoleFilterButtons({
  value,
  onChange,
}: Readonly<RoleFilterButtonsProps>) {
  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label="Filter by role"
    >
      {ROLE_FILTER_OPTIONS.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="sm"
          variant={value === option.value ? "default" : "outline"}
          aria-pressed={value === option.value}
          onClick={() => {
            onChange(option.value);
          }}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}
