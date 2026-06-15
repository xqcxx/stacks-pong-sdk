import {
  Pc,
  bufferCV,
  fetchCallReadOnlyFunction,
  standardPrincipalCV,
  stringAsciiCV,
  uintCV,
  type ClarityValue
} from '@stacks/transactions';
import {
  CONTRACTS,
  DEFAULT_API_URL
} from './constants';
import type {
  Chain,
  Challenge,
  Engagement,
  Match,
  MatchScore,
  PongClientConfig,
  ResultProof,
  StakeOptions,
  TransactionReceipt,
  WalletRequest
} from './types';
import {
  bytesToHex,
  hexToBytes,
  microStxToStx,
  normalizeTxid,
  recoverResultSigner,
  resultProofArgs,
  stxToMicroStx
} from './utils';

function optionalPrincipal(cv: any): string | null {
  return cv?.type === 'some' ? cv.value.value : null;
}

function cvBool(cv: any): boolean {
  return cv?.type === 'true' || cv?.value === true;
}

export class PongClient {
  readonly chain: Chain;
  readonly apiUrl: string;
  readonly contractAddress: string;
  readonly contractName: string;
  readonly contractId: string;

  private senderAddress?: string;
  private walletRequest?: WalletRequest;
  private fetcher: typeof globalThis.fetch;
  private receiptPollIntervalMs: number;
  private receiptTimeoutMs: number;

  constructor(config: PongClientConfig = {}) {
    this.chain = config.chain ?? 'testnet';
    const deployment = CONTRACTS[this.chain];
    this.apiUrl = (config.apiUrl ?? DEFAULT_API_URL[this.chain]).replace(/\/+$/, '');
    this.contractAddress = config.contractAddress ?? deployment.address;
    this.contractName = config.contractName ?? deployment.name;
    this.contractId = `${this.contractAddress}.${this.contractName}`;
    this.senderAddress = config.senderAddress;
    this.walletRequest = config.walletRequest;
    this.fetcher = config.fetch ?? globalThis.fetch.bind(globalThis);
    this.receiptPollIntervalMs = config.receiptPollIntervalMs ?? 3000;
    this.receiptTimeoutMs = config.receiptTimeoutMs ?? 240000;
  }

  connectWallet(senderAddress: string, walletRequest: WalletRequest): this {
    this.senderAddress = senderAddress;
    this.walletRequest = walletRequest;
    return this;
  }

  disconnectWallet(): this {
    this.senderAddress = undefined;
    this.walletRequest = undefined;
    return this;
  }

  private requireWallet(): { address: string; request: WalletRequest } {
    if (!this.senderAddress || !this.walletRequest) {
      throw new Error('senderAddress and walletRequest are required for write operations');
    }
    return { address: this.senderAddress, request: this.walletRequest };
  }

  private async read(
    functionName: string,
    functionArgs: ClarityValue[] = [],
    senderAddress?: string
  ): Promise<any> {
    return fetchCallReadOnlyFunction({
      contractAddress: this.contractAddress,
      contractName: this.contractName,
      functionName,
      functionArgs,
      senderAddress: senderAddress ?? this.senderAddress ?? this.contractAddress,
      network: this.chain
    });
  }

  private async write(
    functionName: string,
    functionArgs: ClarityValue[] = [],
    postConditions: unknown[] = []
  ): Promise<string> {
    const wallet = this.requireWallet();
    const result = await wallet.request('stx_callContract', {
      address: wallet.address,
      network: this.chain,
      contract: this.contractId,
      functionName,
      functionArgs,
      postConditionMode: 'deny',
      postConditions
    });
    if (!result.txid) throw new Error('Wallet did not return a transaction ID');
    return normalizeTxid(result.txid);
  }

  async wait(txid: string): Promise<TransactionReceipt> {
    const normalized = normalizeTxid(txid);
    const deadline = Date.now() + this.receiptTimeoutMs;
    while (Date.now() < deadline) {
      const response = await this.fetcher(
        `${this.apiUrl}/extended/v1/tx/${normalized}`
      );
      if (response.ok) {
        const receipt = await response.json() as TransactionReceipt;
        if (receipt.tx_status === 'success') return receipt;
        if (receipt.tx_status?.startsWith('abort_') ||
            receipt.tx_status?.startsWith('dropped_')) {
          throw new Error(
            `Transaction failed: ${receipt.tx_status}` +
            (receipt.tx_result?.repr ? ` (${receipt.tx_result.repr})` : '')
          );
        }
      }
      await new Promise(resolve => setTimeout(resolve, this.receiptPollIntervalMs));
    }
    throw new Error(`Transaction confirmation timed out: ${normalized}`);
  }

  async getBalance(address: string): Promise<string> {
    const response = await this.fetcher(
      `${this.apiUrl}/extended/v1/address/${address}/balances`
    );
    if (!response.ok) throw new Error(`Unable to load STX balance (${response.status})`);
    const body = await response.json() as { stx?: { balance?: string } };
    return microStxToStx(BigInt(body.stx?.balance ?? '0'));
  }

  async isRoomCodeAvailable(roomCode: string): Promise<boolean> {
    return cvBool(await this.read('is-room-code-available', [stringAsciiCV(roomCode)]));
  }

  async getMatchStatus(roomCode: string): Promise<number> {
    const result = await this.read('get-match-status', [stringAsciiCV(roomCode)]);
    return Number(result.value);
  }

  async getMatch(roomCode: string): Promise<Match | null> {
    const result = await this.read('get-match', [stringAsciiCV(roomCode)]);
    if (result.type === 'none') return null;
    const game = result.value.value;
    const stake = BigInt(game['stake-amount'].value);
    return {
      player1: game['player-1'].value,
      player2: optionalPrincipal(game['player-2']),
      stakeAmountMicroStx: stake,
      stakeAmountStx: microStxToStx(stake),
      winner: optionalPrincipal(game.winner),
      status: Number(game.status.value),
      createdAt: BigInt(game['created-at'].value),
      completedAt: BigInt(game['completed-at'].value)
    };
  }

  async getEngagement(player: string): Promise<Engagement> {
    const result = await this.read(
      'get-engagement',
      [standardPrincipalCV(player)],
      player
    );
    const value = result.value;
    return {
      lastCheckIn: BigInt(value['last-check-in'].value),
      streak: BigInt(value.streak.value),
      lastRewardClaim: BigInt(value['last-reward-claim'].value),
      totalClaims: BigInt(value['total-claims'].value),
      ggCount: BigInt(value['gg-count'].value),
      practiceCount: BigInt(value['practice-count'].value)
    };
  }

  async getMatchScore(roomCode: string): Promise<MatchScore | null> {
    const result = await this.read('get-match-score', [stringAsciiCV(roomCode)]);
    if (result.type === 'none') return null;
    const value = result.value.value;
    return {
      score1: Number(value['score-1'].value),
      score2: Number(value['score-2'].value),
      reporter: value.reporter.value,
      reportedAt: BigInt(value['reported-at'].value)
    };
  }

  async hasSentGG(roomCode: string, player: string): Promise<boolean> {
    return cvBool(await this.read('has-sent-gg', [
      stringAsciiCV(roomCode),
      standardPrincipalCV(player)
    ], player));
  }

  async getChallenge(roomCode: string): Promise<Challenge | null> {
    const result = await this.read('get-challenge', [stringAsciiCV(roomCode)]);
    if (result.type === 'none') return null;
    const value = result.value.value;
    const amount = BigInt(value.amount.value);
    return {
      creator: value.creator.value,
      amountMicroStx: amount,
      amountStx: microStxToStx(amount),
      createdAt: BigInt(value['created-at'].value),
      expiresAt: BigInt(value['expires-at'].value),
      acceptor: optionalPrincipal(value.acceptor),
      accepted: cvBool(value.accepted)
    };
  }

  async backendOracle(): Promise<string> {
    const result = await this.read('get-backend-oracle');
    const value = result.value;
    if (typeof value === 'string') return value.replace(/^0x/, '').toLowerCase();
    return bytesToHex(value);
  }

  async isPaused(): Promise<boolean> {
    return cvBool(await this.read('is-paused'));
  }

  async stakeAsPlayer1(options: StakeOptions): Promise<string> {
    const wallet = this.requireWallet();
    const amount = stxToMicroStx(options.amount);
    return this.write('stake-as-player-1', [
      stringAsciiCV(options.roomCode),
      uintCV(amount)
    ], [
      Pc.principal(wallet.address).willSendEq(amount).ustx()
    ]);
  }

  async stakeAsPlayer2(roomCode: string): Promise<string> {
    const wallet = this.requireWallet();
    const match = await this.getMatch(roomCode);
    if (!match) throw new Error(`Match ${roomCode} was not found`);
    return this.write('stake-as-player-2', [stringAsciiCV(roomCode)], [
      Pc.principal(wallet.address).willSendEq(match.stakeAmountMicroStx).ustx()
    ]);
  }

  async claimPrize(proof: ResultProof): Promise<string> {
    const match = await this.getMatch(proof.roomCode);
    if (!match) throw new Error(`Match ${proof.roomCode} was not found`);
    return this.write('claim-prize', resultProofArgs(proof), [
      Pc.principal(this.contractId)
        .willSendEq(match.stakeAmountMicroStx * 2n)
        .ustx()
    ]);
  }

  async claimRefund(roomCode: string): Promise<string> {
    const match = await this.getMatch(roomCode);
    if (!match) throw new Error(`Match ${roomCode} was not found`);
    return this.write('claim-refund', [stringAsciiCV(roomCode)], [
      Pc.principal(this.contractId).willSendEq(match.stakeAmountMicroStx).ustx()
    ]);
  }

  async claimExpiredMatchRefund(roomCode: string): Promise<string> {
    const match = await this.getMatch(roomCode);
    if (!match) throw new Error(`Match ${roomCode} was not found`);
    return this.write('claim-expired-match-refund', [stringAsciiCV(roomCode)], [
      Pc.principal(this.contractId)
        .willSendEq(match.stakeAmountMicroStx * 2n)
        .ustx()
    ]);
  }

  async claimAbandonedMatchRefund(
    roomCode: string,
    signature: string
  ): Promise<string> {
    const match = await this.getMatch(roomCode);
    if (!match) throw new Error(`Match ${roomCode} was not found`);
    const normalized = signature.replace(/^0x/, '');
    if (!/^[0-9a-fA-F]{130}$/.test(normalized)) {
      throw new Error('Refund signature must be a 65-byte hex value');
    }
    return this.write('claim-abandoned-match-refund', [
      stringAsciiCV(roomCode),
      bufferCV(hexToBytes(normalized))
    ], [
      Pc.principal(this.contractId)
        .willSendEq(match.stakeAmountMicroStx * 2n)
        .ustx()
    ]);
  }

  gg(proof: ResultProof): Promise<string> {
    return this.write('gg', resultProofArgs(proof));
  }

  reportMatch(proof: ResultProof): Promise<string> {
    return this.write('report-match', resultProofArgs(proof));
  }

  checkIn(): Promise<string> {
    return this.write('check-in');
  }

  claimDailyReward(): Promise<string> {
    return this.write('claim-daily-reward');
  }

  practiceMode(): Promise<string> {
    return this.write('practice-mode');
  }

  createChallenge(roomCode: string, amount: string | number | bigint): Promise<string> {
    return this.write('create-challenge', [
      stringAsciiCV(roomCode),
      uintCV(stxToMicroStx(amount))
    ]);
  }

  acceptChallenge(roomCode: string): Promise<string> {
    return this.write('accept-challenge', [stringAsciiCV(roomCode)]);
  }

  recoverResultSigner(proof: ResultProof): string {
    return recoverResultSigner(proof, {
      chain: this.chain,
      contractAddress: this.contractAddress,
      contractName: this.contractName
    });
  }
}
