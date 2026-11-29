import { NextResponse } from "next/server";
import { publicQuestions } from "@/lib/winterMission";

// Read-only preview data. No account state, answer key, prizes, or database writes.
export async function GET() {
  return NextResponse.json({ questions: publicQuestions }, { headers: { "Cache-Control": "no-store" } });
}
