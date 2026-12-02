import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  Button, EmptyState, ErrorState, Label, LoadingSkeleton, PremiumCard, Row, Screen,
} from '../../components/ui';
import { ApiError } from '../../services/api';
import { historicoLancamento } from '../../services/financas';
import { EventoHistoricoLancamento } from '../../types/financas';
import { useAuth } from '../../state/AuthProvider';
import { formatarDataHoraApi } from '../../domain/financas/data';
import {
  autorDoEvento, camposDoEvento, moedaDoEvento, rotuloOperacao, textoDoValor,
} from '../../domain/financas/historico-lancamentos';
import {
  ErroDeFormulario, traduzirErroDeTransporte,
} from '../../domain/financas/problema-api';
import { tokens, useTheme } from '../../theme/ThemeProvider';

interface HistoricoLancamentoScreenProps {
  /** Id da perna/lançamento carregado na lista (opaco; nunca vem de deep link). */
  lancamentoId: number;
  descricao: string;
  /** Volta para a lista preservando o estado dela (mesma aba, sem rota nova). */
  onVoltar: () => void;
}

function problemaDe(erro: unknown): ErroDeFormulario {
  if (erro instanceof ApiError) return traduzirErroDeTransporte(erro);
  return { mensagem: 'Não foi possível concluir a ação. Tente novamente.', campos: {} };
}

/**
 * Histórico de alterações de um lançamento/perna (F1-T06-mobile, RF-033/RN-112).
 *
 * Tela própria dentro da aba Lançamentos (header e "Voltar" próprios), **sem rota/deep link**: o id vem do item
 * carregado e é opaco. Lê `GET /api/financas/lancamentos/{id}/historico` em `id desc`, com "Carregar mais" pelo
 * cursor, `antes`/`depois` só dos campos conhecidos (dinheiro/data/`—` para nulo), autor legível e **sem** IP/UA.
 * A leitura não grava nada: nenhum dado vai para `AsyncStorage`/`SecureStore`. 404 e 401 têm tratamento próprio.
 */
export function HistoricoLancamentoScreen({
  lancamentoId, descricao, onVoltar,
}: HistoricoLancamentoScreenProps) {
  const { session, expire } = useAuth();
  const { colors } = useTheme();

  const server = session?.server;
  const token = session?.token;

  const [eventos, setEventos] = useState<EventoHistoricoLancamento[]>([]);
  const [proximoCursor, setProximoCursor] = useState<string | null>(null);
  const [temMais, setTemMais] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const geracao = useRef(0);
  const montado = useRef(true);
  const maisEmVoo = useRef(false);

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  const carregar = useCallback(async () => {
    if (!server || !token) { setCarregando(false); return; }
    const atual = ++geracao.current;
    setCarregando(true);
    setErro(null);
    setEventos([]);
    setProximoCursor(null);
    setTemMais(false);
    try {
      const pagina = await historicoLancamento(server, token, lancamentoId);
      if (atual !== geracao.current || !montado.current) return;
      setEventos(pagina.itens);
      setProximoCursor(pagina.proximoCursor);
      setTemMais(pagina.temMais);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 401) {
        if (token) expire(token);
        return;
      }
      // 404: o lançamento foi excluído (a trilha continua no banco, mas a rota não a expõe mais).
      setErro(status === 404
        ? 'Este lançamento não existe mais. O histórico não está disponível.'
        : problemaDe(e).mensagem);
    } finally {
      if (atual === geracao.current && montado.current) setCarregando(false);
    }
  }, [server, token, lancamentoId, expire]);

  useEffect(() => {
    geracao.current += 1;
    setEventos([]);
    void carregar();
  }, [carregar]);

  // Botão "Voltar" do Android: a tela de histórico é renderizada só quando ativa (mesma aba, sem rota), então o
  // efeito de foco cobre exatamente o período em que ela está na frente. O evento é consumido (true) para não
  // sair da aba; o "Voltar" do header continua chamando o mesmo `onVoltar`.
  useFocusEffect(useCallback(() => {
    const inscricao = BackHandler.addEventListener('hardwareBackPress', () => {
      onVoltar();
      return true;
    });
    return () => inscricao.remove();
  }, [onVoltar]));

  async function carregarMais() {
    if (!server || !token || !proximoCursor || maisEmVoo.current || carregando) return;
    maisEmVoo.current = true;
    const atual = geracao.current;
    setCarregandoMais(true);
    setErro(null);
    try {
      const pagina = await historicoLancamento(server, token, lancamentoId, {
        cursor: proximoCursor,
      });
      if (atual !== geracao.current || !montado.current) return;
      setEventos(atuais => {
        const vistos = new Set(atuais.map(evento => evento.id));
        return [...atuais, ...pagina.itens.filter(evento => !vistos.has(evento.id))];
      });
      setProximoCursor(pagina.proximoCursor);
      setTemMais(pagina.temMais);
    } catch (e) {
      if (atual !== geracao.current || !montado.current) return;
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 401) {
        if (token) expire(token);
        return;
      }
      setErro(problemaDe(e).mensagem);
    } finally {
      maisEmVoo.current = false;
      if (montado.current) setCarregandoMais(false);
    }
  }

  const usuarioId = session?.id ?? null;

  return <Screen title={`Histórico de ${descricao}`} eyebrow="FINANÇAS"
    subtitle="Quem alterou, quando e o antes/depois. Nenhum endereço IP é exibido."
    onBack={onVoltar}>
    {erro ? <ErrorState message={erro} retry={() => { void carregar(); }} /> : null}

    {carregando && eventos.length === 0
      ? <LoadingSkeleton rows={3} label="Carregando histórico" /> : null}

    {!carregando && !erro && eventos.length === 0 ? <EmptyState
      title="Nenhuma alteração registrada"
      detail="Criar, editar ou excluir este lançamento gera um evento no histórico."
      icon="clock" /> : null}

    {eventos.map(evento => {
      const moeda = moedaDoEvento(evento);
      const campos = camposDoEvento(evento);
      return <PremiumCard key={evento.id} style={{ gap: tokens.space.sm }}>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <Label weight="bold" style={{ flex: 1 }}>{rotuloOperacao(evento.operacao)}</Label>
          <Label muted size="caption">
            {formatarDataHoraApi(evento.ocorridoEm) ?? '—'}
          </Label>
        </Row>
        <Label muted size="micro">{autorDoEvento(evento, usuarioId)}</Label>
        {campos.length === 0
          ? <Label muted size="caption">Sem campos alterados.</Label>
          : campos.map(campo => <View key={campo.campo} style={{ gap: 2 }}>
            <Label size="micro" weight="semibold" style={{ color: colors.primary }}>
              {campo.rotulo}
            </Label>
            <Row style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <Text style={{ flex: 1, color: colors.muted, fontSize: tokens.font.caption,
                fontVariant: ['tabular-nums'] }}>
                {textoDoValor(campo.campo, campo.antes, moeda)}
              </Text>
              <Text style={{ color: colors.muted, fontSize: tokens.font.caption }}> → </Text>
              <Text style={{ flex: 1, color: colors.text, fontSize: tokens.font.caption,
                fontVariant: ['tabular-nums'] }}>
                {textoDoValor(campo.campo, campo.depois, moeda)}
              </Text>
            </Row>
          </View>)}
      </PremiumCard>;
    })}

    {temMais && !erro ? <Button title={carregandoMais ? 'Carregando…' : 'Carregar mais histórico'}
      variant="secondary" loading={carregandoMais} disabled={carregandoMais}
      onPress={() => { void carregarMais(); }} /> : null}
  </Screen>;
}
