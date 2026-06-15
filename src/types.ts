import type { ClarityValue } from '@stacks/transactions';

export type Chain = 'testnet' | 'mainnet';
export type ResultReason = 'score' | 'forfeit' | 'disconnect_timeout';

export type WalletRequest = (
  method: 'stx_callContract',
  params: {
    address: string;
    network: Chain;
    contract: string;
    functionName: string;
    functionArgs: ClarityValue[];
    postConditionMode: 'deny';
    postConditions: unknown[];
  }
) => Promise<{ txid?: string }>;

export interface PongClientConfig {
  chain?: Chain;
  apiUrl?: string;
  contractAddress?: string;
  contractName?: string;
  senderAddress?: string;
  walletRequest?: WalletRequest;
  fetch?: typeof globalThis.fetch;
  receiptPollIntervalMs?: number;
  receiptTimeoutMs?: number;
}

export interface StakeOptions {
  roomCode: string;
  amount: string | number | bigint;
}

export interface ResultProof {
  roomCode: string;
  player1Address: string;
  player2Address: string;
  winnerAddress: string;
  score1: number;
  score2: number;
  resultReason: ResultReason;
  resultSignature: string;
  chainId?: number;
  contractAddress?: string;
  contractName?: string;
}

export interface Match {
  player1: string;
  player2: string | null;
  stakeAmountMicroStx: bigint;
  stakeAmountStx: string;
  winner: string | null;
  status: number;
  createdAt: bigint;
  completedAt: bigint;
}

export interface Engagement {
  lastCheckIn: bigint;
  streak: bigint;
  lastRewardClaim: bigint;
  totalClaims: bigint;
  ggCount: bigint;
  practiceCount: bigint;
}

export interface MatchScore {
  score1: number;
  score2: number;
  reporter: string;
  reportedAt: bigint;
}

export interface Challenge {
  creator: string;
  amountMicroStx: bigint;
  amountStx: string;
  createdAt: bigint;
  expiresAt: bigint;
  acceptor: string | null;
  accepted: boolean;
}

export interface TransactionReceipt {
  tx_id: string;
  tx_status: string;
  tx_result?: { repr?: string };
  [key: string]: unknown;
}
