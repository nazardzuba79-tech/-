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

const live = () => {
  const at=Date.now()-20;
  return {...row,cardValidUntil:at+5000,cardSnapshot:{...card,id:card.id+'--v1-observation',
    asOf:new Date(at).toISOString(),pnlHistory:[]}};
};
test('a complete authenticated current row needs no card or account request',async()=>{
  const server=api(), current=live();
  expect(await readNativePositionCard(server,id,current,12,signal())).toBe(current.cardSnapshot);
  expect(server.getCard).not.toHaveBeenCalled();
  expect(server.card).not.toHaveBeenCalled();
});
test.each(['markPrice','roiPercent','netPnl','unrealizedPnl','quantity','entryPrice','leverage'] as const)(
  'a changed %s makes exactly one cancellable position read',async field=>{
    const server=api(), abort=signal();
    await readNativePositionCard(server,id,{...live(),[field]:'41'},12,abort);
    expect(server.card.mock.calls).toEqual([[id,abort]]);
    expect(server.getCard).not.toHaveBeenCalled();
  });
test('expired, future, incomplete, other revision, closed and other-origin rows use the position resource',async()=>{
  const current=live(), receipt=current.cardSnapshot;
  const cases = [undefined, row, {...current,cardValidUntil:Date.now()-1}, {...current,status:'CLOSED' as const},
    {...current,cardSnapshot:{...receipt,id:'native:11:'+id}}, {...current,cardSnapshot:{...receipt,pnlHistory:undefined}},
    {...current,cardSnapshot:{...receipt,asOf:new Date(Date.now()+60000).toISOString()}},
    {...current,cardSnapshot:{...receipt,mode:'DEMO_LIVE' as const}}];
  for(const candidate of cases){
    const server=api(), abort=signal();
    expect(await readNativePositionCard(server,id,candidate,12,abort)).toBe(card);
    expect(server.card.mock.calls).toEqual([[id,abort]]);expect(server.getCard).not.toHaveBeenCalled();
  }
});
test.each([401,403,503])('refusal %d is terminal',async status=>{
  const server=api(), error=new PrivateTradingError('Refused',status,'private_access_denied');
  server.card.mockRejectedValue(error);
  await expect(readNativePositionCard(server,id,row,12,signal())).rejects.toBe(error);
  expect(server.card).toHaveBeenCalledTimes(1);expect(server.getCard).not.toHaveBeenCalled();
});
test('aborted and superseded reads never deliver stale snapshots',async()=>{
  const server=api(),controller=new AbortController();
  server.card.mockImplementationOnce(async()=>{controller.abort();return card;});
  await expect(readNativePositionCard(server,id,row,12,controller.signal)).rejects.toMatchObject({name:'AbortError'});
  await expect(readNativePositionCard(server,id,live(),12,controller.signal)).rejects.toMatchObject({name:'AbortError'});
  expect(server.card).toHaveBeenCalledTimes(1);
});
