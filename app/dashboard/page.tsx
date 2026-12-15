import { redirect } from "next/navigation";
import { getAuthenticatedServerContext } from "@/lib/supabase/server";
import { Card } from "@/lib/types";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

const DASHBOARD_PAGE_SIZE = 50;

export default async function DashboardPage() {
  const auth = await getAuthenticatedServerContext();
  if (!auth) {
    redirect("/login");
  }

  let initialCards: Card[] = [];
  let initialTotalCount = 0;
  let initialLoadError: string | undefined;

  try {
    const {
      data: cards,
      count,
      error,
    } = await auth.supabase
      .from("cards")
      .select("*", { count: "exact" })
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false })
      .range(0, DASHBOARD_PAGE_SIZE - 1);

    if (error) {
      console.error("[dashboard] Failed to load cards:", error.message);
      initialLoadError =
        "Could not load saved standees from Supabase. Check that supabase-setup.sql and supabase-subscription-migration.sql have been run.";
    } else if (Array.isArray(cards)) {
      initialCards = cards as Card[];
      initialTotalCount =
        typeof count === "number" ? count : initialCards.length;
    }
  } catch (err) {
    console.error("[dashboard] Unexpected cards query error:", err);
    initialLoadError =
      "Temporary connection issue loading standees from Supabase.";
  }

  return (
    <DashboardClient
      initialCards={initialCards}
      initialTotalCount={initialTotalCount}
      initialLoadError={initialLoadError}
      userId={auth.userId}
      userEmail={auth.userEmail}
    />
  );
}
