"use client";

import { CheckCircle2, Info, Layers3, QrCode, ShieldCheck } from "lucide-react";
import { useState } from "react";

import { PageTransition } from "@/components/motion/primitives";
import { AttendanceStatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function FoundationShowcase() {
  const [selectedContext, setSelectedContext] = useState("aastu-pilot");
  const [sampleInput, setSampleInput] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <PageTransition className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <Badge variant="default">Design System · Phase 0</Badge>
          <h1 className="text-2xl font-semibold tracking-tight">UI & Motion Foundation</h1>
          <p className="max-w-2xl text-sm text-secondary-foreground">
            Interactive reference for Smart Attendance tokens, accessible Radix-backed UI
            primitives, light/dark surface contrast, and reduced-motion-safe interactions.
          </p>
        </div>
      </div>

      <Tabs defaultValue="tokens">
        <TabsList>
          <TabsTrigger value="tokens">Tokens & Badges</TabsTrigger>
          <TabsTrigger value="controls">Form & Overlay Controls</TabsTrigger>
          <TabsTrigger value="states">Loading & Empty States</TabsTrigger>
        </TabsList>

        <TabsContent value="tokens" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Semantic Attendance Statuses</CardTitle>
              <CardDescription>
                Consistent, high-contrast status indicators across light and dark modes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <AttendanceStatusBadge status="present" />
                <AttendanceStatusBadge status="absent" />
                <AttendanceStatusBadge status="excused" />
                <AttendanceStatusBadge status="pending_correction" />
              </div>
              <Separator />
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-md border border-border bg-canvas p-2.5">
                  <div className="mb-1.5 h-6 rounded-sm border border-border bg-canvas" />
                  <p className="font-mono text-[11px]">bg-canvas</p>
                </div>
                <div className="rounded-md border border-border bg-surface p-2.5">
                  <div className="mb-1.5 h-6 rounded-sm border border-border bg-surface" />
                  <p className="font-mono text-[11px]">bg-surface</p>
                </div>
                <div className="rounded-md border border-border bg-muted p-2.5">
                  <div className="mb-1.5 h-6 rounded-sm border border-border bg-muted" />
                  <p className="font-mono text-[11px]">bg-muted</p>
                </div>
                <div className="rounded-md border border-border bg-surface p-2.5">
                  <div className="mb-1.5 h-6 rounded-sm bg-primary" />
                  <p className="font-mono text-[11px]">bg-primary</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Typography & Interactive Buttons</CardTitle>
              <CardDescription>
                Tabular numerals for timestamps, IDs, and attendance percentages.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button>Primary Action</Button>
                <Button variant="secondary">Secondary</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="destructive">Reject</Button>
              </div>
              <Separator />
              <div className="space-y-1.5 rounded-md border border-border bg-muted/40 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-secondary-foreground">Monospace ID / Code</span>
                  <span className="font-mono tabular-nums text-foreground">SEng-3042 · ETS0412/14</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-secondary-foreground">Tabular Window Timer</span>
                  <span className="font-mono tabular-nums text-primary">04:58 remaining</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="controls" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Accessible Form Primitives</CardTitle>
              <CardDescription>
                Consistent focus rings, keyboard navigation, and clear labels.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="institutional-email">Institutional Email Preview</Label>
                <Input
                  id="institutional-email"
                  type="email"
                  placeholder="name@aastustudent.edu.et"
                  value={sampleInput}
                  onChange={(e) => setSampleInput(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Context Selector</Label>
                <Select value={selectedContext} onValueChange={setSelectedContext}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select context" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aastu-pilot">AASTU Institutional Context</SelectItem>
                    <SelectItem value="club-context">Organization / Club Context</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Dialog & Tooltip Overlays</CardTitle>
              <CardDescription>
                Portal-rendered overlays with escape-key dismissal and focus trapping.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <ShieldCheck className="size-4" />
                    Preview Modal Dialog
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Audit-Logged Confirmation Pattern</DialogTitle>
                    <DialogDescription>
                      Destructive or sensitive attendance operations will require explicit
                      confirmation and server-side reason logging in Phase 3.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="flex items-center gap-2 rounded-md border border-border bg-muted/50 p-3 text-xs text-secondary-foreground">
                    <CheckCircle2 className="size-4 shrink-0 text-present" />
                    <span>Accessible Radix Dialog focus management verified.</span>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>
                      Close
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <Info className="size-4" />
                    Hover Tooltip
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  Respects prefers-reduced-motion globally via MotionProvider.
                </TooltipContent>
              </Tooltip>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="states" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Skeleton Loading States</CardTitle>
              <CardDescription>
                Calm structural placeholders matching layout dimensions without layout shift.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Skeleton className="size-10 rounded-md" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
              <Skeleton className="h-20 w-full" />
            </CardContent>
          </Card>

          <EmptyState
            icon={QrCode}
            title="No attendance module connected yet"
            description="Phase 0 isolates UI primitives and routing boundaries without introducing mock attendance data. Live sessions begin in Phase 3."
            action={
              <Button variant="secondary" size="sm" disabled>
                <Layers3 className="size-3.5" />
                Scheduled for Phase 3
              </Button>
            }
          />
        </TabsContent>
      </Tabs>
    </PageTransition>
  );
}
