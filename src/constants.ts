import type { Chain } from './types';

export const CONTRACTS: Record<Chain, { address: string; name: string }> = {
  testnet: {
    address: 'ST3GR25CCN59DF6GQGZGN226KAFFGX4W3HAJZ3PHV',
    name: 'pong-escrow'
  },
  mainnet: {
    address: 'SP3GR25CCN59DF6GQGZGN226KAFFGX4W3HAB3GC63',
    name: 'pong-escrow'
  }
};

export const DEFAULT_API_URL: Record<Chain, string> = {
  testnet: 'https://api.testnet.hiro.so',
  mainnet: 'https://api.mainnet.hiro.so'
};

export const CHAIN_IDS: Record<Chain, number> = {
  testnet: 2147483648,
  mainnet: 1
};

export const RESULT_REASON_CODES = Object.freeze({
  score: 0,
  forfeit: 1,
  disconnect_timeout: 2
});

export const MATCH_STATUS = Object.freeze({
  NOT_CREATED: 0,
  PLAYER_1_STAKED: 1,
  BOTH_STAKED: 2,
  COMPLETED: 3,
  REFUNDED: 4
});

export const RESULT_DOMAIN = 'STACKSPONG_MATCH_RESULT_V1';
export const ABANDONED_DOMAIN = 'STACKSPONG_ABANDONED_REFUND_V1';

export const ERROR_CODES = Object.freeze({
  OWNER_ONLY: 100,
  PAUSED: 101,
  INVALID_ORACLE: 102,
  INVALID_ROOM: 103,
  ROOM_EXISTS: 104,
  ROOM_NOT_FOUND: 105,
  INVALID_AMOUNT: 106,
  INVALID_STATUS: 107,
  SAME_PLAYER: 108,
  NOT_PARTICIPANT: 109,
  NOT_WINNER: 110,
  INVALID_SIGNATURE: 111,
  TIMEOUT_NOT_REACHED: 112,
  TIMEOUT_EXPIRED: 113,
  ALREADY_SENT: 114,
  ALREADY_REPORTED: 115,
  NOT_ELIGIBLE: 116,
  CHALLENGE_EXISTS: 117,
  CHALLENGE_NOT_FOUND: 118,
  CHALLENGE_EXPIRED: 119,
  CHALLENGE_ACCEPTED: 120,
  INVALID_RESULT: 121
});
