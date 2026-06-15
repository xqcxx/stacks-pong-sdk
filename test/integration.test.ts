import { describe, expect, it } from 'vitest';
import { PongClient } from '../src';

const runIntegration = process.env.RUN_STACKS_INTEGRATION === 'true';

describe.skipIf(!runIntegration)('StacksPong testnet integration', () => {
  const client = new PongClient({ chain: 'testnet' });

  it('reads the configured backend oracle', async () => {
    await expect(client.backendOracle()).resolves.toMatch(/^[0-9a-f]{66}$/);
  });

  it('reads an unused room status', async () => {
    await expect(client.getMatchStatus('SDKTEST')).resolves.toBeTypeOf('number');
  });
});
