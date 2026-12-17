import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Users as UsersIcon,
  UserPlus,
  RefreshCw,
  Search,
  CheckCircle,
  Power,
  Award,
  FileCheck,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useApi } from "@/hooks/useApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/dashboard/ErrorState";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { cn, formatDate } from "@/lib/utils";
import type { User } from "@/types";

export default function Users() {
  const { user: currentAuthUser } = useAuth();
  const { get, request } = useApi();

  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & filter
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");

  // Create User Modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"ISSUER" | "VERIFIER">("ISSUER");
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // Status toggle state
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);

  // Fetch users from backend
  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await get<{ users: User[]; total: number }>("/api/admin/users");
      if (res.success) {
        const userList = Array.isArray(res.data?.users) ? res.data.users : [];
        setUsers(userList);
      } else {
        setError(res.error?.message || "Failed to load users.");
      }
    } catch {
      setError("An unexpected network error occurred while loading users.");
    } finally {
      setIsLoading(false);
    }
  }, [get]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Handle Create User submission
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);

    if (newUsername.trim().length < 3) {
      setCreateError("Username must be at least 3 characters.");
      return;
    }
    if (newPassword.length < 8) {
      setCreateError("Password must be at least 8 characters.");
      return;
    }

    setCreateSubmitting(true);
    try {
      const res = await request<{ user: User }>("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim(),
          email: newEmail.trim() ? newEmail.trim() : null,
          password: newPassword,
          role: newRole,
        }),
      });

      if (res.success) {
        setCreateSuccess(`User '${res.data.user.username}' created successfully!`);
        setNewUsername("");
        setNewEmail("");
        setNewPassword("");
        setNewRole("ISSUER");
        // Refresh list
        await fetchUsers();
        setTimeout(() => {
          setIsCreateOpen(false);
          setCreateSuccess(null);
        }, 1200);
      } else {
        setCreateError(res.error.message || "Failed to create user.");
      }
    } catch {
      setCreateError("An unexpected error occurred while creating user.");
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Handle Toggle User Status (Activate/Deactivate)
  const handleToggleStatus = async (targetUser: User) => {
    if (targetUser.id === currentAuthUser?.id) return;

    setStatusUpdatingId(targetUser.id);
    try {
      const newStatus = !targetUser.isActive;
      const res = await request<{ user: User }>(
        `/api/admin/users/${targetUser.id}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: newStatus }),
        }
      );

      if (res.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === targetUser.id ? { ...u, isActive: newStatus } : u))
        );
      } else {
        alert(res.error.message || "Failed to update user status.");
      }
    } catch {
      alert("Failed to communicate with server.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // Filtered users list
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesSearch =
        u.username.toLowerCase().includes(search.toLowerCase()) ||
        (u.email && u.email.toLowerCase().includes(search.toLowerCase()));
      const matchesRole = roleFilter === "ALL" || u.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [users, search, roleFilter]);

  // Aggregate stats
  const stats = useMemo(() => {
    const total = users.length;
    const issuers = users.filter((u) => u.role === "ISSUER").length;
    const verifiers = users.filter((u) => u.role === "VERIFIER").length;
    const active = users.filter((u) => u.isActive).length;
    return { total, issuers, verifiers, active };
  }, [users]);

  return (
    <div className="w-full flex flex-col gap-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[30px] font-bold text-foreground">Users &amp; Issuers</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage system users, issue authorized roles, and govern account permissions.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchUsers}
            disabled={isLoading}
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={() => setIsCreateOpen(true)}>
            <UserPlus className="size-4" />
            Create User
          </Button>
        </div>
      </div>

      {/* ── Summary Cards ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted-foreground">Total Users</p>
              <p className="mt-1 text-[28px] font-bold leading-none text-foreground">
                {isLoading ? "—" : stats.total}
              </p>
            </div>
            <UsersIcon className="size-5 text-slate-400 mt-0.5 shrink-0" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted-foreground">Issuers</p>
              <p className="mt-1 text-[28px] font-bold leading-none text-[#007EA7]">
                {isLoading ? "—" : stats.issuers}
              </p>
            </div>
            <Award className="size-5 text-[#007EA7] mt-0.5 shrink-0" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted-foreground">Verifiers</p>
              <p className="mt-1 text-[28px] font-bold leading-none text-slate-700">
                {isLoading ? "—" : stats.verifiers}
              </p>
            </div>
            <FileCheck className="size-5 text-slate-500 mt-0.5 shrink-0" />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-medium text-muted-foreground">Active Accounts</p>
              <p className="mt-1 text-[28px] font-bold leading-none text-emerald-600">
                {isLoading ? "—" : stats.active}
              </p>
            </div>
            <CheckCircle className="size-5 text-emerald-600 mt-0.5 shrink-0" />
          </div>
        </div>
      </div>

      {/* ── Search & Filter Controls ── */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by username or email…"
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">Role:</span>
          {(["ALL", "ADMIN", "ISSUER", "VERIFIER"] as const).map((role) => (
            <button
              key={role}
              onClick={() => setRoleFilter(role)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                roleFilter === role
                  ? "bg-[#040F25] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {role}
            </button>
          ))}
        </div>
      </div>

      {/* ── Users Table ── */}
      <div className="rounded-xl border border-border bg-white">
        {isLoading ? (
          <div className="divide-y divide-border">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-6 py-4">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-6 w-16 rounded" />
                <Skeleton className="h-8 w-20 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={fetchUsers} />
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <UsersIcon className="size-10 text-muted-foreground/30" />
            <p className="text-sm font-medium text-foreground">No users found</p>
            <p className="text-xs text-muted-foreground">
              {search || roleFilter !== "ALL"
                ? "Try clearing your search or filter criteria."
                : "Create a user to begin managing accounts."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-6 py-3.5">User</th>
                  <th className="px-6 py-3.5">Role</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="hidden px-6 py-3.5 md:table-cell">Created</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentAuthUser?.id;
                  const isUpdating = statusUpdatingId === u.id;

                  return (
                    <tr key={u.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 items-center justify-center rounded-full bg-slate-100 font-semibold text-slate-700">
                            {u.username.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-foreground">{u.username}</span>
                              {isSelf && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {u.email ?? <span className="italic">No email provided</span>}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <RoleBadge role={u.role} />
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-xs font-medium",
                            u.isActive ? "text-emerald-700" : "text-slate-500"
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full shrink-0",
                              u.isActive ? "bg-emerald-500" : "bg-slate-400"
                            )}
                          />
                          <span>{u.isActive ? "Active" : "Inactive"}</span>
                        </span>
                      </td>

                      <td className="hidden px-6 py-4 text-xs text-muted-foreground md:table-cell">
                        {u.createdAt ? formatDate(u.createdAt) : "—"}
                      </td>

                      <td className="px-6 py-4 text-right">
                        {isSelf ? (
                          <span className="text-xs text-muted-foreground italic">Current Admin</span>
                        ) : (
                          <Button
                            variant={u.isActive ? "outline" : "default"}
                            size="sm"
                            onClick={() => handleToggleStatus(u)}
                            disabled={isUpdating}
                            className={u.isActive ? "text-red-600 hover:bg-red-50 hover:text-red-700 border-red-200" : ""}
                          >
                            <Power className="size-3" />
                            {isUpdating ? "Updating…" : u.isActive ? "Deactivate" : "Activate"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Create User Dialog ── */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogClose onClose={() => setIsCreateOpen(false)} />
          <DialogHeader>
            <DialogTitle>Create New User</DialogTitle>
            <DialogDescription>
              Add an authorized Issuer or Verifier to the system. Admin credentials cannot be created via the web interface.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateUser} className="space-y-4">
            {createError && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {createError}
              </div>
            )}

            {createSuccess && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">
                {createSuccess}
              </div>
            )}

            <div>
              <label className="text-xs font-semibold text-foreground">Username *</label>
              <Input
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="e.g. uni_registrar_dept"
                required
                className="mt-1"
                disabled={createSubmitting}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Letters, numbers, underscores, and hyphens (3-64 characters).
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">Email (Optional)</label>
              <Input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="e.g. registrar@university.edu"
                className="mt-1"
                disabled={createSubmitting}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">Password *</label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
                className="mt-1"
                disabled={createSubmitting}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Will be hashed with Node crypto scrypt. Never stored in plaintext.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground">Application Role *</label>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setNewRole("ISSUER")}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all ${
                    newRole === "ISSUER"
                      ? "border-[#007EA7] bg-blue-50/50 ring-1 ring-[#007EA7]"
                      : "border-border bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                    <Award className="size-4 text-[#007EA7]" />
                    ISSUER
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Can register &amp; revoke own certificates.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setNewRole("VERIFIER")}
                  className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all ${
                    newRole === "VERIFIER"
                      ? "border-[#007EA7] bg-blue-50/50 ring-1 ring-[#007EA7]"
                      : "border-border bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold text-foreground text-xs">
                    <FileCheck className="size-4 text-slate-700" />
                    VERIFIER
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Can verify certificates &amp; inspect history.
                  </p>
                </button>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsCreateOpen(false)}
                disabled={createSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createSubmitting}>
                {createSubmitting ? "Creating…" : "Create User"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
