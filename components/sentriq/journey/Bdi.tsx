/**
 * Bidirectional isolation for anything that is not prose.
 *
 * A code, id, email, timestamp or formula inside Arabic text breaks in three
 * ways without this: it wraps mid-token (`INS-` / `2026-015`), its punctuation
 * jumps to the wrong side, and a leading minus or trailing colon renders as if
 * it belonged to the surrounding sentence. `<bdi dir="ltr">` fixes all three,
 * and tabular figures keep columns of codes aligned.
 */
export function Bdi({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <bdi dir="ltr" className={`inline-block whitespace-nowrap sq-tabular ${className}`}>
      {children}
    </bdi>
  )
}

/** A record code (INS-2026-015, FND-001, ACT-039, NSM-01) in its monospace face. */
export function Code({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <Bdi className={`font-mono text-[0.86em] ${className}`}>{children}</Bdi>
}

/** A timestamp or date, isolated so an Arabic sentence cannot reorder it. */
export function Stamp({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <Bdi className={`font-mono text-[0.86em] ${className}`}>{children}</Bdi>
}
