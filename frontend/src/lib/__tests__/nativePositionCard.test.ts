import type { NativePosition } from '../nativeDemoApi';
import type { PrivateResultCard } from '../privateTradingApi';
import { PrivateTradingError } from '../privateTradingError';
import { readNativePositionCard } from '../nativePositionCard';

const id = 'native-test';
const row = {
  id, symbol:'BTCUSDT', side:'SHORT', historical:true, status:'OPEN', entryPrice:'100', markPrice:'90',
  leverage:'5', roiPercent:'50', unrealizedPnl:'10', netPnl:'9.9', quantity:'1',
} as NativePosition;
const card = {
  id:'native:12:'+id, symbol:row.symbol, side:row.side, mode:'HISTORICAL_REPLAY', status:row.status,
  entryPrice:row.entryPrice, valuationPrice:row.markPrice, leverage:row.leverage, roiPercent:row.roiPercent,
  pnl:row.unrealizedPnl, unrealizedPnl:row.unrealizedPnl, netPnl:row.netPnl, quantity:row.quantity,
} as PrivateResultCard;
const api = () => ({getCard:jest.fn().mockResolvedValue(card), card:jest.fn().mockResolvedValue(card)});
const signal = () => new AbortController().signal;

test('a confirmed open row uses one authorized frozen revision without refreshing the account', async () => {
  const server=api(), abort=signal();
  expect(await readNativePositionCard(server,id,row,12,abort)).toBe(card);
  expect(server.getCard).toHaveBeenCalledWith(card.id,abort);
  expect(server.card).not.toHaveBeenCalled();
});
test('a closed row matches the settled net even when the remaining quantity is zero', async () => {
  const server=api(),closed={...card,status:'CLOSED',pnl:row.netPnl,quantity:'1',valuationPrice:'88'};
  server.getCard.mockResolvedValue(closed);
  expect(await readNativePositionCard(server,id,{...row,status:'CLOSED',quantity:'0'},12,signal())).toBe(closed);
  expect(server.card).not.toHaveBeenCalled();
});
test.each(['markPrice','roiPercent','netPnl','unrealizedPnl','quantity','entryPrice','leverage'] as const)(
  'a more recent displayed %s obtains the normal fresh snapshot',async field=>{
    const server=api();
    await readNativePositionCard(server,id,{...row,[field]:'41'},12,signal());
    expect(server.card).toHaveBeenCalledTimes(1);
  },
);
test('no revision, a missing receipt or an incompatible data origin uses the normal snapshot path',async()=>{
  const server=api();
  await readNativePositionCard(server,id,undefined,0,signal());
  expect(server.getCard).not.toHaveBeenCalled();
  server.getCard.mockRejectedValueOnce(new PrivateTradingError('Missing',409,'ACCOUNT_MISSING'));
  await readNativePositionCard(server,id,row,12,signal());
  server.getCard.mockResolvedValueOnce({...card,mode:'DEMO_LIVE'});
  await readNativePositionCard(server,id,row,12,signal());
  expect(server.card).toHaveBeenCalledTimes(3);
});
test.each([401,403,503])('refusal %d is preserved without starting another request',async status=>{
  const server=api(),error=new PrivateTradingError('Refused',status,'private_access_denied');
  server.getCard.mockRejectedValueOnce(error);
  await expect(readNativePositionCard(server,id,row,12,signal())).rejects.toBe(error);
  expect(server.card).not.toHaveBeenCalled();
});
test('a dismissed pending read cannot start a fallback refresh',async()=>{
  const server=api(),controller=new AbortController();
  server.getCard.mockImplementationOnce(async()=>{controller.abort();return {...card,pnl:null};});
  await expect(readNativePositionCard(server,id,row,12,controller.signal)).rejects.toMatchObject({name:'AbortError'});
  expect(server.card).not.toHaveBeenCalled();
});
