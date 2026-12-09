// @vitest-environment node
import { describe, expect, it } from "vitest";

import { parseRosterCsv } from "@/lib/validation/academics";

describe("Institutional CSV roster parser", () => {
  it("parses valid CSV rows with headers and quoted names", () => {
    const csv = `institutional_id_number,email,full_name,intended_role,department_code
ETS0412/14,abebe.kebede@aastustudent.edu.et,"Kebede, Abebe",student,seng
STAFF-019,hana.t@aastu.edu.et,Dr. Hana Tesfaye,lecturer,CS`;

    const res = parseRosterCsv(csv);
    expect(res.errors).toHaveLength(0);
    expect(res.rows).toHaveLength(2);
    expect(res.rows[0]).toEqual({
      institutionalIdNumber: "ETS0412/14",
      email: "abebe.kebede@aastustudent.edu.et",
      fullName: "Kebede, Abebe",
      intendedRole: "student",
      departmentCode: "SENG",
    });
    expect(res.rows[1]?.intendedRole).toBe("lecturer");
  });

  it("reports duplicate emails and invalid roles per line", () => {
    const csv = `ETS01,dup@aastustudent.edu.et,Student One,student,SENG
ETS02,dup@aastustudent.edu.et,Student Dup,student,SENG
ETS03,bad@aastustudent.edu.et,Invalid Role,class_rep,SENG`;

    const res = parseRosterCsv(csv);
    expect(res.rows).toHaveLength(1);
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0]?.line).toBe(2);
    expect(res.errors[1]?.line).toBe(3);
  });
});
