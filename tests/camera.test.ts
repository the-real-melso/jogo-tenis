import { expect, test } from 'vitest';
import { cameraErrorMessage } from '../src/camera';

test('cada erro de câmera explica o que fazer', () => {
  expect(cameraErrorMessage('NotAllowedError')).toMatch(/permi/i);
  expect(cameraErrorMessage('NotFoundError')).toMatch(/nenhuma câmera/i);
  expect(cameraErrorMessage('NotReadableError')).toMatch(/outro app/i);
  expect(cameraErrorMessage('Unsupported')).toMatch(/Safari|Chrome/);
  expect(cameraErrorMessage('Qualquer')).toMatch(/Qualquer/);
});
