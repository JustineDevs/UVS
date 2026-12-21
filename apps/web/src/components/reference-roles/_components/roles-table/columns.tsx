"use client";
"use no memo";

import type { ColumnDef } from "@tanstack/react-table";
import { CheckCircle2, CircleAlert, Copy, MoreVertical, Users } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import type { Role } from "./data";

function RoleStatusIndicator({ status }: { status: Role["status"] }) {
  const needsReview = status === "Needs review";
  const label = needsReview ? "Needs review" : "Active";
  const Icon = needsReview ? CircleAlert : CheckCircle2;

  return (
    <span className="group relative inline-flex">
      <span
        tabIndex={0}
        role="img"
        aria-label={`Role status: ${label}`}
        className={`grid size-8 place-items-center rounded-full border outline-none transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${needsReview ? "border-amber-200 bg-amber-50 text-amber-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}`}
      >
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 w-max max-w-52 -translate-x-1/2 rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        {needsReview ? "This role has unreviewed permission changes." : "This role is active and up to date."}
      </span>
    </span>
  );
}

export const rolesColumns: ColumnDef<Role>[] = [
  {
    id: "group",
    accessorKey: "group",
    filterFn: "equalsString",
    enableHiding: true,
  },
  {
    id: "search",
    accessorFn: (row) => [row.role, row.owner, ...row.permissionSets].join(" "),
    filterFn: "includesString",
    enableHiding: true,
  },
  {
    id: "role",
    accessorKey: "role",
    header: "Role",
    size: 140,
    minSize: 120,
    cell: ({ row }) => <span className="font-medium text-sm">{row.original.role}</span>,
  },
  {
    id: "accessLevel",
    accessorKey: "accessLevel",
    header: "Access level",
    size: 100,
    cell: ({ row }) => (
      <Badge className="rounded-sm" variant="outline">
        {row.original.accessLevel}
      </Badge>
    ),
  },
  {
    id: "users",
    accessorKey: "users",
    header: "Users",
    size: 70,
    cell: ({ row }) => <span className="text-sm">{row.original.users}</span>,
  },
  {
    id: "permissionSets",
    accessorFn: (row) => row.permissionSets.join(" "),
    header: "Permission sets",
    size: 220,
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center justify-start gap-2">
        {row.original.permissionSets.slice(0, 3).map((set) => (
          <Badge className="rounded-sm" variant="outline" key={set}>
            {set}
          </Badge>
        ))}
        {row.original.permissionSets.length > 3 ? (
          <span className="text-sm tabular-nums">+{row.original.permissionSets.length - 3}</span>
        ) : null}
      </div>
    ),
  },
  {
    id: "lastReview",
    accessorKey: "lastReview",
    header: "Last review",
    size: 100,
    cell: ({ row }) => <span className="text-sm">{row.original.lastReview}</span>,
  },
  {
    id: "owner",
    accessorKey: "owner",
    header: "Owner",
    size: 90,
    filterFn: "equalsString",
    cell: ({ row }) => <span className="text-sm">{row.original.owner}</span>,
  },
  {
    id: "status",
    accessorKey: "status",
    header: "Status",
    size: 110,
    filterFn: "equalsString",
    cell: ({ row }) => (
      <RoleStatusIndicator status={row.original.status} />
    ),
  },
  {
    id: "actions",
    header: "",
    size: 56,
    cell: ({ row }) => {
      const isSystemRole = row.original.group === "System roles";
      const needsReview = row.original.status === "Needs review";

      return (
        <span className="group relative inline-flex">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Open actions for ${row.original.role}`}
                title={`Open actions for ${row.original.role}`}
                className="text-muted-foreground hover:text-foreground"
              >
                <MoreVertical aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-52" side="bottom" sideOffset={8} align="end">
            <DropdownMenuGroup>
              {needsReview ? <DropdownMenuItem asChild><Link href="/admin/roles#access-reviews">Review changes</Link></DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => void navigator.clipboard?.writeText(row.original.role)}><Copy />Copy role name</DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild><Link href="/admin/roles#permission-sets">Review permissions</Link></DropdownMenuItem>
              <DropdownMenuItem asChild><Link href="/admin/users"><Users />Manage members</Link></DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem disabled variant="destructive">{isSystemRole ? "System role cannot be archived" : "Archive requires approval"}</DropdownMenuItem>
            </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span role="tooltip" className="pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-max rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            Actions for {row.original.role}
          </span>
        </span>
      );
    },
    enableColumnFilter: false,
  },
];
