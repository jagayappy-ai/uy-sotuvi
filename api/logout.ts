import { handleLogout } from "../server/app.js";

export function POST() {
  return handleLogout();
}
