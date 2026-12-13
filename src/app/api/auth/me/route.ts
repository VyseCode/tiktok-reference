import { Types } from "mongoose";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models";
import { handleError, ok } from "@/lib/errors";
import { publicUser } from "@/lib/domain/serialize";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || !Types.ObjectId.isValid(session.userId)) return ok({ user: null });
    await connectDB();
    const user = await User.findById(session.userId).lean();
    if (!user) return ok({ user: null });
    return ok({ user: publicUser(user, { selfId: String(user._id) }) });
  } catch (error) {
    return handleError(error);
  }
}
