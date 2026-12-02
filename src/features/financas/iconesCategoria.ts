import React from 'react';
import Feather from '@expo/vector-icons/Feather';

/**
 * Ícones das categorias financeiras no app (F1-T02).
 *
 * O contrato guarda um **slug** (`[a-z0-9-]`, até 40) e o catálogo padrão do backend usa nomes do
 * vocabulário do web (`home`, `utensils`, `shopping-bag`…), que **não** são os nomes do Feather. O
 * mapa abaixo traduz só os slugs conhecidos; um slug desconhecido não vira ícone inventado — a tela
 * mostra a cor da categoria (D24). A API aceita qualquer slug, então o valor atual é sempre
 * preservado ao editar.
 */

export type IconeFeather = React.ComponentProps<typeof Feather>['name'];

/** Slugs do catálogo padrão (`CategoriasPadrao` no backend) e o ícone equivalente no Feather. */
const MAPA: Record<string, IconeFeather> = {
  home: 'home',
  utensils: 'coffee',
  car: 'truck',
  heart: 'heart',
  book: 'book',
  smile: 'smile',
  'shopping-bag': 'shopping-bag',
  dots: 'more-horizontal',
  wallet: 'credit-card',
  laptop: 'monitor',
  chart: 'bar-chart-2',
  tag: 'tag',
};

/** Opções oferecidas pelo formulário; os mesmos slugs do catálogo, sem inventar vocabulário. */
export const ICONES_CATEGORIA: { valor: string; rotulo: string }[] = [
  { valor: 'home', rotulo: 'Moradia' },
  { valor: 'utensils', rotulo: 'Alimentação' },
  { valor: 'car', rotulo: 'Transporte' },
  { valor: 'heart', rotulo: 'Saúde' },
  { valor: 'book', rotulo: 'Educação' },
  { valor: 'smile', rotulo: 'Lazer' },
  { valor: 'shopping-bag', rotulo: 'Compras' },
  { valor: 'wallet', rotulo: 'Carteira' },
  { valor: 'laptop', rotulo: 'Trabalho' },
  { valor: 'chart', rotulo: 'Investimentos' },
  { valor: 'tag', rotulo: 'Etiqueta' },
  { valor: 'dots', rotulo: 'Outros' },
];

/** Ícone exibido para o slug; `null` para vazio ou desconhecido (a tela cai na cor). */
export function iconeDaCategoria(slug: string | null): IconeFeather | null {
  if (!slug) return null;
  return Object.prototype.hasOwnProperty.call(MAPA, slug) ? MAPA[slug] : null;
}
