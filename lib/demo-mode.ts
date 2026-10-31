/** Demo mode: labelled demo fixtures and the demo ribbon. Local and test only; ticket 06 adds the production guard. */
export const isDemoMode = (value: string | undefined) => value === "true"
