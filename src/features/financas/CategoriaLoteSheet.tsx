import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { AppBottomSheet, Button, FilterChip, Label, Row } from '../../components/ui';
import {
  CategoriaFinanceira, NaturezaCategoria, ROTULOS_NATUREZA,
} from '../../types/financas';
import { caminhoCategoria } from '../../domain/financas/lancamentos';
import { categoriasParaLote } from '../../domain/financas/lote-lancamentos';
import { tokens, useTheme } from '../../theme/ThemeProvider';

interface CategoriaLoteSheetProps {
  visible: boolean;
  /** Natureza única da seleção (`null` = vazia ou misturando receita/despesa). */
  natureza: NaturezaCategoria | null;
  categorias: CategoriaFinanceira[];
  /** `errors[]` do 422 do lote (ex.: `categoriaId` em `NATUREZA_INCOMPATIVEL`). */
  erros: Record<string, string>;
  ocupado: boolean;
  onAplicar: (categoriaId: number) => void;
  onFechar: () => void;
}

/**
 * Bottom sheet de `MUDAR_CATEGORIA` em lote (F1-T06-mobile, RF-033/RF-09).
 *
 * Só oferece categorias **ativas** da natureza única da seleção (D199 do web); com naturezas mistas a ação é
 * explicada e não há envio. O erro do servidor (`errors[categoriaId]`, ex.: natureza incompatível) aparece no
 * campo; a seleção e as versões continuam nas mãos da tela. Nenhum valor é alterado aqui além da categoria.
 */
export function CategoriaLoteSheet({
  visible, natureza, categorias, erros, ocupado, onAplicar, onFechar,
}: CategoriaLoteSheetProps) {
  const { colors } = useTheme();
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [tentou, setTentou] = useState(false);

  useEffect(() => {
    if (visible) {
      setCategoriaId(null);
      setTentou(false);
    }
  }, [visible]);

  const disponiveis = natureza === null ? [] : categoriasParaLote(categorias, natureza);
  const erroDoCampo = erros.categoriaId
    ?? (tentou && categoriaId === null ? 'Escolha a categoria.' : null);

  function aplicar() {
    setTentou(true);
    if (categoriaId === null || natureza === null) return;
    onAplicar(categoriaId);
  }

  return <AppBottomSheet visible={visible} title="Mudar categoria em lote"
    subtitle="A categoria vale para todos os lançamentos selecionados."
    onClose={() => { if (!ocupado) onFechar(); }}>
    {natureza === null ? <Label muted>
      A seleção mistura receitas e despesas (ou está vazia). Selecione lançamentos de uma única natureza
      para mudar a categoria.
    </Label> : <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Nova categoria"
        style={{ gap: tokens.space.sm }}>
        <Label size="caption" weight="semibold" muted>
          Categoria de {ROTULOS_NATUREZA[natureza].toLowerCase()}
        </Label>
        <Row>
          {disponiveis.map(categoria => {
            const caminho = caminhoCategoria(categorias, categoria.id) ?? categoria.nome;
            return <FilterChip key={categoria.id} title={caminho} role="radio"
              minHeight={tokens.touch}
              selected={categoriaId === categoria.id}
              onPress={() => { setCategoriaId(categoria.id); setTentou(false); }} />;
          })}
        </Row>
        {disponiveis.length === 0 ? <Label muted size="micro">
          Nenhuma categoria ativa de {ROTULOS_NATUREZA[natureza].toLowerCase()}. Crie ou desarquive uma
          em Planejar › Categorias.
        </Label> : null}
        {erroDoCampo ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
          style={{ color: colors.danger, fontSize: tokens.font.caption }}>{erroDoCampo}</Text> : null}
      </View>
      <Button title="Aplicar mudança de categoria" icon="check"
        disabled={ocupado || categoriaId === null} onPress={aplicar} />
    </>}
    <Button title="Cancelar" variant="secondary" disabled={ocupado} onPress={onFechar} />
  </AppBottomSheet>;
}
