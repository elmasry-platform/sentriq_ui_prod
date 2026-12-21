import { redirect } from "next/navigation"

/** A bare workspace path lands on the workspace's home. */
export default function HseWorkspaceIndex() {
  redirect("/hse/overview")
}
