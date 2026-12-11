import { AdvancedImage } from "@cloudinary/react";
import { useGetIdentity, useShow } from "@refinedev/core";
import { useTable } from "@refinedev/react-table";
import { ColumnDef } from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";

import { DataTable } from "@/components/refine-ui/data-table/data-table";
import { DeleteButton } from "@/components/refine-ui/buttons/delete";
import { ShowButton } from "@/components/refine-ui/buttons/show";
import {
  ShowView,
  ShowViewHeader,
} from "@/components/refine-ui/views/show-view";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { BACKEND_BASE_URL } from "@/constants";
import { bannerPhoto } from "@/lib/cloudinary";
import { ClassDetails } from "@/types";

type ClassUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  image?: string | null;
};

const ClassesShow = () => {
  const { id } = useParams();
  const classId = id ?? "";
  const { data: identity } = useGetIdentity<{ id: string; role?: string }>();
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [unenrollingId, setUnenrollingId] = useState<string | null>(null);

  const { query } = useShow<ClassDetails>({
    resource: "classes",
  });

  const classDetails = query.data?.data;

  const canManageClass =
    identity?.role === "admin" ||
    (identity?.role === "teacher" &&
      classDetails?.teacher?.id === identity?.id);

  useEffect(() => {
    if (!classId || identity?.role !== "student") {
      setIsEnrolled(false);
      return;
    }

    let cancelled = false;
    fetch(`${BACKEND_BASE_URL}/enrollments?classId=${classId}`, {
      credentials: "include",
    })
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((json: { data?: Array<{ id: number }> }) => {
        if (!cancelled) setIsEnrolled((json.data?.length ?? 0) > 0);
      })
      .catch(() => {
        if (!cancelled) setIsEnrolled(false);
      });

    return () => {
      cancelled = true;
    };
  }, [classId, identity?.role]);

  const handleUnenroll = useCallback(
    async (studentId: string, onDone?: () => void) => {
      setUnenrollingId(studentId);
      try {
        const res = await fetch(
          `${BACKEND_BASE_URL}/enrollments/class/${classId}/student/${studentId}`,
          {
            method: "DELETE",
            credentials: "include",
          },
        );
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.error || "Failed to unenroll");
        }
        toast.success(
          studentId === identity?.id
            ? "You have unenrolled from this class."
            : "Student unenrolled from class.",
        );
        if (studentId === identity?.id) setIsEnrolled(false);
        onDone?.();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : "Failed to unenroll",
        );
      } finally {
        setUnenrollingId(null);
      }
    },
    [classId, identity?.id],
  );

  const studentColumns = useMemo<ColumnDef<ClassUser>[]>(
    () => [
      {
        id: "name",
        accessorKey: "name",
        size: 240,
        header: () => <p className="column-title">Student</p>,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Avatar className="size-7">
              {row.original.image && (
                <AvatarImage src={row.original.image} alt={row.original.name} />
              )}
              <AvatarFallback>{getInitials(row.original.name)}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col truncate">
              <span className="truncate">{row.original.name}</span>
              <span className="text-xs text-muted-foreground truncate">
                {row.original.email}
              </span>
            </div>
          </div>
        ),
      },
      {
        id: "details",
        size: 200,
        header: () => <p className="column-title">Actions</p>,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <ShowButton
              resource="users"
              recordItemId={row.original.id}
              variant="outline"
              size="sm"
            >
              View
            </ShowButton>
            {canManageClass && (
              <Button
                variant="destructive"
                size="sm"
                disabled={unenrollingId === row.original.id}
                onClick={() =>
                  handleUnenroll(row.original.id, () => {
                    refetchStudentsRef.current();
                  })
                }
              >
                {unenrollingId === row.original.id
                  ? "Removing..."
                  : "Unenroll"}
              </Button>
            )}
          </div>
        ),
      },
    ],
    [canManageClass, handleUnenroll, unenrollingId],
  );

  const refetchStudentsRef = useRef<() => void>(() => {});

  const studentsTable = useTable<ClassUser>({
    columns: studentColumns,
    refineCoreProps: {
      resource: `classes/${classId}/users`,
      pagination: {
        pageSize: 3,
        mode: "server",
      },
      filters: {
        permanent: [
          {
            field: "role",
            operator: "eq",
            value: "student",
          },
        ],
      },
    },
  });

  refetchStudentsRef.current = () => {
    studentsTable.refineCore.tableQuery.refetch();
  };

  if (query.isLoading || query.isError || !classDetails) {
    return (
      <ShowView className="class-view class-show">
        <ShowViewHeader resource="classes" title="Class Details" />
        <p className="state-message">
          {query.isLoading
            ? "Loading class details..."
            : query.isError
              ? "Failed to load class details."
              : "Class details not found."}
        </p>
      </ShowView>
    );
  }

  const teacherName = classDetails.teacher?.name ?? "Unknown";
  const teacherInitials = teacherName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const placeholderUrl = `https://placehold.co/600x400?text=${encodeURIComponent(
    teacherInitials || "NA",
  )}`;

  return (
    <ShowView className="class-view class-show space-y-6">
      <ShowViewHeader
        resource="classes"
        title="Class Details"
        actionsSlot={
          canManageClass ? (
            <DeleteButton
              resource="classes"
              recordItemId={classId}
              variant="destructive"
            />
          ) : null
        }
      />

      <div className="banner">
        {classDetails.bannerUrl ? (
          classDetails.bannerUrl.includes("res.cloudinary.com") &&
          classDetails.bannerCldPubId ? (
            <AdvancedImage
              cldImg={bannerPhoto(
                classDetails.bannerCldPubId ?? "",
                classDetails.name,
              )}
              alt="Class Banner"
            />
          ) : (
            <img
              src={classDetails.bannerUrl}
              alt={classDetails.name}
              loading="lazy"
            />
          )
        ) : (
          <div className="placeholder" />
        )}
      </div>

      <Card className="details-card">
        {/* Class Details */}
        <div>
          <div className="details-header">
            <div>
              <h1>{classDetails.name}</h1>
              <p>{classDetails.description}</p>
            </div>

            <div>
              <Badge variant="outline">{classDetails.capacity} spots</Badge>
              <Badge
                variant={
                  classDetails.status === "active" ? "default" : "secondary"
                }
                data-status={classDetails.status}
              >
                {classDetails.status.toUpperCase()}
              </Badge>
            </div>
          </div>

          <div className="details-grid">
            <div className="instructor">
              <p>👨‍🏫 Instructor</p>
              <div>
                <img
                  src={classDetails.teacher?.image ?? placeholderUrl}
                  alt={teacherName}
                />

                <div>
                  <p>{teacherName}</p>
                  <p>{classDetails?.teacher?.email}</p>
                </div>
              </div>
            </div>

            <div className="department">
              <p>🏛️ Department</p>

              <div>
                <p>{classDetails?.department?.name}</p>
                <p>{classDetails?.department?.description}</p>
              </div>
            </div>
          </div>
        </div>

        <Separator />

        {/* Subject Card */}
        <div className="subject">
          <p>📚 Subject</p>

          <div>
            <Badge variant="outline">
              Code: <span>{classDetails?.subject?.code}</span>
            </Badge>
            <p>{classDetails?.subject?.name}</p>
            <p>{classDetails?.subject?.description}</p>
          </div>
        </div>

        <Separator />

        {/* Schedule Section */}
        <div className="space-y-2">
          <p className="text-sm font-semibold">🗓️ Schedule</p>
          {classDetails.schedules && classDetails.schedules.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {classDetails.schedules.map((slot, index) => (
                <Badge key={`${slot.day}-${index}`} variant="secondary">
                  {slot.day}: {slot.startTime} – {slot.endTime}
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No schedule set for this class.
            </p>
          )}
        </div>

        <Separator />

        {/* Join Class Section */}
        <div className="join">
          <h2>🎓 Join Class</h2>

          <ol>
            <li>Ask your teacher for the invite code.</li>
            <li>Click on &quot;Join Class&quot; button.</li>
            <li>Paste the code and click &quot;Join&quot;</li>
          </ol>
        </div>

        {isEnrolled && identity?.id ? (
          <Button
            variant="destructive"
            size="lg"
            className="w-full"
            disabled={unenrollingId === identity.id}
            onClick={() =>
              handleUnenroll(identity.id, () => {
                studentsTable.refineCore.tableQuery.refetch();
              })
            }
          >
            {unenrollingId === identity.id
              ? "Unenrolling..."
              : "Unenroll from Class"}
          </Button>
        ) : classDetails.status === "active" ? (
          <Button asChild size="lg" className="w-full">
            <Link to="/enrollments/join">Join Class</Link>
          </Button>
        ) : (
          <Button size="lg" className="w-full" disabled>
            Not open for enrollment
          </Button>
        )}
      </Card>

      <Card className="hover:shadow-md transition-shadow">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Enrolled Students</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable table={studentsTable} />
        </CardContent>
      </Card>
    </ShowView>
  );
};

const getInitials = (name = "") => {
  const parts = name.trim().split(" ").filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0][0]?.toUpperCase() ?? "";
  return `${parts[0][0] ?? ""}${
    parts[parts.length - 1][0] ?? ""
  }`.toUpperCase();
};

export default ClassesShow;
