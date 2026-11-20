/**
 * Simulacros (contrato 28): numerados en su propia serie y mostrados como «S-3». El número real sigue igual.
 */
export function incidentNumberLabel(number: number | null | undefined, isDrill: boolean | null | undefined): string {
  if (number === null || number === undefined) return '';
  return isDrill ? `S-${number}` : String(number);
}

/** «Emergencia 45» o «Simulacro S-3». */
export function incidentTitle(number: number | null | undefined, isDrill: boolean | null | undefined): string {
  const label = incidentNumberLabel(number, isDrill);
  return isDrill ? `Simulacro ${label}`.trim() : `Emergencia ${label}`.trim();
}
