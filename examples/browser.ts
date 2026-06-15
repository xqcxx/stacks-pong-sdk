import { connect, request } from '@stacks/connect';
import { PongClient } from 'stacks-pong-sdk';

const wallet = await connect({ network: 'mainnet' });
const account = wallet.addresses.find(address => address.symbol === 'STX');
if (!account) throw new Error('Wallet did not return an STX account');

const pong = new PongClient({
  chain: 'mainnet',
  senderAddress: account.address,
  walletRequest: request
});

const txid = await pong.stakeAsPlayer1({
  roomCode: 'PONG01',
  amount: '0.01'
});

console.log(await pong.wait(txid));
