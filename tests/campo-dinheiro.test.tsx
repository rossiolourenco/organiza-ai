import React, { useState } from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { CampoDinheiro } from '../src/features/financas/CampoDinheiro';

interface HostProps {
  initial?: number | null;
  moeda?: string | null;
  label?: string;
  erro?: string | null;
  invalido?: boolean;
  desabilitado?: boolean;
  onBlur?: () => void;
}

function Host({ initial = null, moeda = 'BRL', label = 'Valor do lançamento', erro = null, invalido = false, desabilitado = false, onBlur }: HostProps) {
  const [valor, setValor] = useState<number | null>(initial);
  return (
    <ThemeProvider>
      <CampoDinheiro value={valor} onChange={setValor} label={label} moeda={moeda} erro={erro}
        invalido={invalido} desabilitado={desabilitado} onBlur={onBlur} />
      <Text testID="valor">{valor === null ? 'null' : String(valor)}</Text>
    </ThemeProvider>
  );
}

const entrada = () => screen.getByLabelText('Valor do lançamento');
const valorAtual = () => screen.getByTestId('valor').props.children;

function digitar(...digitos: string[]) {
  for (const digito of digitos) {
    fireEvent.changeText(entrada(), `${entrada().props.value}${digito}`);
  }
}

function colar(texto: string) {
  fireEvent.changeText(entrada(), texto);
}

function selecionarTudo() {
  fireEvent(entrada(), 'selectionChange', {
    nativeEvent: { selection: { start: 0, end: entrada().props.value.length } },
  });
}

describe('CampoDinheiro', () => {
  it('exibe o valor recebido do formulário em pt-BR', () => {
    render(<Host initial={123456} />);
    expect(entrada().props.value).toBe('R$ 1.234,56');
    expect(entrada().props.accessibilityLabel).toBe('Valor do lançamento');
    expect(screen.queryByText('Valor inválido.')).toBeNull();
  });

  it('aplica a máscara de centavos da direita para a esquerda e emite inteiros', () => {
    render(<Host />);
    expect(entrada().props.value).toBe('');

    const esperado = [
      ['1', 'R$ 0,01', '1'],
      ['2', 'R$ 0,12', '12'],
      ['3', 'R$ 1,23', '123'],
      ['4', 'R$ 12,34', '1234'],
      ['5', 'R$ 123,45', '12345'],
      ['6', 'R$ 1.234,56', '123456'],
    ] as const;

    for (const [digito, texto, centavos] of esperado) {
      digitar(digito);
      expect(entrada().props.value).toBe(texto);
      expect(valorAtual()).toBe(centavos);
    }
  });

  it('aceita colar valores em pt-BR e na forma decimal da RN-002', () => {
    render(<Host />);

    colar('R$ 1.234,56');
    expect(valorAtual()).toBe('123456');
    expect(entrada().props.value).toBe('R$ 1.234,56');

    colar('1234.56');
    expect(valorAtual()).toBe('123456');
  });

  it('ignora colagem inválida e mantém o valor anterior', () => {
    render(<Host initial={500} />);

    colar('abc');
    expect(valorAtual()).toBe('500');
    expect(entrada().props.value).toBe('R$ 5,00');
  });

  it('reduz um centavo no Backspace e permite limpar pelo campo', () => {
    render(<Host initial={123456} />);

    fireEvent.changeText(entrada(), entrada().props.value.slice(0, -1));
    expect(valorAtual()).toBe('12345');
    expect(entrada().props.value).toBe('R$ 123,45');

    fireEvent.changeText(entrada(), '');
    expect(valorAtual()).toBe('null');
    expect(entrada().props.value).toBe('');
  });

  it('marca tocado no blur sem mudar o valor', () => {
    const onBlur = jest.fn();
    render(<Host initial={123456} onBlur={onBlur} />);

    fireEvent(entrada(), 'blur');
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(valorAtual()).toBe('123456');
  });

  it('confirma o toque no Enter sem mudar o valor', () => {
    const onBlur = jest.fn();
    render(<Host initial={123456} onBlur={onBlur} />);

    fireEvent(entrada(), 'submitEditing');
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(valorAtual()).toBe('123456');
    expect(entrada().props.value).toBe('R$ 1.234,56');
  });

  it('respeita o estado desabilitado', () => {
    const primeira = render(<Host desabilitado initial={100} />);
    expect(primeira.getByLabelText('Valor do lançamento').props.editable).toBe(false);
    expect(primeira.getByLabelText('Valor do lançamento').props.accessibilityState).toMatchObject({ disabled: true });

    const segunda = render(<Host initial={100} />);
    expect(segunda.getByLabelText('Valor do lançamento').props.editable).toBe(true);
  });

  it('expõe erro acessível com texto de alerta e anuncia o erro', () => {
    const primeira = render(<Host erro="Informe um valor maior que zero." invalido />);
    const erro = primeira.getByText('Informe um valor maior que zero.');
    expect(erro.props.accessibilityRole).toBe('alert');
    expect(erro.props.accessibilityLiveRegion).toBe('polite');

    const segunda = render(<Host />);
    expect(segunda.queryByText('Informe um valor maior que zero.')).toBeNull();
  });

  it('usa a moeda informada na exibição', () => {
    render(<Host moeda="USD" initial={123456} />);
    expect(entrada().props.value).toBe('US$ 1.234,56');
  });

  it('normaliza moeda vazia, minúscula, símbolo ou escala diferente sem quebrar o render', () => {
    const { rerender } = render(<Host initial={123456} moeda="" />);
    for (const moeda of ['', 'brl', 'R$', 'JPY']) {
      rerender(<Host initial={123456} moeda={moeda} />);
      expect(entrada().props.value).toBe('R$ 1.234,56');
    }
  });

  it('cola o símbolo da moeda do campo (US$ em USD) e recusa o de outra moeda', () => {
    render(<Host moeda="USD" />);

    colar('US$ 1.234,56');
    expect(valorAtual()).toBe('123456');
    expect(entrada().props.value).toBe('US$ 1.234,56');

    colar('R$ 9,99');
    expect(valorAtual()).toBe('123456');
    expect(entrada().props.value).toBe('US$ 1.234,56');
  });

  it('aplica o mesmo teto da digitação ao colar valor grande', () => {
    render(<Host initial={1} />);

    colar('90071992547409,91');
    expect(valorAtual()).toBe('1');
    expect(entrada().props.value).toBe('R$ 0,01');
  });

  it('cola dígitos puros como reais inteiros (1234 = R$ 1.234,00), diferente de digitar 1234', () => {
    render(<Host />);

    colar('1234');
    expect(valorAtual()).toBe('123400');
    expect(entrada().props.value).toBe('R$ 1.234,00');

    fireEvent.changeText(entrada(), '');
    digitar('1', '2', '3', '4');
    expect(valorAtual()).toBe('1234');
    expect(entrada().props.value).toBe('R$ 12,34');
  });

  it('mostra "Valor inválido." quando o formulário traz valor fora do contrato', () => {
    const onChange = jest.fn();
    const primeira = render(
      <ThemeProvider>
        <CampoDinheiro value={1.5} onChange={onChange} label="Valor do lançamento" />
      </ThemeProvider>,
    );

    expect(primeira.getByLabelText('Valor do lançamento').props.value).toBe('');
    expect(primeira.getByText('Valor inválido.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();

    const segunda = render(
      <ThemeProvider>
        <CampoDinheiro value={100} onChange={jest.fn()} label="Valor do lançamento" />
      </ThemeProvider>,
    );
    expect(segunda.getByLabelText('Valor do lançamento').props.value).toBe('R$ 1,00');
    expect(segunda.queryByText('Valor inválido.')).toBeNull();
  });

  it('limita a 15 dígitos e mantém o valor anterior no excesso', () => {
    render(<Host initial={1} />);

    fireEvent.changeText(entrada(), '1234567890123456');
    expect(valorAtual()).toBe('1');
    expect(entrada().props.value).toBe('R$ 0,01');
  });

  it('selecionar tudo e digitar substitui o valor em centavos (não 100×)', () => {
    render(<Host initial={123456} />);
    expect(entrada().props.value).toBe('R$ 1.234,56');

    selecionarTudo();
    fireEvent.changeText(entrada(), '1');
    expect(valorAtual()).toBe('1');
    expect(entrada().props.value).toBe('R$ 0,01');

    fireEvent.changeText(entrada(), 'R$ 0,012');
    expect(valorAtual()).toBe('12');

    fireEvent.changeText(entrada(), 'R$ 0,123');
    expect(valorAtual()).toBe('123');

    fireEvent.changeText(entrada(), 'R$ 1,234');
    expect(valorAtual()).toBe('1234');
    expect(entrada().props.value).toBe('R$ 12,34');
  });

  it('ignora separador decimal digitado (vírgula/ponto) sem alterar o valor', () => {
    render(<Host initial={123456} />);

    fireEvent.changeText(entrada(), 'R$ 1.234,56,');
    expect(valorAtual()).toBe('123456');
    expect(entrada().props.value).toBe('R$ 1.234,56');
  });

  it('mostra "Valor inválido." para negativo do modelo (coleta >= 0, RC-03)', () => {
    const onChange = jest.fn();
    const { getByLabelText, getByText } = render(
      <ThemeProvider>
        <CampoDinheiro value={-500} onChange={onChange} label="Valor do lançamento" />
      </ThemeProvider>,
    );

    expect(getByLabelText('Valor do lançamento').props.value).toBe('');
    expect(getByText('Valor inválido.')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('limita o 16º dígito digitado (mantém os 15 anteriores)', () => {
    render(<Host />);

    digitar('1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '1', '2', '3', '4', '5');
    expect(valorAtual()).toBe('123456789012345');
    expect(entrada().props.value).toBe('R$ 1.234.567.890.123,45');

    // 16º dígito digitado é recusado por inteiro.
    digitar('6');
    expect(valorAtual()).toBe('123456789012345');
    expect(entrada().props.value).toBe('R$ 1.234.567.890.123,45');
  });
});
