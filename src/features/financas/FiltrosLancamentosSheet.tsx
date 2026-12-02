import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { AppBottomSheet, Button, FilterChip, Input, Label, Row } from '../../components/ui';
import {
  CategoriaFinanceira, ContaFinanceira, FiltrosLancamentos, ROTULOS_STATUS_LANCAMENTO,
  ROTULOS_TIPO_LANCAMENTO, STATUS_LANCAMENTO, TipoLancamento,
} from '../../types/financas';
import { caminhoCategoria } from '../../domain/financas/lancamentos';
import {
  errosDoFormulario, filtrosDoFormulario, formularioDosFiltros, FormularioFiltros,
  MAX_TEXTO_BUSCA,
} from '../../domain/financas/consulta-lancamentos';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { CampoData } from './CampoData';

interface FiltrosLancamentosSheetProps {
  visible: boolean;
  /** Filtros aplicados na abertura: o formulário começa com o recorte atual. */
  filtros: FiltrosLancamentos;
  contas: ContaFinanceira[];
  categorias: CategoriaFinanceira[];
  /** `errors[]` do Problem Details da última aplicação (ex.: `ate` vindo do servidor). */
  errosServidor: Record<string, string>;
  bloqueado: boolean;
  onAplicar: (filtros: FiltrosLancamentos) => void;
  onLimpar: () => void;
  onFechar: () => void;
}

/** Erro de campo anunciado (mesmo padrão do formulário de lançamento). */
function ErroDoCampo({ texto }: { texto: string | null }) {
  const { colors } = useTheme();
  if (!texto) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: colors.danger, fontSize: tokens.font.caption }}>{texto}</Text>;
}

const TIPOS_FILTRO: readonly TipoLancamento[] = ['RECEITA', 'DESPESA', 'TRANSFERENCIA', 'AJUSTE'];

/**
 * Bottom sheet dos filtros da consulta de lançamentos (F1-T06-mobile, RF-032).
 *
 * O rascunho vive em memória até "Aplicar filtros"; **nada** é persistido (nem o texto de busca, que é dado do
 * usuário — W4). A validação local espelha a borda (`de`/`ate`, `de > ate`, texto até 100) e os `errors[]` do
 * servidor aparecem no campo correspondente (ex.: `ate`). Aplicar recarrega a primeira página; limpar volta ao
 * estado inicial. A ordem dos filtros não muda valor, ordem nem saldo.
 */
export function FiltrosLancamentosSheet({
  visible, filtros, contas, categorias, errosServidor, bloqueado, onAplicar, onLimpar, onFechar,
}: FiltrosLancamentosSheetProps) {
  const [formulario, setFormulario] = useState<FormularioFiltros>(
    () => formularioDosFiltros(filtros));
  const [tentou, setTentou] = useState(false);
  // O `CampoData` emite `null` para uma data parcial; sem esta sinalização o "Aplicar" viraria "sem período".
  const [deIncompleta, setDeIncompleta] = useState(false);
  const [ateIncompleta, setAteIncompleta] = useState(false);
  const dataIncompleta = deIncompleta || ateIncompleta;

  const locais = tentou ? errosDoFormulario(formulario) : {};
  const MENSAGEM_DATA_INCOMPLETA = 'Informe a data completa (dd/mm/aaaa) ou deixe o campo em branco.';

  function erroDoCampo(campo: string): string | null {
    if (Object.prototype.hasOwnProperty.call(errosServidor, campo)) return errosServidor[campo];
    return locais[campo] ?? null;
  }

  function alterar(parcial: Partial<FormularioFiltros>) {
    setFormulario(atual => ({ ...atual, ...parcial }));
  }

  function aplicar() {
    setTentou(true);
    if (dataIncompleta) return;
    if (Object.keys(errosDoFormulario(formulario)).length > 0) return;
    onAplicar(filtrosDoFormulario(formulario));
  }

  return <AppBottomSheet visible={visible} title="Filtrar lançamentos"
    subtitle="Combine período, conta, categoria, status, tipo e busca."
    onClose={onFechar}>
    <View style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Período</Label>
      <Row>
        <View style={{ flex: 1, minWidth: 140, gap: 4 }}>
          <Label muted size="micro">De</Label>
          <CampoData value={formulario.de} label="Data inicial do filtro"
            onChange={de => alterar({ de })} onValidade={setDeIncompleta}
            erro={erroDoCampo('de') ?? (deIncompleta ? MENSAGEM_DATA_INCOMPLETA : null)}
            invalido={!!erroDoCampo('de') || deIncompleta} desabilitado={bloqueado} />
        </View>
        <View style={{ flex: 1, minWidth: 140, gap: 4 }}>
          <Label muted size="micro">Até</Label>
          <CampoData value={formulario.ate} label="Data final do filtro"
            onChange={ate => alterar({ ate })} onValidade={setAteIncompleta}
            erro={erroDoCampo('ate') ?? (ateIncompleta ? MENSAGEM_DATA_INCOMPLETA : null)}
            invalido={!!erroDoCampo('ate') || ateIncompleta} desabilitado={bloqueado} />
        </View>
      </Row>
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Conta do filtro" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Conta</Label>
      <Row>
        <FilterChip title="Todas as contas" selected={formulario.contaId === null}
          role="radio" minHeight={tokens.touch} accessibilityLabel="Filtrar por todas as contas"
          onPress={() => alterar({ contaId: null })} />
        {contas.map(conta => <FilterChip key={conta.id}
          title={`${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
          role="radio" minHeight={tokens.touch}
          accessibilityLabel={`Filtrar pela conta ${conta.nome}${conta.arquivada ? ' (arquivada)' : ''}`}
          selected={formulario.contaId === conta.id}
          onPress={() => alterar({ contaId: conta.id })} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('contaId')} />
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Categoria do filtro" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Categoria</Label>
      <Row>
        <FilterChip title="Todas as categorias" selected={formulario.categoriaId === null}
          role="radio" minHeight={tokens.touch} accessibilityLabel="Filtrar por todas as categorias"
          onPress={() => alterar({ categoriaId: null })} />
        {categorias.map(categoria => {
          const caminho = caminhoCategoria(categorias, categoria.id) ?? categoria.nome;
          return <FilterChip key={categoria.id}
            title={`${caminho}${categoria.arquivada ? ' (arquivada)' : ''}`}
            role="radio" minHeight={tokens.touch}
            accessibilityLabel={`Filtrar pela categoria ${caminho}${categoria.arquivada ? ' (arquivada)' : ''}`}
            selected={formulario.categoriaId === categoria.id}
            onPress={() => alterar({ categoriaId: categoria.id })} />;
        })}
      </Row>
      <Label muted size="micro">
        Filtrar por uma categoria principal inclui as subcategorias dela.
      </Label>
      <ErroDoCampo texto={erroDoCampo('categoriaId')} />
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Status do filtro" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Status</Label>
      <Row>
        <FilterChip title="Todos" selected={formulario.status === null} role="radio"
          minHeight={tokens.touch} accessibilityLabel="Filtrar por todos os status"
          onPress={() => alterar({ status: null })} />
        {STATUS_LANCAMENTO.map(status => <FilterChip key={status}
          title={ROTULOS_STATUS_LANCAMENTO[status]} selected={formulario.status === status}
          role="radio" minHeight={tokens.touch}
          accessibilityLabel={`Filtrar por status ${ROTULOS_STATUS_LANCAMENTO[status]}`}
          onPress={() => alterar({ status })} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('status')} />
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Tipo do filtro" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Tipo</Label>
      <Row>
        <FilterChip title="Todos" selected={formulario.tipo === null} role="radio"
          minHeight={tokens.touch} accessibilityLabel="Filtrar por todos os tipos"
          onPress={() => alterar({ tipo: null })} />
        {TIPOS_FILTRO.map(tipo => <FilterChip key={tipo}
          title={ROTULOS_TIPO_LANCAMENTO[tipo]} selected={formulario.tipo === tipo}
          role="radio" minHeight={tokens.touch}
          accessibilityLabel={`Filtrar por tipo ${ROTULOS_TIPO_LANCAMENTO[tipo]}`}
          onPress={() => alterar({ tipo })} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('tipo')} />
    </View>

    <View style={{ gap: 6 }}>
      <Input label="Buscar na descrição ou observação" value={formulario.texto}
        onChangeText={texto => alterar({ texto: texto.normalize('NFC') })}
        maxLength={MAX_TEXTO_BUSCA} autoCapitalize="none" editable={!bloqueado}
        placeholder="Mercado, aluguel…" invalid={!!erroDoCampo('texto')}
        hint="Sem diferenciar maiúsculas; até 100 caracteres. O texto fica só nesta tela." />
      <ErroDoCampo texto={erroDoCampo('texto')} />
    </View>

    <Button title="Aplicar filtros" icon="filter" disabled={bloqueado || dataIncompleta}
      onPress={aplicar} />
    <Button title="Limpar filtros" variant="secondary" disabled={bloqueado} onPress={onLimpar} />
  </AppBottomSheet>;
}
