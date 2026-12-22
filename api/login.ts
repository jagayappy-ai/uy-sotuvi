import { handleLogin } from "../server/app.js";
import { deps } from "../server/deps.js";

export function POST(req: Request) {
  return handleLogin(req, deps());
}
