import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * Public digital QR menu pages are temporarily disabled.
 */
export default function DisabledPublicMenuPage() {
  notFound();
}
