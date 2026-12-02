import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import {
  Button, Divider, ErrorState, Label, LoadingSkeleton, PremiumCard, Row, Screen,
} from '../../components/ui';
import { useAuth } from '../../state/AuthProvider';
import { ApiError, isNetworkError } from '../../services/api';
import { resumo as buscarResumo } from '../../services/financas';
import { ResumoFinanceiro } from '../../types/financas';
import { formatarDataApi } from '../../domain/financas/data';
import {
  corDoResumo, periodoDoResumo, rotuloDoTipoResumo, sinalDoResumo,
} from '../../domain/financas/resumo';
import { formatarValorSaldo } from '../../domain/financas/saldos';
import { revisaoDasFinancas } from '../../domain/financas/revalidacao';
import { ErroDeFormulario, traduzirErroDeTransporte } from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { ModuloSeletor } from './ModuloSeletor';

/** Converte o erro do transporte no que a tela exibe; `detail`/corpo cru nunca são lidos. */
function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof ApiError) return traduzirErroDeTransporte(erro);
  // Sem `ApiError`, não repassa `Error.message` cru: falha de rede usa o texto do transporte; o resto
  // (inclusive corpo fora do contrato) cai no genérico.
  if (isNetworkError(erro)) return traduzirErroDeTransporte({ status: 0 });
  return { mensagem: 'Não foi possível carregar o resumo. Tente novamente.', campos: {} };
}

function statusDe(erro: unknown): number {
  return erro instanceof ApiError ? erro.status : 0;
}

/**
 * Formata centavos + moeda exatamente como vieram do servidor; valor não seguro ou moeda fora do
 * contrato vira `—` — a tela nunca inventa um `R$` (F1-T05 §13.6). Nenhuma soma/conversão acontece aqui.
 */
function valorFormatado(centavos: number, moeda: string): string {
  return formatarValorSaldo(centavos, moeda);
}

/** Texto da conta da próxima conta; o DTO pode trazer `null`/vazio e a tela nunca mostra um rótulo em branco. */
function nomeDaConta(nome: string | null): string {
  return nome && nome.trim() !== '' ? nome : 'Conta não informada';
}

/** Texto da categoria da próxima conta; `null`/vazio vira "Sem categoria" (mesma regra da lista). */
function nomeDaCategoria(nome: string | null): string {
  return nome && nome.trim() !== '' ? nome : 'Sem categoria';
}

/** Link textual com alvo de toque ≥ 44 px e nome acessível próprio (o rótulo visível é curto). */
function LinkAcao({ label, accessibilityLabel, onPress }: {
  label: string; accessibilityLabel: string; onPress: () => void;
}) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="link" accessibilityLabel={accessibilityLabel} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center',
      paddingHorizontal: tokens.space.sm, borderRadius: tokens.radius.sm,
      opacity: pressed ? 0.7 : 1 })}>
    <Row style={{ flexWrap: 'nowrap' }}>
      <Feather accessible={false} name="arrow-right" size={15} color={colors.primary} />
      <Text style={{ color: colors.primary, fontSize: tokens.font.caption,
        fontWeight: tokens.weight.semibold }}>{label}</Text>
    </Row>
  </Pressable>;
}

function LinhaValor({ rotulo, valor, tom }: {
  rotulo: string; valor: string; tom?: string;
}) {
  return <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
    <Label muted size="caption" style={{ flexShrink: 1 }}>{rotulo}</Label>
    <Label weight="bold" style={{ fontVariant: ['tabular-nums'], ...(tom ? { color: tom } : {}) }}>
      {valor}
    </Label>
  </Row>;
}

/**
 * Aba **Resumo** do módulo Finanças (F1-T08-mobile, contrato §8).
 *
 * Uma única leitura de `GET /api/financas/resumo`: o dashboard é o "hoje" do espaço (RN-080) e o cliente
 * só formata centavos e datas. O saldo das contas **ativas** e o das **arquivadas** são blocos separados e
 * **nunca somados** (RN-015/D243); receitas, despesas e o `resultadoMesCentavos` (que pode ser negativo)
 * são exibidos como vieram; as despesas por categoria raiz seguem a ordem do servidor e as próximas contas
 * também. Nenhum cálculo financeiro, nenhuma escrita e nada em `AsyncStorage`/`SecureStore`.
 */
export default function ResumoScreen() {
  const { session, expire } = useAuth();
  const { colors } = useTheme();
  const router = useRouter();

  const server = session?.server;
  const token = session?.token;

  const [dados, setDados] = useState<ResumoFinanceiro | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  /** Geração da carga: "Atualizar"/pull descartam a resposta de uma consulta antiga (fora de ordem). */
  const geracao = useRef(0);
  const montado = useRef(true);
  /** Revisão das escritas financeiras vista pela tela: só recarrega no foco quando outra aba escreveu. */
  const revisaoVista = useRef(revisaoDasFinancas());

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  const carregar = useCallback(async () => {
    if (!server || !token) { setCarregando(false); return; }
    const atual = ++geracao.current;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await buscarResumo(server, token);
      if (atual !== geracao.current || !montado.current) return;
      setDados(resposta);
      setCarregando(false);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      // Resposta fora do contrato vira erro com retry: nada de meia página com valor inventado.
      setDados(null);
      setErro(problemaDe(e).mensagem);
      setCarregando(false);
      if (statusDe(e) === 401) expire(token);
    }
  }, [server, token, expire]);

  useEffect(() => {
    // Troca de sessão descarta o resumo anterior (W4) e qualquer resposta em voo.
    geracao.current += 1;
    setDados(null);
    setErro(null);
    setCarregando(true);
    void carregar();
  }, [carregar]);

  // O resumo recarrega ao ganhar foco **somente** quando outra aba registrou uma escrita (ex.: lançamento
  // rápido). Sem escrita, o foco não dispara requisição e o dashboard continua o último válido.
  const carregarRef = useRef(carregar);
  useEffect(() => { carregarRef.current = carregar; }, [carregar]);
  useFocusEffect(useCallback(() => {
    if (revisaoDasFinancas() === revisaoVista.current) return;
    revisaoVista.current = revisaoDasFinancas();
    void carregarRef.current();
  }, []));

  if (!session) return null;

  /**
   * O último resumo válido continua na tela durante "Atualizar"/pull; só não há dashboard antes da primeira
   * resposta ou depois de um erro. A geração descarta a resposta antiga/fora de ordem e o erro limpa os
   * valores, então não há período misturado na tela.
   */
  const exibido = dados;
  const hoje = exibido ? formatarDataApi(exibido.hoje) ?? '—' : '—';
  const corDoResultado = exibido && exibido.resultadoMesCentavos < 0 ? colors.danger : undefined;

  return <Screen title="Resumo" eyebrow="FINANÇAS" subtitle="Seu mês em números."
    headerExtra={<ModuloSeletor />}
    refreshing={carregando && !!dados}
    onRefresh={() => { void carregar(); }}
    action={<Button title="Atualizar" icon="refresh-cw" variant="secondary" compact
      style={{ minHeight: tokens.touch }}
      onPress={() => { void carregar(); }} />}>
    <ErrorState message={erro} retry={() => { void carregar(); }} />
    {carregando && !dados ? <LoadingSkeleton rows={4} label="Carregando resumo" /> : null}

    {exibido ? <View accessibilityLiveRegion="polite" style={{ gap: tokens.space.md }}>
      <PremiumCard style={{ gap: tokens.space.sm }}>
        <Label size="subtitle" weight="bold">Quanto você tem hoje</Label>
        <Label muted size="micro">Calculado no servidor: a tela só formata os centavos e as datas.</Label>
        <LinhaValor rotulo="Saldo das contas ativas"
          valor={valorFormatado(exibido.saldoTotalCentavos, exibido.moeda)} />
        <LinhaValor rotulo="Previsto no fim do mês"
          valor={valorFormatado(exibido.saldoPrevistoFimMesCentavos, exibido.moeda)} />
        <Label muted size="micro">
          {`Só contas ativas, partindo do realizado de hoje (${hoje}).`}
        </Label>
        <Divider />
        <Label muted size="micro">Contas arquivadas — bloco separado, fora do total</Label>
        <LinhaValor rotulo="Saldo das contas arquivadas"
          valor={valorFormatado(exibido.saldoArquivadasCentavos, exibido.moeda)} />
        <Label muted size="micro">
          A tela não soma este bloco ao saldo das contas ativas (RN-015).
        </Label>
      </PremiumCard>

      <PremiumCard style={{ gap: tokens.space.sm }}>
        <Label size="subtitle" weight="bold">Receitas e despesas do mês</Label>
        <Label muted size="micro">{`Mês civil do servidor: ${periodoDoResumo(exibido.mesInicio, exibido.mesFim)}.`}</Label>
        <LinhaValor rotulo="Receitas" valor={valorFormatado(exibido.receitasMesCentavos, exibido.moeda)} />
        <LinhaValor rotulo="Despesas" valor={valorFormatado(exibido.despesasMesCentavos, exibido.moeda)} />
        <LinhaValor rotulo="Resultado do mês"
          valor={valorFormatado(exibido.resultadoMesCentavos, exibido.moeda)} tom={corDoResultado} />
        <Label muted size="micro">
          Receitas e despesas incluem pagas e pendentes do mês; transferências e ajustes ficam fora.
        </Label>
        <LinkAcao label="Ver todos os lançamentos"
          accessibilityLabel="Ver todos os lançamentos na aba Lançamentos"
          onPress={() => router.push('/financas/lancamentos')} />
      </PremiumCard>

      <PremiumCard style={{ gap: tokens.space.sm }}>
        <Label size="subtitle" weight="bold">Despesas por categoria</Label>
        <Label muted size="micro">
          Categoria principal, com as subcategorias somadas, na ordem do servidor.
        </Label>
        {exibido.despesasPorCategoria.length === 0
          ? <Label muted size="caption">Nenhuma despesa registrada no mês.</Label>
          : exibido.despesasPorCategoria.map(item => <View key={item.categoriaId}
            style={{ gap: tokens.space.xs }}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <Row style={{ flexWrap: 'nowrap', flex: 1 }}>
                <View accessible={false} testID={`cor-categoria-${item.categoriaId}`}
                  style={{ width: 12, height: 12, borderRadius: 6, marginTop: 4,
                    backgroundColor: corDoResumo(item.cor) ?? colors.border }} />
                <Label numberOfLines={1} style={{ flexShrink: 1 }}>{item.nome}</Label>
              </Row>
              <Label weight="bold" style={{ fontVariant: ['tabular-nums'] }}>
                {valorFormatado(item.centavos, exibido.moeda)}
              </Label>
            </Row>
            <LinkAcao label="Ver lançamentos"
              accessibilityLabel={`Ver lançamentos da categoria ${item.nome}`}
              onPress={() => router.push('/financas/lancamentos')} />
          </View>)}
        <Label muted size="micro">Os links abrem a aba Lançamentos com a lista completa.</Label>
      </PremiumCard>

      <PremiumCard style={{ gap: tokens.space.sm }}>
        <Label size="subtitle" weight="bold">Próximas contas</Label>
        <Label muted size="micro">
          Pendentes a partir de hoje, na ordem do servidor (até 10).
        </Label>
        {exibido.proximasContas.length === 0
          ? <Label muted size="caption">Nenhuma conta pendente a partir de hoje.</Label>
          : exibido.proximasContas.map(item => <View key={item.id} style={{ gap: 2 }}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <Label weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{item.descricao}</Label>
              <Label weight="bold" style={{ fontVariant: ['tabular-nums'],
                color: item.tipo === 'RECEITA' ? colors.success : colors.danger }}>
                {`${sinalDoResumo(item.tipo)} ${valorFormatado(item.valorCentavos, item.moeda)}`}
              </Label>
            </Row>
            <Label muted size="micro">
              {`${formatarDataApi(item.data) ?? '—'} · ${rotuloDoTipoResumo(item.tipo)}`}
            </Label>
            <Label muted size="micro">
              {`${nomeDaConta(item.contaNome)} · ${nomeDaCategoria(item.categoriaNome)}`}
            </Label>
          </View>)}
      </PremiumCard>
    </View> : null}
  </Screen>;
}
