import { requireUser } from "@/lib/auth";
import { handleError, ok } from "@/lib/errors";
import { creatorAnalytics } from "@/lib/domain/videos-service";

export async function GET() {
  try {
    const session = await requireUser();
    const analytics = await creatorAnalytics(session.userId);
    return ok({ analytics });
  } catch (error) {
    return handleError(error);
  }
}
