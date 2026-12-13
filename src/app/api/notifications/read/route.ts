import { requireUser } from "@/lib/auth";
import { handleError, ok, readJson } from "@/lib/errors";
import { markReadSchema } from "@/lib/domain/schemas";
import { markNotificationsRead } from "@/lib/domain/discover-service";

export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body = markReadSchema.parse(await readJson(request));
    const result = await markNotificationsRead(session.userId, body);
    return ok(result);
  } catch (error) {
    return handleError(error);
  }
}
