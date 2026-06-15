import { describe, expect, it, vi } from 'vitest';
import {
  privateKeyToPublic,
  publicKeyToHex,
  signMessageHashRsv
} from '@stacks/transactions';
import {
  CONTRACTS,
  PongClient,
  microStxToStx,
  resultProofHash,
  stxToMicroStx,
  type ResultProof
} from '../src';

const privateKey =
  '8f2a5594904a34d4f1c2a48116af8f3520f29056dfd932f64f2a8e0aaf773b701';

const proof: ResultProof = {
  roomCode: 'PONG01',
  player1Address: 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5',
  player2Address: 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG',
  winnerAddress: 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5',
  score1: 5,
  score2: 2,
  resultReason: 'score',
  resultSignature: ''
};

describe('StacksPong SDK', () => {
  it('converts STX without floating-point loss', () => {
    expect(stxToMicroStx('0.000001')).toBe(1n);
    expect(stxToMicroStx('12.345678')).toBe(12345678n);
    expect(microStxToStx(12345678n)).toBe('12.345678');
    expect(() => stxToMicroStx('1.0000001')).toThrow(/at most 6 decimals/);
  });

  it('uses the deployed testnet and mainnet contracts', () => {
    expect(CONTRACTS.testnet.address).toBe(
      'ST3GR25CCN59DF6GQGZGN226KAFFGX4W3HAJZ3PHV'
    );
    expect(CONTRACTS.mainnet.address).toBe(
      'SP3GR25CCN59DF6GQGZGN226KAFFGX4W3HAB3GC63'
    );
  });

  it('recovers the backend signer from a result proof', () => {
    const options = {
      chain: 'testnet' as const,
      contractAddress: CONTRACTS.testnet.address,
      contractName: CONTRACTS.testnet.name
    };
    const hash = resultProofHash(proof, options);
    const resultSignature = signMessageHashRsv({
      messageHash: hash,
      privateKey
    });
    const client = new PongClient({ chain: 'testnet' });
    expect(client.recoverResultSigner({ ...proof, resultSignature })).toBe(
      publicKeyToHex(privateKeyToPublic(privateKey))
    );
  });

  it('requires a connected wallet for writes', async () => {
    const client = new PongClient({ chain: 'testnet' });
    await expect(client.checkIn()).rejects.toThrow(/walletRequest/);
  });

  it('builds a wallet-compatible check-in request', async () => {
    const walletRequest = vi.fn().mockResolvedValue({ txid: 'abc123' });
    const client = new PongClient({
      chain: 'testnet',
      senderAddress: proof.player1Address,
      walletRequest
    });

    await expect(client.checkIn()).resolves.toBe('0xabc123');
    expect(walletRequest).toHaveBeenCalledWith('stx_callContract', expect.objectContaining({
      network: 'testnet',
      contract: `${CONTRACTS.testnet.address}.pong-escrow`,
      functionName: 'check-in',
      postConditionMode: 'deny'
    }));
  });

  it('polls successful transaction receipts', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ tx_id: '0xabc', tx_status: 'success' })
    });
    const client = new PongClient({
      fetch: fetcher as unknown as typeof fetch,
      receiptPollIntervalMs: 1,
      receiptTimeoutMs: 10
    });

    await expect(client.wait('abc')).resolves.toMatchObject({
      tx_status: 'success'
    });
  });
});
