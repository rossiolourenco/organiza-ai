import { configure } from '@testing-library/react-native';

// O CI (Node 22, máquina compartilhada) é bem mais lento que o Mac de desenvolvimento: o primeiro render de telas
// pesadas passa de 1 s, o padrão do findBy*/waitFor. 5 s evita falha falsa sem esconder espera infinita.
configure({ asyncUtilTimeout: 5000 });

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
