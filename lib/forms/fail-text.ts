import { serverErrorText } from "../inspections/server-error-text.ts"
import type { ApiFailure } from "../server/client.ts"

/** One place for the text of a failed Forms call. Used for the first render and for every re-render after an EN/AR switch. */
export const failMessage = (r: Pick<ApiFailure, "kind" | "code">, lang: "en" | "ar"): string => serverErrorText(r.kind === "auth" ? "http_401" : r.code, lang)
