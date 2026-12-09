import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AttendanceStatusBadge } from "@/components/shared/status-badge";

describe("AttendanceStatusBadge", () => {
  it("renders all four core institutional attendance statuses", () => {
    render(
      <div>
        <AttendanceStatusBadge status="present" />
        <AttendanceStatusBadge status="absent" />
        <AttendanceStatusBadge status="excused" />
        <AttendanceStatusBadge status="pending_correction" />
      </div>,
    );

    expect(screen.getByText("Present")).toBeTruthy();
    expect(screen.getByText("Absent")).toBeTruthy();
    expect(screen.getByText("Excused")).toBeTruthy();
    expect(screen.getByText("Pending correction")).toBeTruthy();
  });
});
