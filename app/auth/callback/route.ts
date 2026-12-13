import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const recovery = request.nextUrl.searchParams.get("next") === "/reset-password";
  const failure = "/login?authError=1";
  const response = new NextResponse(null, {
    status: 307,
    headers: {
      Location: code ? (recovery ? "/reset-password" : "/") : failure,
      "Cache-Control": "private, no-store",
    },
  });
  if (!code) return response;
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
        },
      },
    },
  );
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) response.headers.set("Location", failure);
  return response;
}
