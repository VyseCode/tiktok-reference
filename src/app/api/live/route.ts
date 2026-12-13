import { handleError, ok } from "@/lib/errors";
import { listLive } from "@/lib/domain/videos-service";

export async function GET() {
  try {
    const videos = await listLive();
    return ok({ videos });
  } catch (error) {
    return handleError(error);
  }
}
