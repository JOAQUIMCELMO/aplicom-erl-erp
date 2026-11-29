/**
 * Evidência estrutural de acessibilidade nos CSS publicados pelo Vision.
 *
 * focoVisivel e movimentoReduzido não são opiniões do consumidor: precisam
 * estar no CSS que realmente é carregado. A medição é determinística e não
 * conhece aplicativo, tenant ou domínio.
 */
export interface AcessibilidadeCss {
  focoVisivel: boolean;
  movimentoReduzido: boolean;
}

export function medirAcessibilidadeCss(
  css: readonly string[],
): AcessibilidadeCss {
  const texto = css.join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  return {
    focoVisivel: /:focus-visible[^{}]*\{[^{}]*\boutline\s*:/.test(texto),
    movimentoReduzido: /@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce[^)]*\)/.test(texto),
  };
}
