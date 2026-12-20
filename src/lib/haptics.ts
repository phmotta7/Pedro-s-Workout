/** Vibração curta e discreta em ações importantes (quando o aparelho suporta). */
export function haptic(pattern: number | number[] = 10): void {
  if (typeof navigator === 'undefined') return;
  if (!('vibrate' in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // alguns navegadores bloqueiam vibração sem gesto do usuário; ignorar
  }
}
