import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { Button, ErrorState, Input, Label, PremiumCard, Row } from '../../components/ui';
import {
  corCategoriaValida, iconeCategoriaValido, NOME_MAXIMO_CATEGORIA, nomeCategoriaValido,
} from '../../domain/financas/categorias';
import {
  CategoriaFinanceira, CategoriaFinanceiraAtualizacao, CategoriaFinanceiraCriacao,
  NATUREZAS_CATEGORIA, NaturezaCategoria, ROTULOS_NATUREZA,
} from '../../types/financas';
import { categoryColors, tokens, useTheme } from '../../theme/ThemeProvider';
import { ICONES_CATEGORIA } from './iconesCategoria';

interface CategoriaFormularioProps {
  /** Categoria em edição; `null` cria uma nova (raiz ou subcategoria). */
  categoria: CategoriaFinanceira | null;
  /** Raiz da categoria em edição (para exibir "Subcategoria de …"); `null` quando é raiz. */
  paiAtual: CategoriaFinanceira | null;
  /** Raiz já escolhida pelo atalho "Adicionar subcategoria"; `null` abre como categoria principal. */
  paiPadrao: CategoriaFinanceira | null;
  /** Raízes **ativas** que podem receber subcategoria (a tela filtra pela natureza escolhida). */
  paisDisponiveis: CategoriaFinanceira[];
  salvando: boolean;
  bloqueado: boolean;
  /** Segundos do `Retry-After` de um 429; bloqueia novo envio enquanto durar. */
  esperaSegundos: number | null;
  /** Mensagem do Problem Details da última escrita. */
  erroGeral: string | null;
  /** `errors[]` por campo do 400/409/422 do servidor. */
  errosCampo: Record<string, string>;
  /** Criação: raiz (`categoriaPaiId: null`) ou subcategoria (natureza herdada da raiz). */
  onSalvarCriacao: (dados: CategoriaFinanceiraCriacao) => void;
  /** Edição: só nome/cor/ícone + `versao`; natureza e pai são imutáveis (D20). */
  onSalvarEdicao: (dados: CategoriaFinanceiraAtualizacao) => void;
  onCancelar: () => void;
  /** Chamado quando o usuário edita algo: limpa a mensagem/erros do servidor. */
  onEditar: () => void;
}

/** Botão de opção (natureza/categoria principal) com alvo de toque de 44 px e estado acessível. */
function Opcao({ rotulo, acessibilidade, selecionado, desabilitado = false, onPress }: {
  rotulo: string; acessibilidade?: string; selecionado: boolean; desabilitado?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={acessibilidade ?? rotulo}
    accessibilityState={{ selected: selecionado, disabled: desabilitado }} disabled={desabilitado}
    onPress={onPress}
    style={({ pressed }) => [{ minHeight: 44, paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: tokens.radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      borderColor: selecionado ? colors.primary : colors.border,
      backgroundColor: selecionado ? colors.primarySoft : colors.surface,
      opacity: desabilitado ? 0.5 : pressed ? 0.8 : 1 }]}>
    <Text style={{ color: selecionado ? colors.primary : colors.text, fontSize: tokens.font.caption,
      fontWeight: selecionado ? tokens.weight.bold : tokens.weight.medium }}>{rotulo}</Text>
  </Pressable>;
}

/** Amostra de cor: 46×46 com estado selecionado por borda e rótulo acessível. */
function CorOpcao({ valor, rotulo, selecionado, onPress }: {
  valor: string | null; rotulo: string; selecionado: boolean; onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="radio" accessibilityLabel={rotulo}
    accessibilityState={{ selected: selecionado }} onPress={onPress}
    style={({ pressed }) => [{ width: 46, height: 46, borderRadius: 15, alignItems: 'center',
      justifyContent: 'center', borderWidth: selecionado ? 2 : 1,
      borderColor: selecionado ? colors.text : colors.border, opacity: pressed ? 0.8 : 1 }]}>
    {valor ? <View style={{ width: 28, height: 28, borderRadius: 10, backgroundColor: valor }} />
      : <Feather name="slash" size={16} color={colors.muted} />}
  </Pressable>;
}

/** Erro de campo anunciado (o `Input` compartilhado não tem `role="alert"` no texto). */
function ErroDoCampo({ texto }: { texto: string | null }) {
  const { colors } = useTheme();
  if (!texto) return null;
  return <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
    style={{ color: colors.danger, fontSize: tokens.font.caption }}>{texto}</Text>;
}

/**
 * Formulário de criação/edição de categoria (F1-T02, contrato §8.2).
 *
 * Criação: **raiz** (nome, natureza, cor e ícone) ou **subcategoria** (raiz escolhida entre as
 * ativas da mesma natureza; a natureza é herdada dela e fica travada). Edição: só nome/cor/ícone,
 * com a `versao` lida — natureza e nível aparecem como texto fixo e não vão no `PUT` (RC-04/D20).
 * A validação local espelha a borda (RC-03); a autoridade continua sendo o servidor, cujos
 * `errors[]` chegam por `errosCampo`.
 */
export function CategoriaFormulario({
  categoria, paiAtual, paiPadrao, paisDisponiveis, salvando, bloqueado, esperaSegundos,
  erroGeral, errosCampo, onSalvarCriacao, onSalvarEdicao, onCancelar, onEditar,
}: CategoriaFormularioProps) {
  const { colors } = useTheme();

  const [nome, setNome] = useState(categoria?.nome ?? '');
  const [natureza, setNatureza] = useState<NaturezaCategoria>(
    categoria?.natureza ?? paiPadrao?.natureza ?? 'DESPESA');
  const [paiId, setPaiId] = useState<number | null>(
    categoria ? null : paiPadrao?.id ?? null);
  const [cor, setCor] = useState<string | null>(
    categoria && corCategoriaValida(categoria.cor) ? categoria.cor : null);
  const [icone, setIcone] = useState<string | null>(
    categoria && iconeCategoriaValido(categoria.icone) ? categoria.icone || null : null);
  const [tocados, setTocados] = useState<Record<string, boolean>>({});
  const [mensagem, setMensagem] = useState<string | null>(null);

  const naturezas = categoria ? [categoria.natureza] : NATUREZAS_CATEGORIA;
  const paisDaNatureza = paisDisponiveis.filter(pai => pai.natureza === natureza);
  const naturezTravada = !categoria && paiId !== null;
  const cores = categoria?.cor && corCategoriaValida(categoria.cor)
    && !categoryColors.includes(categoria.cor) ? [...categoryColors, categoria.cor] : categoryColors;
  const icones = icone && !ICONES_CATEGORIA.some(opcao => opcao.valor === icone)
    ? [...ICONES_CATEGORIA, { valor: icone, rotulo: `Atual (${icone})` }] : ICONES_CATEGORIA;

  const titulo = categoria ? 'Editar categoria'
    : paiId !== null ? 'Nova subcategoria' : 'Nova categoria';
  const nivelAtual = categoria
    ? categoria.categoriaPaiId === null ? 'Categoria principal'
      : paiAtual ? `Subcategoria de ${paiAtual.nome}` : 'Subcategoria'
    : null;

  function validarCampos(): Record<string, string> {
    const erros: Record<string, string> = {};
    if (!nome.trim()) erros.nome = 'Informe o nome da categoria.';
    else if (nome.trim().length > NOME_MAXIMO_CATEGORIA) {
      erros.nome = `O nome deve ter até ${NOME_MAXIMO_CATEGORIA} caracteres.`;
    } else if (!nomeCategoriaValido(nome)) {
      erros.nome = "Use ao menos uma letra ou número e não use caracteres invisíveis, de controle, '<' ou '>'.";
    }
    if (!corCategoriaValida(cor)) erros.cor = 'Escolha uma cor válida.';
    if (!iconeCategoriaValido(icone)) erros.icone = 'Escolha um ícone válido.';
    return erros;
  }

  const locais = validarCampos();

  function erroDoCampo(campo: string): string | null {
    if (Object.prototype.hasOwnProperty.call(errosCampo, campo)) return errosCampo[campo];
    return tocados[campo] ? locais[campo] ?? null : null;
  }

  function tocar(campo: string) {
    setTocados(atual => (atual[campo] ? atual : { ...atual, [campo]: true }));
  }

  function limparErrosDoServidor() {
    setMensagem(null);
    onEditar();
  }

  function escolherNatureza(valor: NaturezaCategoria) {
    if (naturezTravada) return;
    setNatureza(valor);
    // A lista de raízes é filtrada pela natureza: um pai de outra natureza deixaria de aparecer.
    if (paiId !== null) setPaiId(null);
    limparErrosDoServidor();
  }

  function escolherPai(pai: CategoriaFinanceira | null) {
    setPaiId(pai ? pai.id : null);
    if (pai) setNatureza(pai.natureza);
    limparErrosDoServidor();
  }

  function enviar() {
    if (salvando || bloqueado || esperaSegundos !== null) return;
    setTocados({ nome: true, cor: true, icone: true });
    setMensagem(null);
    if (Object.keys(locais).length > 0) {
      setMensagem('Confira os campos destacados.');
      return;
    }
    if (categoria) {
      // Natureza e categoria principal não vão no corpo: são imutáveis (RC-04/D20).
      onSalvarEdicao({ nome: nome.trim(), cor, icone: icone || null, versao: categoria.versao });
      return;
    }
    onSalvarCriacao({
      nome: nome.trim(), natureza, categoriaPaiId: paiId, cor, icone: icone || null,
    });
  }

  return <PremiumCard style={{ gap: tokens.space.md }}>
    <Label size="subtitle" weight="bold">{titulo}</Label>
    <Label muted size="caption">
      {categoria
        ? 'A edição substitui nome, cor e ícone. A natureza e a categoria principal não mudam.'
        : 'Categorias principais agrupam subcategorias, e a subcategoria herda a natureza da principal.'}
    </Label>
    <ErrorState message={erroGeral} />
    {esperaSegundos !== null ? <Label muted size="caption">
      Aguarde {esperaSegundos} segundos antes de tentar novamente.
    </Label> : null}

    <View style={{ gap: 6 }}>
      <Input label="Nome da categoria" value={nome}
        onChangeText={texto => { setNome(texto); limparErrosDoServidor(); }}
        onBlur={() => tocar('nome')} maxLength={NOME_MAXIMO_CATEGORIA} autoCapitalize="sentences"
        invalid={!!erroDoCampo('nome')} placeholder="Moradia, Mercado…" />
      <ErroDoCampo texto={erroDoCampo('nome')} />
    </View>

    {categoria ? <View style={{ gap: 2 }}>
      <Label size="caption" weight="semibold" muted>Natureza e nível</Label>
      <Label>{ROTULOS_NATUREZA[categoria.natureza]} · {nivelAtual}</Label>
      <Label muted size="micro">Não mudam depois de criados.</Label>
      <ErroDoCampo texto={erroDoCampo('natureza')} />
      <ErroDoCampo texto={erroDoCampo('categoriaPaiId')} />
    </View> : <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Natureza da categoria" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Natureza</Label>
        <Row>
          {naturezas.map(valor => <Opcao key={valor} rotulo={ROTULOS_NATUREZA[valor]}
            acessibilidade={`Natureza ${ROTULOS_NATUREZA[valor]}`} selecionado={natureza === valor}
            desabilitado={naturezTravada} onPress={() => escolherNatureza(valor)} />)}
        </Row>
        {naturezTravada ? <Label muted size="micro">
          A natureza é herdada da categoria principal.
        </Label> : null}
        <ErroDoCampo texto={erroDoCampo('natureza')} />
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel="Categoria principal" style={{ gap: 6 }}>
        <Label size="caption" weight="semibold" muted>Categoria principal</Label>
        <Row>
          <Opcao rotulo="Nenhuma (raiz)" acessibilidade="Categoria principal: nenhuma (raiz)"
            selecionado={paiId === null} onPress={() => escolherPai(null)} />
          {paisDaNatureza.map(pai => <Opcao key={pai.id} rotulo={pai.nome}
            acessibilidade={`Categoria principal: ${pai.nome}`} selecionado={paiId === pai.id}
            onPress={() => escolherPai(pai)} />)}
        </Row>
        <Label muted size="micro">
          Escolher uma categoria principal cria uma subcategoria; a natureza vem dela.
        </Label>
        <ErroDoCampo texto={erroDoCampo('categoriaPaiId')} />
      </View>
    </>}

    <View accessibilityRole="radiogroup" accessibilityLabel="Cor da categoria" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Cor (opcional)</Label>
      <Row>
        <CorOpcao valor={null} rotulo="Sem cor" selecionado={cor === null}
          onPress={() => { setCor(null); limparErrosDoServidor(); }} />
        {cores.map(valor => <CorOpcao key={valor} valor={valor} rotulo={`Cor ${valor}`}
          selecionado={cor === valor} onPress={() => { setCor(valor); limparErrosDoServidor(); }} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('cor')} />
    </View>

    <View accessibilityRole="radiogroup" accessibilityLabel="Ícone da categoria" style={{ gap: 6 }}>
      <Label size="caption" weight="semibold" muted>Ícone (opcional)</Label>
      <Row>
        <Opcao rotulo="Sem ícone" acessibilidade="Ícone Sem ícone" selecionado={icone === null}
          onPress={() => { setIcone(null); limparErrosDoServidor(); }} />
        {icones.map(opcao => <Opcao key={opcao.valor} rotulo={opcao.rotulo}
          acessibilidade={`Ícone ${opcao.rotulo}`} selecionado={icone === opcao.valor}
          onPress={() => { setIcone(opcao.valor); limparErrosDoServidor(); }} />)}
      </Row>
      <ErroDoCampo texto={erroDoCampo('icone')} />
    </View>

    {mensagem ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={{ color: colors.danger, fontSize: tokens.font.caption }}>{mensagem}</Text> : null}
    <Button title={categoria ? 'Salvar alterações' : paiId !== null ? 'Criar subcategoria' : 'Criar categoria'}
      icon="check" loading={salvando} disabled={bloqueado || esperaSegundos !== null} onPress={enviar} />
    <Button title="Cancelar" variant="secondary" disabled={salvando} onPress={onCancelar} />
  </PremiumCard>;
}
