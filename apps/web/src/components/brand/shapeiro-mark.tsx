/**
 * Logo do Shape On: um S em traço único, de ponta arredondada, com a "luz de ligado" acesa no alto.
 * O S usa a cor do texto (ponha a classe de cor por fora); a luz usa a cor da marca.
 */
export const SHAPE_ON_S = 'M70 30C66 22 58 18 49 18C37 18 29 25 29 34C29 44 38 47 50 50C62 53 71 57 71 67C71 76 62 82 50 82C40 82 32 78 29 70';

export function ShapeiroMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}
      aria-label={title} data-testid="brand-mark">
      <path d={SHAPE_ON_S} fill="none" stroke="currentColor" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="80.5" cy="16.5" r="7" fill="var(--shapeiro-brand, #c8f23a)" />
    </svg>
  );
}
