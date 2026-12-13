import { connection } from "next/server";
import { getSession } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { suggestedCreators } from "@/lib/domain/users-service";

export async function GET() {
  try {
    await connection();
    const session = await getSession();
    const users = await suggestedCreators(session?.userId ?? null, 6);
    return ok({ users });
  } catch (error) {
    return handleError(error);
  }
}
