import { handleRpc } from "../server/app.js";
import { deps } from "../server/deps.js";

export function POST(req: Request) {
  return handleRpc(req, deps());
}
