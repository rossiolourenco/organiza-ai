import React from 'react';
import { Text, View } from 'react-native';
import { Button, Label, PremiumCard, Row, ToggleRow } from '../../components/ui';
import { formatarDataApi } from '../../domain/financas/data';
import { formatarValorSaldo } from '../../domain/financas/saldos';
import { tokens, useTheme } from '../../theme/ThemeProvider';
import { SaldosDoEspaco } from '../../types/financas';
import { CampoData } from './CampoData';

interface SaldosCardProps {
  /** Última leitura válida do servidor; `null` enquanto carrega, após erro ou antes da primeira resposta. */
  saldos: SaldosDoEspaco | null;
  carregando: boolean;
  /** Problema da leitura de saldos (independente do erro da lista de contas). */
  erro: string | null;
  /** `errors[data]` do Problem Details: marcado no campo da data. */
  erroCampo: string | null;
  /** Data digitada (estado do `CampoData`) — `AAAA-MM-DD` ou `null` enquanto incompleta. */
  dataReferencia: string | null;
  incluirArquivadas: boolean;
  /** Escritas/recargas da tela em andamento: só o "Atualizar" espera, os demais controles seguem. */
  atualizando: boolean;
  onDataChange: (valor: string | null) => void;
  onConsultar: () => void;
  onHoje: () => void;
  onAlternarArquivadas: (valor: boolean) => void;
  onTentarNovamente: () => void;
  onAtualizar: () => void;
}

/**
 * Card "Saldos" da tela de Contas (F1-T05 §13, contrato §8).
 *
 * Só apresenta o que o servidor devolveu: o realizado/previsto de cada conta aparece na linha da conta
 * (`ContasScreen`) e aqui ficam os **dois totais** em centavos + moeda, exatamente como vieram — nenhum
 * valor é somado, subtraído ou convertido (ADR-0003/D168). A data de referência usa o `CampoData` da
 * F0-T08; "Hoje" reconsulta **sem** `data` para o servidor decidir o fuso (RN-080). O erro dos saldos é
 * local ao card e não derruba a lista de contas.
 */
export function SaldosCard({
  saldos, carregando, erro, erroCampo, dataReferencia, incluirArquivadas, atualizando,
  onDataChange, onConsultar, onHoje, onAlternarArquivadas, onTentarNovamente, onAtualizar,
}: SaldosCardProps) {
  const { colors } = useTheme();
  const dataAplicada = saldos ? formatarDataApi(saldos.data) ?? '—' : '—';
  const hojeDoEspaco = saldos ? formatarDataApi(saldos.hoje) ?? '—' : '—';
  const ancoradoEmHoje = !!saldos && saldos.data !== saldos.hoje;
  const notaTotais = incluirArquivadas
    ? 'Os totais vêm do servidor e incluem as contas arquivadas porque você as incluiu.'
    : 'Os totais vêm do servidor e somam as contas incluídas no saldo. Contas arquivadas ficam fora por padrão.';

  return <PremiumCard style={{ gap: tokens.space.sm }}>
    <Label size="subtitle" weight="bold">Quanto você tem e quanto terá</Label>
    <Label muted size="micro">Calculado no servidor: a tela só formata os centavos e as datas.</Label>

    <CampoData label="Data de referência" value={dataReferencia} onChange={onDataChange}
      erro={erroCampo} invalido={!!erroCampo} />

    <Row>
      <Button title="Ver saldo" compact disabled={carregando} onPress={onConsultar} />
      <Button title="Hoje" compact variant="soft" disabled={carregando} onPress={onHoje} />
      <Button title="Atualizar" icon="refresh-cw" compact variant="secondary" disabled={atualizando}
        onPress={onAtualizar} />
    </Row>

    <ToggleRow label="Incluir contas arquivadas no saldo" value={incluirArquivadas}
      onChange={onAlternarArquivadas} />

    {carregando ? <Text accessibilityRole="progressbar"
      style={{ color: colors.muted, fontSize: tokens.font.caption }}>Carregando saldos…</Text> : null}

    {!carregando && erro ? <View accessibilityRole="alert" style={{ gap: tokens.space.sm }}>
      <Text style={{ color: colors.danger, fontSize: tokens.font.caption }}>{erro}</Text>
      <Button title="Tentar novamente os saldos" icon="refresh-cw" variant="secondary" compact
        onPress={onTentarNovamente} />
    </View> : null}

    {/* Região viva persistente: existe desde a montagem para o leitor de tela anunciar a troca dos totais. */}
    <View accessibilityLiveRegion="polite" style={{ gap: tokens.space.xs }}>
      {saldos && !carregando ? <>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <Label muted size="caption">{`Realizado em ${dataAplicada}`}</Label>
          <Label weight="bold" style={{ fontVariant: ['tabular-nums'] }}>
            {formatarValorSaldo(saldos.totalRealizadoCentavos, saldos.moeda)}
          </Label>
        </Row>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <Label muted size="caption">{`Previsto em ${dataAplicada}`}</Label>
          <Label weight="bold" style={{ fontVariant: ['tabular-nums'] }}>
            {formatarValorSaldo(saldos.totalPrevistoCentavos, saldos.moeda)}
          </Label>
        </Row>
      </> : null}
    </View>

    {saldos && !carregando ? <>
      <Label muted size="micro">{notaTotais}</Label>
      {ancoradoEmHoje ? <Label muted size="micro">
        {`O previsto parte do realizado de hoje (${hojeDoEspaco}); a data limita os pendentes.`}
      </Label> : null}
      {saldos.contas.length === 0 ? <Label muted size="caption">
        Nenhuma conta para exibir saldo.
      </Label> : null}
    </> : null}
  </PremiumCard>;
}
