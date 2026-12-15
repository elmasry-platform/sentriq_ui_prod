import { redirect } from "next/navigation"

/** A bare workspace path lands on the workspace's home. */
export default function PlatformWorkspaceIndex() {
  redirect("/platform/overview")
}
