/** A global closure always takes precedence over the individual branch state. */
export function isBranchSuggestionClosed(roundStatus: string, branchClosedAt?: string | null): boolean {
  return roundStatus === "closed" || Boolean(branchClosedAt);
}