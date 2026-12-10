import { useState } from "react";
import { useGetIdentity, useList } from "@refinedev/core";
import { Link } from "react-router";
import { toast } from "sonner";
import { Search } from "lucide-react";

import { BACKEND_BASE_URL } from "@/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { UserRole, type User } from "@/types";

const ROLES = [UserRole.STUDENT, UserRole.TEACHER, UserRole.ADMIN];

/**
 * Admin-only screen for promoting users to teacher/admin.
 * The role check here only hides the UI. PATCH /api/users/:id/role enforces it on the server.
 */
const AdminUsers = () => {
  const { data: me, isLoading: meLoading } = useGetIdentity<User>();
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const { query } = useList<User>({
    resource: "users",
    pagination: { currentPage: 1, pageSize: 50 },
    filters: search
      ? [{ field: "search", operator: "contains", value: search }]
      : [],
  });

  if (meLoading) return <p className="p-6">Loading...</p>;

  if (me?.role !== UserRole.ADMIN) {
    return (
      <div className="p-6">
        <h1 className="page-title">Manage roles</h1>
        <p className="text-muted-foreground mt-2">
          Only admins can manage roles.
        </p>
      </div>
    );
  }

  const changeRole = async (user: User, role: UserRole) => {
    if (role === user.role) return;
    setSavingId(user.id);
    try {
      const res = await fetch(`${BACKEND_BASE_URL}users/${user.id}/role`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Failed to update role");
      toast.success(`${user.name} is now a ${role}`, { richColors: true });
      await query.refetch();
    } catch (error) {
      toast.error((error as Error).message, { richColors: true });
    } finally {
      setSavingId(null);
    }
  };

  const users = query.data?.data ?? [];

  return (
    <div className="space-y-6 p-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="page-title">Manage roles</h1>
        <Button asChild variant="outline">
          <Link to="/faculty">Back to faculty</Link>
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
        <Input
          className="pl-10"
          placeholder="Search by name or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Users</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {query.isLoading && <p>Loading users...</p>}
          {!query.isLoading && users.length === 0 && <p>No users found.</p>}
          {users.map((user) => (
            <div
              key={user.id}
              className="flex items-center justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium truncate">{user.name}</p>
                <p className="text-sm text-muted-foreground truncate">
                  {user.email}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant="secondary">{user.role}</Badge>
                <select
                  aria-label={`Role for ${user.name}`}
                  className="rounded-md border bg-background px-2 py-1 text-sm"
                  value={user.role}
                  disabled={savingId === user.id || user.id === me?.id}
                  title={
                    user.id === me?.id
                      ? "You cannot change your own role"
                      : undefined
                  }
                  onChange={(e) => changeRole(user, e.target.value as UserRole)}
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminUsers;
