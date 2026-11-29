import React, { useState } from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { CampoData } from '../src/features/financas/CampoData';

interface HostProps {
  initial?: string | null;
  label?: string;
  erro?: string | null;
  invalido?: boolean;
  desabilitado?: boolean;
  onBlur?: () => void;
}

function Host({ initial = null, label = 'Data do lançamento', erro = null, invalido = false, desabilitado = false, onBlur }: HostProps) {
  const [valor, setValor] = useState<string | null>(initial);
  return (
    <ThemeProvider>
      <CampoData value={valor} onChange={setValor} label={label} erro={erro}
        invalido={invalido} desabilitado={desabilitado} onBlur={onBlur} />
      <Text testID="valor">{valor === null ? 'null' : valor}</Text>
    </ThemeProvider>
  );
}

const entrada = () => screen.getByLabelText('Data do lançamento');
const valorAtual = () => screen.getByTestId('valor').props.children;

function digitar(...digitos: string[]) {
  for (const digito of digitos) {
    fireEvent.changeText(entrada(), `${entrada().props.value}${digito}`);
  }
}

function digitarTexto(texto: string) {
  fireEvent.changeText(entrada(), texto);
}

function sair() {
  fireEvent(entrada(), 'blur');
}

function colarData(texto: string) {
  fireEvent.changeText(entrada(), texto);
}

describe('CampoData', () => {
  it('exibe a data da API como dd/mm/aaaa sem deslocar o fuso', () => {
    render(<Host initial="2026-01-01" />);
    expect(entrada().props.value).toBe('01/01/2026');
    expect(entrada().props.accessibilityLabel).toBe('Data do lançamento');
    expect(screen.queryByText('Data inválida.')).toBeNull();
  });

  it('aplica a máscara progressiva e emite AAAA-MM-DD', () => {
    render(<Host />);

    digitar('0', '1', '0', '2', '2', '0', '2', '6');
    expect(entrada().props.value).toBe('01/02/2026');
    expect(valorAtual()).toBe('2026-02-01');
  });

  it('aplica a máscara ao colar o texto completo de dígitos', () => {
    render(<Host />);

    digitarTexto('31122026');
    expect(entrada().props.value).toBe('31/12/2026');
    expect(valorAtual()).toBe('2026-12-31');
  });

  it('aceita colar AAAA-MM-DD, dd/mm/aaaa e d/m/aaaa', () => {
    render(<Host />);

    colarData('2026-12-31');
    expect(entrada().props.value).toBe('31/12/2026');
    expect(valorAtual()).toBe('2026-12-31');

    colarData('1/2/2026');
    expect(entrada().props.value).toBe('01/02/2026');
    expect(valorAtual()).toBe('2026-02-01');

    colarData('31/12/2026');
    expect(entrada().props.value).toBe('31/12/2026');
    expect(valorAtual()).toBe('2026-12-31');
  });

  it('recusa colagem inválida sem alterar o valor', () => {
    render(<Host initial="2026-01-01" />);

    colarData('31/02/2026');
    expect(entrada().props.value).toBe('01/01/2026');
    expect(valorAtual()).toBe('2026-01-01');
    expect(screen.queryByText('Data inválida.')).toBeNull();
  });

  it('mostra "Data inválida." e emite null para data impossível no blur', () => {
    render(<Host />);

    digitar('3', '1', '0', '2', '2', '0', '2', '6');
    sair();

    expect(valorAtual()).toBe('null');
    expect(entrada().props.value).toBe('31/02/2026');
    const erro = screen.getByText('Data inválida.');
    expect(erro.props.accessibilityRole).toBe('alert');
    expect(erro.props.accessibilityLiveRegion).toBe('polite');
  });

  it('mostra "Data inválida." para data incompleta no blur', () => {
    render(<Host />);

    digitar('0', '1', '0', '2');
    sair();

    expect(entrada().props.value).toBe('01/02');
    expect(valorAtual()).toBe('null');
    expect(screen.getByText('Data inválida.')).toBeTruthy();
  });

  it('emite null e limpa o erro quando o campo fica vazio', () => {
    render(<Host initial="2026-01-01" />);

    digitarTexto('');
    sair();

    expect(valorAtual()).toBe('null');
    expect(entrada().props.value).toBe('');
    expect(screen.queryByText('Data inválida.')).toBeNull();
  });

  it('dá precedência à mensagem de erro do formulário', () => {
    const primeira = render(<Host erro="Informe a data." invalido />);
    expect(primeira.getByText('Informe a data.').props.accessibilityRole).toBe('alert');

    const segunda = render(<Host />);
    expect(segunda.queryByText('Informe a data.')).toBeNull();
  });

  it('respeita o estado desabilitado', () => {
    const desabilitado = render(<Host desabilitado />);
    expect(desabilitado.getByLabelText('Data do lançamento').props.editable).toBe(false);
    expect(desabilitado.getByLabelText('Data do lançamento').props.accessibilityState).toMatchObject({ disabled: true });

    const habilitado = render(<Host />);
    expect(habilitado.getByLabelText('Data do lançamento').props.editable).toBe(true);
  });

  it('confirma o toque no Enter sem mudar o valor', () => {
    const onBlur = jest.fn();
    render(<Host initial="2026-01-01" onBlur={onBlur} />);

    fireEvent(entrada(), 'submitEditing');
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(valorAtual()).toBe('2026-01-01');
    expect(entrada().props.value).toBe('01/01/2026');
  });

  it('valida no Enter e mostra "Data inválida." como no blur', () => {
    const onBlur = jest.fn();
    render(<Host onBlur={onBlur} />);

    digitar('3', '1', '0', '2', '2', '0', '2', '6');
    fireEvent(entrada(), 'submitEditing');

    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(valorAtual()).toBe('null');
    expect(screen.getByText('Data inválida.')).toBeTruthy();
  });

  it('valor fora do contrato AAAA-MM-DD mostra "Data inválida." e mantém o modelo', () => {
    const onChange = jest.fn();
    const { getByLabelText, getByText } = render(
      <ThemeProvider>
        <CampoData value="2026-13-01" onChange={onChange} label="Data do lançamento" />
      </ThemeProvider>,
    );

    expect(getByLabelText('Data do lançamento').props.value).toBe('');
    expect(getByText('Data inválida.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('editar data preenchida (Backspace) mantém o texto parcial e emite null', () => {
    render(<Host initial="2026-01-01" />);
    expect(entrada().props.value).toBe('01/01/2026');

    fireEvent.changeText(entrada(), '01/01/202');
    expect(entrada().props.value).toBe('01/01/202');
    expect(valorAtual()).toBe('null');
  });

  it('selecionar tudo e digitar preserva o 1º dígito da nova data', () => {
    render(<Host initial="2026-01-01" />);

    fireEvent.changeText(entrada(), '3');

    expect(entrada().props.value).toBe('3');
    expect(valorAtual()).toBe('null');
  });

  it('mudança externa de value atualiza o texto exibido', () => {
    const onChange = jest.fn();
    const { getByLabelText, rerender } = render(
      <ThemeProvider>
        <CampoData value="2026-01-01" onChange={onChange} label="Data do lançamento" />
      </ThemeProvider>,
    );
    expect(getByLabelText('Data do lançamento').props.value).toBe('01/01/2026');

    rerender(
      <ThemeProvider>
        <CampoData value="2026-12-31" onChange={onChange} label="Data do lançamento" />
      </ThemeProvider>,
    );
    expect(getByLabelText('Data do lançamento').props.value).toBe('31/12/2026');
  });

  it('rejeita colagem/entrada com mais de 8 dígitos sem truncar', () => {
    render(<Host initial="2026-01-01" />);

    fireEvent.changeText(entrada(), '010220269999');
    expect(entrada().props.value).toBe('01/01/2026');
    expect(valorAtual()).toBe('2026-01-01');
    expect(screen.getByText('Data inválida.')).toBeTruthy();
  });
});
