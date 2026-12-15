import { NextResponse, type NextRequest } from "next/server";
import { isProtectedPath, updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  try {
    return await updateSession(request);
  } catch (err) {
    console.error("[proxy] Unhandled middleware error; failing closed:", err);
    const { pathname } = request.nextUrl;
    if (isProtectedPath(pathname) || pathname === "/") {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next({ request });
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|supabase(?:/|$)|media(?:/|$)|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
