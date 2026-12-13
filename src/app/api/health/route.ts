import { connectDB } from "@/lib/db";
import { handleError, ok } from "@/lib/errors";

export async function GET() {
  try {
    await connectDB();
    return ok({ status: "ok" });
  } catch (error) {
    return handleError(error);
  }
}
