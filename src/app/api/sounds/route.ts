import { handleError, ok } from "@/lib/errors";
import { listSounds } from "@/lib/domain/discover-service";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const { sounds, nextCursor } = await listSounds(url.searchParams.get("cursor"), url.searchParams.get("limit"));
    return ok({ sounds }, 200, { nextCursor });
  } catch (error) {
    return handleError(error);
  }
}
