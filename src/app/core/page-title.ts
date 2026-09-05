import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';

const BASE = 'Ciclo — Coleta & Reciclagem';

/**
 * Define o título do documento como "<titleKey traduzido> · <base>" e o mantém
 * em sincronia com o idioma ativo. Chamar de um construtor de componente /
 * contexto de injeção. Sem chave, usa só o título base.
 */
export function usePageTitle(titleKey?: string) {
  const transloco = inject(TranslocoService);
  const destroyRef = inject(DestroyRef);

  if (!titleKey) {
    document.title = BASE;
    return;
  }

  // selectTranslate espera o JSON do idioma carregar e reemite a cada troca de
  // idioma — translate() puro devolveria a própria chave no primeiro render.
  transloco
    .selectTranslate(titleKey)
    .pipe(takeUntilDestroyed(destroyRef))
    .subscribe((title) => {
      document.title = title ? `${title} · ${BASE}` : BASE;
    });
}

/** Define um título já resolvido (código da rota, número do MTR…). */
export function setLiteralTitle(title: string) {
  document.title = title ? `${title} · ${BASE}` : BASE;
}

export const BASE_TITLE = BASE;
