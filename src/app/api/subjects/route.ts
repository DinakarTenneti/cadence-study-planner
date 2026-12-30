import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser, unauthorizedResponse } from "@/lib/session";
import { createSubjectForUser, listSubjects } from "@/lib/store";

export const dynamic = "force-dynamic";

const subjectSchema = z.object({
  name: z.string().min(1).max(100),
  code: z.string().min(1).max(20),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#0F5C56"),
  credits: z.number().min(0.5).max(12).default(3),
  instructor: z.string().max(100).optional(),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const subjects = await listSubjects(user.id);
    return NextResponse.json({ subjects });
  } catch {
    return NextResponse.json({ error: "Failed to load subjects" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = subjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid subject payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await createSubjectForUser(user.id, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create subject" }, { status: 500 });
  }
}
