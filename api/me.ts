import { handleMe } from "../server/app.js";
import { deps } from "../server/deps.js";

export function GET(req: Request) {
  return handleMe(req, deps());
}
