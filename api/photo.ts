import { handlePhoto } from "../server/app.js";
import { deps } from "../server/deps.js";

export function GET(req: Request) {
  return handlePhoto(req, deps());
}
