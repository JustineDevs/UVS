"use client";
"use no memo";

import { useEffect, useState } from "react";

import {
  type ColumnFiltersState,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  type PaginationState,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowUpRight,
  ClipboardCheck,
  FileUp,
  KeyRound,
  Search,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminPageHeader, AdminTableToolbar } from "@/components/admin-console";

import { rolesColumns } from "./roles-table/columns";
import type { Role } from "./roles-table/data";
import { RolesTable } from "./roles-table/table";

function getRoleTypeFilter(groupFilter: string) {
  if (groupFilter === "System roles") {
    return "System";
  }

  if (groupFilter === "Custom roles") {
    return "Custom";
  }

  return "All";
}

function getRoleGroupFilterValue(typeFilter: string) {
  if (typeFilter === "System") {
    return "System roles";
  }

  if (typeFilter === "Custom") {
    return "Custom roles";
  }

  return undefined;
}

function RoleMetric({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/80 px-3.5 py-3">
      <div className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <p className="text-xl font-semibold tabular-nums leading-none text-foreground">{value}</p>
        <p className="mt-1 truncate text-xs font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function Roles({ roles }: { roles: Role[] }) {
  type RoleTab = "roles" | "permission-sets" | "access-reviews";
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 12,
  });
  const [activeTab, setActiveTab] = useState<RoleTab>("roles");

  useEffect(() => {
    const syncTabFromHash = () => {
      const hash = window.location.hash.slice(1);
      if (hash === "permission-sets" || hash === "access-reviews") {
        setActiveTab(hash);
      } else if (!hash) {
        setActiveTab("roles");
      }
    };

    syncTabFromHash();
    window.addEventListener("hashchange", syncTabFromHash);
    return () => window.removeEventListener("hashchange", syncTabFromHash);
  }, []);

  const table = useReactTable({
    data: roles,
    columns: rolesColumns,
    defaultColumn: {
      size: 140,
      minSize: 80,
      maxSize: 420,
    },
    state: { columnFilters, pagination },
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
    initialState: {
      columnVisibility: { group: false, search: false },
    },
  });

  const search =
    (table.getColumn("search")?.getFilterValue() as string | undefined) ?? "";
  const groupFilter =
    (table.getColumn("group")?.getFilterValue() as string | undefined) ?? "";
  const typeFilter = getRoleTypeFilter(groupFilter);
  const ownerFilter =
    (table.getColumn("owner")?.getFilterValue() as string | undefined) ?? "All";
  const statusFilter =
    (table.getColumn("status")?.getFilterValue() as string | undefined) ??
    "All";
  const reviewCount = roles.filter((role) => role.status === "Needs review").length;
  const activeCount = roles.filter((role) => role.status === "Active").length;
  const permissionSetCount = new Set(roles.flatMap((role) => role.permissionSets)).size;

  return (
    <div className="flex min-w-0 h-full flex-col gap-5">
      <section className="relative overflow-clip rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <AdminPageHeader
            className="min-w-0"
            title="Roles & Permissions"
            subtitle="Manage access roles and permissions across your organization."
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm" variant="outline" className="min-h-10">
              <Link href="/admin/users" title="Import role definitions from JSON">
                <FileUp data-icon="inline-start" aria-hidden="true" />
                Import JSON
              </Link>
            </Button>
            <Button asChild size="sm" className="min-h-10">
              <Link href="/admin/users">
                Manage staff access
                <ArrowUpRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <RoleMetric icon={ShieldCheck} label="Active roles" value={activeCount} tone="text-emerald-700 bg-emerald-500/10" />
          <RoleMetric icon={ClipboardCheck} label="Need review" value={reviewCount} tone="text-amber-700 bg-amber-500/10" />
          <RoleMetric icon={KeyRound} label="Permission sets" value={permissionSetCount} tone="text-primary bg-primary/10" />
        </div>
      </section>

      <Tabs className="h-full gap-4" value={activeTab} onValueChange={(value) => setActiveTab(value as RoleTab)}>
        <TabsList
          variant="line"
          className="w-full justify-start gap-1 overflow-x-auto border-b border-border/70 ps-0 *:data-[slot=tabs-trigger]:flex-none"
        >
          <TabsTrigger value="roles"><ShieldCheck data-icon="inline-start" aria-hidden="true" />Roles</TabsTrigger>
          <TabsTrigger value="permission-sets"><KeyRound data-icon="inline-start" aria-hidden="true" />Permission sets</TabsTrigger>
          <TabsTrigger value="access-reviews"><ClipboardCheck data-icon="inline-start" aria-hidden="true" />Access reviews{reviewCount ? <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">{reviewCount}</span> : null}</TabsTrigger>
        </TabsList>

        <TabsContent value="roles">
          <div className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm">
            <div className="flex flex-col gap-3 border-b border-border/70 bg-muted/30 px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <UserRound className="size-4 text-muted-foreground" aria-hidden="true" />
                  Organization roles
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs font-medium text-muted-foreground">{roles.length}</span>
                </div>
                <div className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${reviewCount ? "border-amber-200 bg-amber-50 text-amber-900" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`} role="status">
                  <ClipboardCheck className="size-3.5" aria-hidden="true" />
                  <span>{reviewCount ? `${reviewCount} ${reviewCount === 1 ? "role needs" : "roles need"} review` : "All role changes are up to date"}</span>
                  {reviewCount ? <Button asChild size="sm" variant="link" className="h-auto p-0 text-xs font-semibold text-inherit"><Link href="/admin/roles#access-reviews">Review changes <ArrowUpRight data-icon="inline-end" aria-hidden="true" /></Link></Button> : null}
                </div>
              </div>
            </div>
              <AdminTableToolbar
                className="border-b-0 bg-transparent px-4 py-4 sm:px-5"
                leading={
                  <div className="relative w-full sm:max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <input
                      className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-ring focus:ring-3 focus:ring-ring/20"
                      placeholder="Search roles…"
                      aria-label="Search roles"
                      value={search}
                      onChange={(e) => {
                        table
                          .getColumn("search")
                          ?.setFilterValue(e.target.value || undefined);
                        table.setPageIndex(0);
                      }}
                    />
                  </div>
                }
                trailing={
                  <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                    <Select
                      value={typeFilter}
                      onValueChange={(v) => {
                        table
                          .getColumn("group")
                          ?.setFilterValue(getRoleGroupFilterValue(v));
                        table.setPageIndex(0);
                      }}
                    >
                      <SelectTrigger className="min-h-10 w-full bg-background sm:w-36" size="sm" aria-label="Filter by role type">
                        <span className="text-muted-foreground">Type:</span>
                        <SelectValue placeholder="All" />
                      </SelectTrigger>
                      <SelectContent position="popper" align="start">
                        <SelectGroup>
                          <SelectItem value="All">All</SelectItem>
                          <SelectItem value="System">System</SelectItem>
                          <SelectItem value="Custom">Custom</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>

                    <Select
                      value={ownerFilter}
                      onValueChange={(v) => {
                        table
                          .getColumn("owner")
                          ?.setFilterValue(v === "All" ? undefined : v);
                        table.setPageIndex(0);
                      }}
                    >
                      <SelectTrigger className="min-h-10 w-full bg-background sm:w-36" size="sm" aria-label="Filter by role owner">
                        <span className="text-muted-foreground">Owner:</span>
                        <SelectValue placeholder="All" />
                      </SelectTrigger>
                      <SelectContent position="popper" align="start">
                        <SelectGroup>
                          <SelectItem value="All">All</SelectItem>
                          <SelectItem value="System">System</SelectItem>
                          <SelectItem value="Jane Doe">Jane Doe</SelectItem>
                          <SelectItem value="Alex Kim">Alex Kim</SelectItem>
                          <SelectItem value="Chris Lee">Chris Lee</SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>

                    <Select
                      value={statusFilter}
                      onValueChange={(v) => {
                        table
                          .getColumn("status")
                          ?.setFilterValue(v === "All" ? undefined : v);
                        table.setPageIndex(0);
                      }}
                    >
                      <SelectTrigger className="min-h-10 w-full bg-background sm:w-36" size="sm" aria-label="Filter by role status">
                        <span className="text-muted-foreground">Status:</span>
                        <SelectValue placeholder="All" />
                      </SelectTrigger>
                      <SelectContent position="popper" align="start">
                        <SelectGroup>
                          <SelectItem value="All">All</SelectItem>
                          <SelectItem value="Active">Active</SelectItem>
                          <SelectItem value="Needs review">
                            Needs review
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                }
              />

              <RolesTable table={table} />
          </div>
        </TabsContent>
        <TabsContent value="permission-sets">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...new Set(roles.flatMap((role) => role.permissionSets))].map(
              (permissionSet) => (
                <div
                  key={permissionSet}
                  className="rounded-md border border-border/70 bg-background px-4 py-3 text-sm"
                >
                  {permissionSet}
                </div>
              ),
            )}
          </div>
        </TabsContent>
        <TabsContent value="access-reviews">
          <div className="flex flex-col gap-3">
            {roles.reduce<React.ReactNode[]>((matches, role) => {
              if (role.status !== "Needs review") return matches;
              matches.push(
                <div
                  key={role.role}
                  className="flex items-center justify-between rounded-md border border-border/70 px-4 py-3 text-sm"
                >
                  <span>{role.role}</span>
                  <span className="text-muted-foreground">Review required</span>
                </div>,
              );
              return matches;
            }, [])}
            {roles.every((role) => role.status !== "Needs review") ? (
              <div className="text-muted-foreground rounded-md border border-dashed p-8 text-center text-sm">
                No access reviews are pending.
              </div>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
