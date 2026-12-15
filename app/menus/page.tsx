import { redirect } from "next/navigation";
import { getAuthenticatedServerContext } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Digital QR Menu Studio is temporarily disabled; route authenticated users
 * cleanly back to the QR Standees dashboard.
 */
export default async function MenusStudioPage() {
  const auth = await getAuthenticatedServerContext();
  redirect(auth ? "/dashboard" : "/login");
}
