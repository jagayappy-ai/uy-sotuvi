import { Link } from "react-router";
import { Empty } from "../components/ui";

export function NotFound({ text = "Bunday sahifa yo'q." }: { text?: string }) {
  return <Empty>{text} <Link to="/">Bino sxemasiga qaytish</Link></Empty>;
}
