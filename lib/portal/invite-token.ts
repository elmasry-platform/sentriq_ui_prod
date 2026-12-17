/** The invitation token travels in the URL fragment so it is never sent to a server or logged.
 *  Returns the token, or "" when the fragment has no well-formed token. */
export function parseInviteToken(hash: string): string {
  const m = /(?:^|[#?&])token=([0-9a-f]{32,256})/i.exec(hash)
  return m ? m[1] : ""
}

/** The link a platform operator sends to the invitee. The token rides in the fragment, which
 *  is the same place the accept page reads it from (parseInviteToken) and never reaches a server. */
export function buildAcceptLink(origin: string, token: string): string {
  const base = origin.replace(/\/+$/, "")
  return `${base}/invite/accept#token=${token}`
}
