import { NextRequest, NextResponse } from "next/server";
import { createAuthServerClient } from "@/lib/supabase/auth-server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const supabase = await createAuthServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("user_contexts")
    .select("*")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ contexts: data });
}

export async function POST(request: NextRequest) {
  const supabase = await createAuthServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { projects, interests, raw_context, label = "default" } = body;

  if (!projects || !Array.isArray(projects) || projects.length === 0) {
    return NextResponse.json(
      { error: "At least one project is required" },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from("user_contexts")
    .upsert(
      {
        user_id: user.id,
        label,
        projects,
        interests: interests || null,
        raw_context: raw_context || {},
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,label" },
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Invalidate personalized feed cache so next "For You" load recomputes
  const admin = createAdminClient();
  await admin
    .from("personalized_feed_cache")
    .delete()
    .eq("user_id", user.id);

  return NextResponse.json({ context: data });
}
