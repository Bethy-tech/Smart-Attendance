import type { Metadata } from "next";

import { QrScannerView } from "@/features/attendance/components/qr-scanner-view";
import { requireAuthenticatedContext } from "@/lib/auth/guards";

export const metadata: Metadata = {
  title: "Scan Attendance QR",
};

export default async function StudentScanPage() {
  await requireAuthenticatedContext();

  return <QrScannerView />;
}
