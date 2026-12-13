import { handleError, ok } from "@/lib/errors";
import { trendingHashtags } from "@/lib/domain/discover-service";

export async function GET() {
  try {
    const hashtags = await trendingHashtags(10);
    return ok({ hashtags });
  } catch (error) {
    return handleError(error);
  }
}
