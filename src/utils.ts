import { sha256 } from '@noble/hashes/sha256';
import {
  bufferCV,
  contractPrincipalCV,
  publicKeyFromSignatureRsv,
  serializeCVBytes,
  standardPrincipalCV,
  stringAsciiCV,
  tupleCV,
  uintCV
} from '@stacks/transactions';
import {
  CHAIN_IDS,
  RESULT_DOMAIN,
  RESULT_REASON_CODES
} from './constants';
import type { Chain, ResultProof } from './types';

export function hexToBytes(hex: string): Uint8Array {
  const normalized = hex.replace(/^0x/, '');
  if (!/^[0-9a-fA-F]*$/.test(normalized) || normalized.length % 2 !== 0) {
    throw new Error('Expected an even-length hexadecimal value');
  }
  return Uint8Array.from(
    normalized.match(/.{2}/g)?.map(byte => Number.parseInt(byte, 16)) ?? []
  );
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function stxToMicroStx(amount: string | number | bigint): bigint {
  if (typeof amount === 'bigint') return amount;
  const normalized = String(amount).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(normalized)) {
    throw new Error('STX amount must be a non-negative number with at most 6 decimals');
  }
  const [whole = '0', fraction = ''] = normalized.split('.');
  return BigInt(whole) * 1_000_000n +
    BigInt(`${fraction}000000`.slice(0, 6));
}

export function microStxToStx(amount: bigint): string {
  const whole = amount / 1_000_000n;
  const fraction = (amount % 1_000_000n)
    .toString()
    .padStart(6, '0')
    .replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

export function normalizeTxid(txid: string): string {
  return txid.startsWith('0x') ? txid : `0x${txid}`;
}

export function signatureCV(signature: string) {
  const normalized = signature.replace(/^0x/, '');
  if (!/^[0-9a-fA-F]{130}$/.test(normalized)) {
    throw new Error('Result signature must be a 65-byte hex value');
  }
  return bufferCV(hexToBytes(normalized));
}

export function resultProofArgs(proof: ResultProof) {
  const reasonCode = RESULT_REASON_CODES[proof.resultReason];
  if (reasonCode === undefined) {
    throw new Error(`Unsupported result reason: ${proof.resultReason}`);
  }
  return [
    stringAsciiCV(proof.roomCode),
    standardPrincipalCV(proof.winnerAddress),
    uintCV(proof.score1),
    uintCV(proof.score2),
    uintCV(reasonCode),
    signatureCV(proof.resultSignature)
  ];
}

export function resultProofHash(
  proof: ResultProof,
  options: {
    chain: Chain;
    contractAddress: string;
    contractName: string;
  }
): string {
  const reasonCode = RESULT_REASON_CODES[proof.resultReason];
  if (reasonCode === undefined) {
    throw new Error(`Unsupported result reason: ${proof.resultReason}`);
  }
  const tuple = tupleCV({
    'chain-id': uintCV(proof.chainId ?? CHAIN_IDS[options.chain]),
    contract: contractPrincipalCV(
      proof.contractAddress ?? options.contractAddress,
      proof.contractName ?? options.contractName
    ),
    domain: stringAsciiCV(RESULT_DOMAIN),
    'room-code': stringAsciiCV(proof.roomCode),
    'player-1': standardPrincipalCV(proof.player1Address),
    'player-2': standardPrincipalCV(proof.player2Address),
    winner: standardPrincipalCV(proof.winnerAddress),
    'score-1': uintCV(proof.score1),
    'score-2': uintCV(proof.score2),
    reason: uintCV(reasonCode)
  });
  return bytesToHex(sha256(serializeCVBytes(tuple)));
}

export function recoverResultSigner(
  proof: ResultProof,
  options: {
    chain: Chain;
    contractAddress: string;
    contractName: string;
  }
): string {
  return publicKeyFromSignatureRsv(
    resultProofHash(proof, options),
    proof.resultSignature.replace(/^0x/, '')
  );
}
