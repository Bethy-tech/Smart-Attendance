import type { Metadata } from "next";

import { FoundationShowcase } from "./foundation-showcase";

export const metadata: Metadata = {
  title: "UI & Motion Foundation",
};

export default function FoundationPage() {
  return <FoundationShowcase />;
}
