"use client";

import { BookOpen, CalendarClock, Layers, Plus, UserPlus, Users } from "lucide-react";
import { useActionState, useMemo, useState } from "react";

import { PageTransition, StaggerContainer, StaggerItem } from "@/components/motion/primitives";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  addClassScheduleAction,
  assignLecturerAction,
  createCourseAction,
  createCourseOfferingAction,
  createSectionAction,
  enrollStudentAction,
} from "@/features/academics/actions";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface DepartmentConsoleProps {
  institutionId: string;
  departments: { id: string; code: string; name: string }[];
  academicYears: { id: string; name: string }[];
  academicTerms: { id: string; name: string }[];
  sections: {
    id: string;
    departmentId: string;
    name: string;
    yearOfStudy: number;
    programType: string;
  }[];
  courses: {
    id: string;
    departmentId: string;
    code: string;
    title: string;
    creditHours: number;
  }[];
  offerings: {
    id: string;
    courseCode: string;
    courseTitle: string;
    termName: string;
    sectionLabel: string;
    departmentId: string;
    lecturers: string[];
    enrolledCount: number;
    schedules: { dayOfWeek: number; start: string; end: string; room: string }[];
  }[];
  lecturers: { userId: string; fullName: string; email: string }[];
  students: { userId: string; fullName: string; email: string; idNumber: string | null }[];
}

export function DepartmentConsole({
  institutionId,
  departments,
  academicYears,
  academicTerms,
  sections,
  courses,
  offerings,
  lecturers,
  students,
}: DepartmentConsoleProps) {
  const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id ?? "");
  const [selectedYearId, setSelectedYearId] = useState(academicYears[0]?.id ?? "");
  const [selectedTermId, setSelectedTermId] = useState(academicTerms[0]?.id ?? "");
  const [selectedCourseId, setSelectedCourseId] = useState(courses[0]?.id ?? "");
  const [selectedSectionId, setSelectedSectionId] = useState(sections[0]?.id ?? "");
  const [selectedOfferingId, setSelectedOfferingId] = useState(offerings[0]?.id ?? "");
  const [selectedLecturerId, setSelectedLecturerId] = useState(lecturers[0]?.userId ?? "");
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.userId ?? "");
  const [selectedDay, setSelectedDay] = useState("1");

  const [sectionState, sectionAction, sectionPending] = useActionState(createSectionAction, null);
  const [courseState, courseAction, coursePending] = useActionState(createCourseAction, null);
  const [offeringState, offeringAction, offeringPending] = useActionState(
    createCourseOfferingAction,
    null,
  );
  const [schedState, schedAction, schedPending] = useActionState(addClassScheduleAction, null);
  const [lectState, lectAction, lectPending] = useActionState(assignLecturerAction, null);
  const [enrollState, enrollAction, enrollPending] = useActionState(enrollStudentAction, null);

  const deptCourses = useMemo(
    () => courses.filter((c) => !selectedDeptId || c.departmentId === selectedDeptId),
    [courses, selectedDeptId],
  );
  const deptSections = useMemo(
    () => sections.filter((s) => !selectedDeptId || s.departmentId === selectedDeptId),
    [sections, selectedDeptId],
  );

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div>
          <Badge variant="default">Department Administration</Badge>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Academic Structure &amp; Course Offerings
          </h1>
          <p className="mt-1 text-sm text-secondary-foreground">
            Manage reusable course catalogs, term-specific section offerings, schedules, lecturer assignments, and enrollments.
          </p>
        </div>

        {departments.length > 0 ? (
          <div className="w-full sm:w-64">
            <Label className="mb-1">Department Scope</Label>
            <Select value={selectedDeptId} onValueChange={setSelectedDeptId}>
              <SelectTrigger>
                <SelectValue placeholder="Filter by department" />
              </SelectTrigger>
              <SelectContent>
                {departments.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      <StaggerContainer className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StaggerItem>
          <StatCard label="Catalog Courses" value={deptCourses.length} icon={BookOpen} />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Active Offerings" value={offerings.length} icon={Layers} tone="present" />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Sections" value={deptSections.length} icon={Users} />
        </StaggerItem>
        <StaggerItem>
          <StatCard label="Verified Lecturers" value={lecturers.length} icon={UserPlus} />
        </StaggerItem>
      </StaggerContainer>

      <Tabs defaultValue="offerings">
        <TabsList className="flex-wrap">
          <TabsTrigger value="offerings">Course Offerings &amp; Schedules</TabsTrigger>
          <TabsTrigger value="catalog">Course Catalog &amp; Sections</TabsTrigger>
          <TabsTrigger value="assignments">Lecturers &amp; Enrollments</TabsTrigger>
        </TabsList>

        <TabsContent value="offerings" className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Create Term Offering</CardTitle>
              <CardDescription>
                Links a reusable catalog course to a specific semester and student section.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={offeringAction} className="space-y-3.5">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="departmentId" value={selectedDeptId} />
                <input type="hidden" name="courseId" value={selectedCourseId} />
                <input type="hidden" name="academicTermId" value={selectedTermId} />
                <input type="hidden" name="sectionId" value={selectedSectionId} />

                {offeringState && !offeringState.ok ? (
                  <p className="text-xs text-absent">{offeringState.message}</p>
                ) : null}
                {offeringState?.ok ? (
                  <p className="text-xs text-present">Course offering created.</p>
                ) : null}

                <div className="space-y-1">
                  <Label>Catalog Course</Label>
                  <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select course" />
                    </SelectTrigger>
                    <SelectContent>
                      {deptCourses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.code} — {c.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>Academic Term</Label>
                  <Select value={selectedTermId} onValueChange={setSelectedTermId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select semester/term" />
                    </SelectTrigger>
                    <SelectContent>
                      {academicTerms.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>Section</Label>
                  <Select value={selectedSectionId} onValueChange={setSelectedSectionId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select section" />
                    </SelectTrigger>
                    <SelectContent>
                      {deptSections.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          Year {s.yearOfStudy} · {s.name} ({s.programType})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="min-att">Min Attendance % Override (optional)</Label>
                  <Input
                    id="min-att"
                    name="minAttendancePct"
                    type="number"
                    min={10}
                    max={100}
                    placeholder="Uses institutional default (75%)"
                  />
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    offeringPending || !selectedCourseId || !selectedTermId || !selectedSectionId
                  }
                >
                  <Plus className="size-4" />
                  Create Offering
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Active Offerings</CardTitle>
              <CardDescription>
                Real term offerings with lecturers, enrollment counts, and weekly schedules.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {offerings.length === 0 ? (
                <EmptyState
                  icon={Layers}
                  title="No course offerings yet"
                  description="Create catalog courses, sections, and academic terms first, then combine them into a course offering."
                />
              ) : (
                <div className="divide-y divide-border">
                  {offerings.map((o) => (
                    <div key={o.id} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-semibold text-primary">
                            {o.courseCode}
                          </span>{" "}
                          <span className="text-sm font-semibold">{o.courseTitle}</span>
                        </div>
                        <Badge variant="neutral">
                          {o.termName} · {o.sectionLabel}
                        </Badge>
                      </div>
                      <p className="text-xs text-secondary-foreground">
                        Lecturers:{" "}
                        {o.lecturers.length > 0 ? o.lecturers.join(", ") : "Unassigned"} ·{" "}
                        <span className="font-mono tabular-nums">{o.enrolledCount} enrolled</span>
                      </p>
                      {o.schedules.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {o.schedules.map((s, idx) => (
                            <Badge key={idx} variant="default">
                              {DAY_NAMES[s.dayOfWeek]} {s.start.slice(0, 5)}–{s.end.slice(0, 5)} ·{" "}
                              {s.room}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="catalog" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Reusable Course Catalog</CardTitle>
              <CardDescription>
                Master courses reused across multiple academic years and semesters.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={courseAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="departmentId" value={selectedDeptId} />
                {courseState && !courseState.ok ? (
                  <p className="text-xs text-absent">{courseState.message}</p>
                ) : null}
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="c-code">Course Code</Label>
                    <Input id="c-code" name="code" required placeholder="SENG-3042" />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label htmlFor="c-title">Course Title</Label>
                    <Input id="c-title" name="title" required placeholder="Distributed Systems" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="c-cr">Credit Hours</Label>
                  <Input id="c-cr" name="creditHours" type="number" step="0.5" defaultValue={3} />
                </div>
                <Button size="sm" type="submit" disabled={coursePending || !selectedDeptId}>
                  <Plus className="size-3.5" />
                  Add Catalog Course
                </Button>
              </form>

              <div className="divide-y divide-border pt-2">
                {deptCourses.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2 text-xs">
                    <span>
                      <span className="font-mono font-semibold text-primary">{c.code}</span> —{" "}
                      {c.title}
                    </span>
                    <span className="font-mono text-muted-foreground">{c.creditHours} Cr</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sections / Student Cohorts</CardTitle>
              <CardDescription>
                Define sections per academic year and year of study.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form action={sectionAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="departmentId" value={selectedDeptId} />
                <input type="hidden" name="academicYearId" value={selectedYearId} />
                {sectionState && !sectionState.ok ? (
                  <p className="text-xs text-absent">{sectionState.message}</p>
                ) : null}

                <div className="space-y-1">
                  <Label>Academic Year</Label>
                  <Select value={selectedYearId} onValueChange={setSelectedYearId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select academic year" />
                    </SelectTrigger>
                    <SelectContent>
                      {academicYears.map((y) => (
                        <SelectItem key={y.id} value={y.id}>
                          {y.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="sec-name">Section</Label>
                    <Input id="sec-name" name="name" required placeholder="Section A" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sec-year">Year of Study</Label>
                    <Input id="sec-year" name="yearOfStudy" type="number" min={1} max={7} defaultValue={3} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sec-prog">Program</Label>
                    <Input id="sec-prog" name="programType" defaultValue="Regular" />
                  </div>
                </div>

                <Button
                  size="sm"
                  type="submit"
                  disabled={sectionPending || !selectedDeptId || !selectedYearId}
                >
                  <Plus className="size-3.5" />
                  Create Section
                </Button>
              </form>

              <div className="divide-y divide-border pt-2">
                {deptSections.map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2 text-xs">
                    <span className="font-medium">
                      Year {s.yearOfStudy} · {s.name}
                    </span>
                    <Badge variant="neutral">{s.programType}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assignments" className="grid gap-6 lg:grid-cols-3">
          {/* Assign Lecturer */}
          <Card>
            <CardHeader>
              <CardTitle>Assign Lecturer</CardTitle>
              <CardDescription>Link verified lecturers to an active course offering.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={lectAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="courseOfferingId" value={selectedOfferingId} />
                <input type="hidden" name="lecturerUserId" value={selectedLecturerId} />
                {lectState?.ok ? <p className="text-xs text-present">Lecturer assigned.</p> : null}
                {lectState && !lectState.ok ? (
                  <p className="text-xs text-absent">{lectState.message}</p>
                ) : null}

                <div className="space-y-1">
                  <Label>Course Offering</Label>
                  <Select value={selectedOfferingId} onValueChange={setSelectedOfferingId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select offering" />
                    </SelectTrigger>
                    <SelectContent>
                      {offerings.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.courseCode} · {o.sectionLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>Verified Lecturer</Label>
                  <Select value={selectedLecturerId} onValueChange={setSelectedLecturerId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select lecturer" />
                    </SelectTrigger>
                    <SelectContent>
                      {lecturers.map((l) => (
                        <SelectItem key={l.userId} value={l.userId}>
                          {l.fullName} ({l.email})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  size="sm"
                  type="submit"
                  className="w-full"
                  disabled={lectPending || !selectedOfferingId || !selectedLecturerId}
                >
                  Assign Lecturer
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Enroll Student */}
          <Card>
            <CardHeader>
              <CardTitle>Enroll Student</CardTitle>
              <CardDescription>Enroll verified institutional students into offerings.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={enrollAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="courseOfferingId" value={selectedOfferingId} />
                <input type="hidden" name="studentUserId" value={selectedStudentId} />
                {enrollState?.ok ? <p className="text-xs text-present">Student enrolled.</p> : null}
                {enrollState && !enrollState.ok ? (
                  <p className="text-xs text-absent">{enrollState.message}</p>
                ) : null}

                <div className="space-y-1">
                  <Label>Course Offering</Label>
                  <Select value={selectedOfferingId} onValueChange={setSelectedOfferingId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select offering" />
                    </SelectTrigger>
                    <SelectContent>
                      {offerings.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.courseCode} · {o.sectionLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label>Verified Student</Label>
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select student" />
                    </SelectTrigger>
                    <SelectContent>
                      {students.map((s) => (
                        <SelectItem key={s.userId} value={s.userId}>
                          {s.fullName} {s.idNumber ? `(${s.idNumber})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <Button
                  size="sm"
                  type="submit"
                  className="w-full"
                  disabled={enrollPending || !selectedOfferingId || !selectedStudentId}
                >
                  Enroll Student
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Weekly Schedule */}
          <Card>
            <CardHeader>
              <CardTitle>Weekly Class Schedule</CardTitle>
              <CardDescription>Powers upcoming classes on student &amp; lecturer views.</CardDescription>
            </CardHeader>
            <CardContent>
              <form action={schedAction} className="space-y-3">
                <input type="hidden" name="institutionId" value={institutionId} />
                <input type="hidden" name="courseOfferingId" value={selectedOfferingId} />
                <input type="hidden" name="dayOfWeek" value={selectedDay} />
                {schedState?.ok ? <p className="text-xs text-present">Schedule added.</p> : null}
                {schedState && !schedState.ok ? (
                  <p className="text-xs text-absent">{schedState.message}</p>
                ) : null}

                <div className="space-y-1">
                  <Label>Course Offering</Label>
                  <Select value={selectedOfferingId} onValueChange={setSelectedOfferingId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select offering" />
                    </SelectTrigger>
                    <SelectContent>
                      {offerings.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.courseCode} · {o.sectionLabel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Day</Label>
                    <Select value={selectedDay} onValueChange={setSelectedDay}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAY_NAMES.map((day, idx) => (
                          <SelectItem key={day} value={String(idx)}>
                            {day}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sched-room">Room / Lab</Label>
                    <Input id="sched-room" name="roomLabel" required placeholder="B50-R204" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="sched-start">Starts</Label>
                    <Input id="sched-start" name="startsAtTime" type="time" required />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="sched-end">Ends</Label>
                    <Input id="sched-end" name="endsAtTime" type="time" required />
                  </div>
                </div>

                <Button
                  size="sm"
                  type="submit"
                  className="w-full"
                  disabled={schedPending || !selectedOfferingId}
                >
                  <CalendarClock className="size-3.5" />
                  Save Schedule Slot
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
}
