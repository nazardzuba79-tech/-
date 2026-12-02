import { createProfileReferral } from '../profileReferral';
import { buildReferralLink } from '../referralLinks';
import * as browserActivity from '../browserActivity';
import { nativeRequestDeadline } from '../nativeRequestDeadline';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { createRequire } from 'module';
import ts from 'typescript';

const frontend=resolve(__dirname,'../../..');
const req=createRequire(resolve(frontend,'package.json'));
const React=req('react');
function load(file:string,imports:Record<string,unknown>={}){
  const output:any={};
  const source=readFileSync(resolve(frontend,'src',file),'utf8').replace(/import\.meta\.env\.VITE_API_URL/g,'undefined');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('require','exports',code)((name:string)=>name.endsWith('/browserActivity')?browserActivity:name in imports?imports[name]:name.endsWith('.css')?{}:name==='./nativeRequestDeadline'?{nativeRequestDeadline}:req(name),output);
  return output;
}
let token:string|null='owner-token';
const privateApi=load('lib/privateTradingApi.ts',{'./api':{getToken:()=>token},'./privateTradingError':load('lib/privateTradingError.ts')});
const nativeApi=load('lib/nativeDemoApi.ts',{'./api':{getToken:()=>token},'./privateTradingApi':privateApi});
const reply=(body:unknown,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body}) as Response;
function nodes(node:any):any[]{return !node||typeof node!=='object'?[]:Array.isArray(node)?node.flatMap(nodes):[node,...nodes(node.props?.children)];}
function text(node:any):string{return node===null||node===undefined||typeof node==='boolean'?'':typeof node!=='object'?String(node):Array.isArray(node)?node.map(text).join(''):text(node.props?.children);}
/** Expand function components so the rendered tree can be inspected without a DOM. */
function expand(node:any):any{
  if(Array.isArray(node))return node.map(expand);
  if(!node||typeof node!=='object')return node;
  if(typeof node.type==='function')return expand(node.type(node.props));
  return {...node,props:{...node.props,children:expand(node.props?.children)}};
}
function hooksReact(){
  let cursor=0;const hooks:any[]=[];
  const react={...React,
    useState(initial:any){const i=cursor++;if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial;return[hooks[i],(next:any)=>{hooks[i]=typeof next==='function'?next(hooks[i]):next;}];},
    useRef(initial:any){const i=cursor++;if(!(i in hooks))hooks[i]={current:initial};return hooks[i];},
    useEffect(){},useCallback(fn:any){return fn;}};
  return{react,reset:()=>{cursor=0;}};
}
const position=(extra:object={})=>({id:'native-p1',symbol:'BTCUSDT',side:'LONG',quantity:'2',entryPrice:'50000',markPrice:'51000',lastPrice:'51000',leverage:'20',status:'OPEN',openedAt:1_700_000_000_000,closedAt:null,historical:false,
  unrealizedPnl:'2000',realizedPnl:'-55',netPnl:'1945',roiPercent:'40',roiBasis:'5000',closedRoiBasis:'0',fundingNet:'0',protection:{takeProfit:null,stopLoss:null,quantity:null,triggerBy:'MARK'},liquidationPrice:null,liquidationStatus:'ACCOUNT_CROSS_ESTIMATE',...extra});
const state=(extra:object={})=>({initialized:true,revision:7,source:'DEMO_BALANCE',asOf:1_700_000_100_000,model:{version:'VOLTEX_NATIVE_CROSS_V2',funding:{longCashflow:'-0.001',shortCashflow:'0.004',unit:'FRACTION',intervalMs:28_800_000}},
  account:{settleBalance:'10000000',walletCollateral:'0',collateral:'10000000',unrealizedPnl:'2000',equity:'10002000',initialMargin:'5100',orderReserve:'0',available:'9996900',maintenanceMargin:'1122',maintenanceRatio:'0.0001',liquidatable:false,collateralComplete:true,unpricedAssets:[],collateralAsOf:null},
  positions:[position()],history:[],orders:[],events:[],entries:[],...extra});
function controller(extra:object={}){
  const calls:any[]=[];
  return{calls,c:{requested:true,allowed:true,checked:true,state:state(),error:'',busy:false,card:null,setCard(){},dialog:null,setDialog:(d:any)=>calls.push(['dialog',d]),candle:null,setCandle(){},exitId:null,setExitId(){},selectedId:null,
    toggle:(v:boolean)=>calls.push(['toggle',v]),run:async(d:any)=>{calls.push(['run',d]);return true;},initialize(){},showCard(){},interaction:{},loader(){},selectEntry(){},exitOnChart(){},fail(){},pickEntry(){},...extra}};
}
function controls(){
  const h=hooksReact();
  const module=load('pages/private-trading/NativeDemoControls.tsx',{react:h.react,'../../lib/privateTradingApi':privateApi,'../../lib/nativeDemoApi':nativeApi,'./PrivateResultCardDialog':{PrivateResultCardDialog:()=>null}});
  return{module,h};
}

describe('native demo frontend',()=>{
  test('the existing position leverage dialog sends only the authoritative LEVERAGE command',async()=>{
    const {module,h}=controls();const p=position({historical:true,executionMode:'HISTORICAL_DEMO'});
    const {c,calls}=controller({dialog:{kind:'leverage',position:p}});
    h.reset();let tree=expand(module.NativeDemoDialogs({controller:c}));
    nodes(tree).find(n=>n.type==='input').props.onChange({target:{value:'5'}});
    h.reset();tree=expand(module.NativeDemoDialogs({controller:c}));
    await nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
    expect(calls).toEqual([['run',{kind:'LEVERAGE',positionId:'native-p1',leverage:'5'}],['dialog',null]]);
    expect(p).toMatchObject({leverage:'20',quantity:'2',entryPrice:'50000',unrealizedPnl:'2000'});
  });
  test('custom funding coefficients are shown as percent without floating point drift',()=>{
    expect(nativeApi.nativeFundingPercent('-0.001')).toBe('−0.1%');
    expect(nativeApi.nativeFundingPercent('0.004')).toBe('+0.4%');
    expect(nativeApi.nativeFundingPercent('0.0001')).toBe('+0.01%');
    expect(nativeApi.nativeFundingPercent('0')).toBe('0%');
    expect(nativeApi.nativeFundingPercent('abc')).toBe('—');
  });
  test('client sends the bearer and the idempotency key, maps server text, and never sends without a session',async()=>{
    const seen:any[]=[];token='owner-token';
    const client=nativeApi.createNativeDemoClient('/api/v1',()=>token,async(url:string,init:any)=>{seen.push([url,init]);return reply({initialized:true});});
    await client.command({kind:'REFRESH'},'refresh-key-1');
    expect(seen[0][0]).toBe('/api/v1/private-trading/native/commands');
    expect(seen[0][1]).toMatchObject({method:'POST',cache:'no-store',headers:{Authorization:'Bearer owner-token'}});
    expect(JSON.parse(seen[0][1].body)).toEqual({kind:'REFRESH',idempotencyKey:'refresh-key-1'});
    const failing=nativeApi.createNativeDemoClient('/api/v1',()=>token,async()=>reply({code:'CONTRACT_LIMIT',error:'Одновременно можно держать не более 6 разных контрактов.'},409));
    await expect(failing.state()).rejects.toMatchObject({status:409,message:'Одновременно можно держать не более 6 разных контрактов.'});
    token=null;
    await expect(client.state()).rejects.toMatchObject({status:401});
    expect(seen).toHaveLength(1);
    token='owner-token';
    expect(()=>client.getCard('native:1:../../admin')).toThrow();
  });
  test('captures always read the selected position and only reuse browser preflight permission', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = nativeApi.createNativeDemoClient('/api/v1', () => 'qa-owner', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return reply({ revision: calls.length });
    });
    expect((await client.card('native-position')).revision).toBe(1);
    expect((await client.card('native-position')).revision).toBe(2);
    await client.getCard('native:1:native-position');
    expect(calls.map(c => [c.init.method, c.init.cache])).toEqual([
      ['POST', 'default'], ['POST', 'default'], ['GET', 'no-store'],
    ]);
    for (const c of calls.slice(0, 2)) {
      expect(c.url).toBe('/api/v1/private-trading/native/cards');
      expect(c.init.headers).toMatchObject({ Authorization: 'Bearer qa-owner' });
      expect(JSON.parse(String(c.init.body))).toEqual({ positionId: 'native-position' });
    }
  });
  test('there is no Real/Demo switch, and no demo wording, anywhere in the terminal',()=>{
    // The owner's account trades the native engine because the SERVER says
    // so — there is no mode to enter and nothing to disclose on every
    // screen. This used to assert the switch existed; it now asserts the
    // opposite, and more: none of the test/demo/preview furniture survives
    // in either the page or the panel it renders.
    const page=readFileSync(resolve(frontend,'src/pages/FuturesPage.tsx'),'utf8');
    const panel=readFileSync(resolve(frontend,'src/pages/private-trading/NativeDemoControls.tsx'),'utf8');
    expect(page).not.toContain('NativeDemoSwitch');
    expect(panel).not.toContain('NativeDemoSwitch');
    for(const banned of ['Demo · Cross','Тестовый баланс','Условия Demo','Сервер рассчитывает','Historical Test','PREVIEW_FIXTURE','isolatedPreview','productionVerified','Ревизия']){
      expect(panel).not.toContain(banned);
    }
    // The mode is not in the URL either: no query parameter gates the
    // terminal, so a shared link cannot land the owner on the wrong one.
    const hook=readFileSync(resolve(frontend,'src/pages/private-trading/useNativeDemo.tsx'),'utf8');
    expect(hook).not.toContain("params.get('demo')");
    expect(hook).not.toContain('toggle');
    // `requested` is derived from the SERVER's verdict about this account,
    // never from a control the trader can flip. Until that verdict arrives
    // the binding is 'unknown', which trades nowhere rather than falling
    // through to the real account.
    expect(hook).toContain("const requested=binding==='owner'||binding==='unknown';");
    expect(hook).toContain("useState<'unknown'|'owner'|'ordinary'>('unknown')");
    // And the client only believes the terminal is native when the SERVER
    // states this account is simulation-only.
    expect(hook).toContain('a.simulationOnly===true');
  });
  test('positions show the Cross liquidation estimate, or — when collateral makes it unreachable',()=>{
    const {module,h}=controls();
    const withPrice=controller({state:state({positions:[position(),position({id:'native-p2',liquidationPrice:'47692.2',side:'SHORT'})]})});
    h.reset();const tree=expand(module.NativeDemoPanel({controller:withPrice.c}));
    const header=nodes(tree).filter(n=>n.type==='th').map(text);
    expect(header).toContain('Цена ликв.');
    const rows=nodes(tree).filter(n=>n.type==='tr').slice(1).map(r=>nodes(r).filter(n=>n.type==='td').map(text));
    const liqColumn=header.indexOf('Цена ликв.');
    expect(rows.map(r=>r[liqColumn])).toEqual(['—','47,692.20']);
    // The server revision is internal bookkeeping, not something a trader
    // reads off the positions table.
    expect(text(tree)).not.toContain('Ревизия');
  });
  test('closed history uses the recorded exit price and the closed margin basis',()=>{
    const {module,h}=controls();
    const closed=position({status:'CLOSED',closedAt:1_700_000_050_000,netPnl:'-1109.45',roiPercent:'-22.189',roiBasis:'0',closedRoiBasis:'5000',historical:true});
    const {c}=controller({state:state({positions:[],history:[closed],events:[{id:'e2',kind:'STOP_LOSS',time:1_700_000_050_000,positionId:'native-p1',orderId:null,symbol:'BTCUSDT',quantity:'2',price:'49500',fee:'54.45',cashflow:'-1054.45',pricing:'OHLC_PATH_MODEL'}]})});
    h.reset();const first=expand(module.NativeDemoPanel({controller:c}));
    const tab=nodes(first).find(n=>n.type==='button'&&text(n)==='P&L');tab.props.onClick();
    h.reset();const tree=expand(module.NativeDemoPanel({controller:c}));
    const header=nodes(tree).filter(n=>n.type==='th').map(text);
    const row=nodes(nodes(tree).filter(n=>n.type==='tr')[1]).filter(n=>n.type==='td').map(text);
    expect(row[header.indexOf('Цена выхода')]).toBe('49,500.00');
    expect(row[header.indexOf('Маржа')]).toBe('5,000.00');
    expect(row[header.indexOf('Закрыть')]).toBe('Закрыта');
    // The row states WHEN the historical entry was, and nothing about it
    // being a test: the account is the owner's and he knows what it is.
    expect(row[0]).toContain('BTCUSDT');
    expect(row[0]).not.toContain('Historical Test');
  });
  test('a limit placed on a selected historical candle is sent with the candle open (owner wick rule) and decimal strings only',async()=>{
    const {module,h}=controls();
    const candle={symbol:'BTCUSDT',interval:'1h',openTime:1_700_000_000_000,open:1,high:1,low:1,close:1};
    const {c,calls}=controller({candle});
    h.reset();let tree=module.NativeDemoTicket({controller:c,symbol:'BTC/USDT'});
    nodes(tree).find(n=>n.type==='button'&&text(n)==='Лимитный').props.onClick();
    h.reset();tree=module.NativeDemoTicket({controller:c,symbol:'BTC/USDT'});
    expect(text(tree)).toContain('Buy исполняется, если Low ≤ цены');
    expect(nodes(tree).some(n=>n.type==='select')).toBe(false);
    nodes(tree).find(n=>n.props?.['aria-label']==='Лимитная цена').props.onChange({target:{value:'49000.5'}});
    h.reset();tree=module.NativeDemoTicket({controller:c,symbol:'BTC/USDT'});
    await nodes(tree).find(n=>n.type==='form').props.onSubmit({preventDefault(){}});
    expect(calls).toEqual([['run',{kind:'OPEN',symbol:'BTC/USDT',side:'LONG',type:'LIMIT',margin:'5000',leverage:'10',price:'49000.5',
      candle:{source:'BYBIT_LINEAR',interval:'1h',openTime:1_700_000_000_000,pricePoint:'OPEN'},protection:{takeProfit:null,stopLoss:null}}]]);
  });
  test('the ticket states the funding rate as a rate, and never claims it is Bybit funding',()=>{
    // The rates themselves are unchanged and still come from the server
    // model — only the paragraph explaining that this is a demo is gone.
    const {module,h}=controls();const {c}=controller();
    h.reset();const tree=module.NativeDemoTicket({controller:c,symbol:'BTC/USDT'});
    const all=text(tree);
    expect(all).toContain('Long −0.1% / Short +0.4%');
    expect(all).not.toContain('Bybit');
    expect(all).not.toContain('демо');
    expect(all).toContain('Поддерживающая маржа');
    // The normal trading controls a terminal is expected to have.
    expect(all).toContain('Cross');
    expect(all).toContain('Рыночный');
    expect(all).toContain('Лимитный');
    expect(all).toContain('Long');
    expect(all).toContain('Short');
    expect(all).toContain('TP/SL');
    expect(all).toContain('Доступно');
  });
});

describe('referral data for the Futures result card', () => {
  const unused = () => { throw Error('unexpected referral read'); };
  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(ok => { resolve = ok; });
    return { promise, resolve };
  }

  test('joins an in-flight profile, then reuses only its code for both regions', async () => {
    const state = createProfileReferral(() => 'a');
    const load = deferred<{ referralCode: string }>();
    const profile = state.observe(() => load.promise);
    const a = state.read(unused, unused);
    expect(state.read(unused, unused)).toBe(a);
    load.resolve({ referralCode: 'OwnerA' });
    await profile;
    const code = await a;
    expect(await state.read(unused, unused)).toBe(code);
    expect(buildReferralLink(code, 'world')).not.toBe(buildReferralLink(code, 'ru'));
  });

  test('expires on demand, coalesces and accepts the freshly loaded canonical code', async () => {
    let now = 0;
    const state = createProfileReferral(() => 'a', () => now);
    await state.observe(async () => ({ referralCode: 'First' }));
    now = 300_001;
    const profile = jest.fn(() => state.observe(async () => ({ referralCode: 'Updated' })));
    expect(await Promise.all([state.read(profile, unused), state.read(profile, unused)])).toEqual(['Updated', 'Updated']);
    expect(profile).toHaveBeenCalledTimes(1);
    expect(await state.read(unused, unused)).toBe('Updated');
  });

  test('late responses from a revoked session cannot seed another account', async () => {
    let owner = 'a';
    const state = createProfileReferral(() => owner);
    const old = deferred<{ referralCode: string }>();
    const oldRead = state.read(() => state.observe(() => old.promise), unused);
    state.clear();
    owner = 'b';
    await state.observe(async () => ({ referralCode: 'SecondOwner' }));
    old.resolve({ referralCode: 'OldOwner' });
    await expect(oldRead).rejects.toMatchObject({ name: 'AbortError' });
    expect(await state.read(unused, unused)).toBe('SecondOwner');
    owner = '';
    await expect(state.read(unused, unused)).rejects.toMatchObject({ name: 'AbortError' });
  });

  test('older profile API uses the authorized referral endpoint once, and failed reads can retry', async () => {
    const state = createProfileReferral(() => 'a');
    const oldProfile = () => state.observe(async () => ({}));
    const legacy = jest.fn(() => state.observe(async () => ({ referralCode: 'Legacy' })));
    await expect(state.read(() => state.observe(async () => { throw Error('offline'); }), legacy)).rejects.toThrow('offline');
    expect(legacy).not.toHaveBeenCalled();
    expect(await state.read(oldProfile, legacy)).toBe('Legacy');
    expect(await state.read(unused, unused)).toBe('Legacy');
    expect(legacy).toHaveBeenCalledTimes(1);
  });

  test('an earlier profile response cannot replace a newly observed code', async () => {
    const state = createProfileReferral(() => 'a');
    const late = deferred<{ referralCode: string }>();
    const older = state.observe(() => late.promise);
    const reading = state.read(unused, unused);
    await state.observe(async () => ({ referralCode: 'Newest' }));
    late.resolve({ referralCode: 'Superseded' });
    await older;
    expect(await reading).toBe('Newest');
    expect(await state.read(unused, unused)).toBe('Newest');
  });

  test('an old response finishing before a newer in-flight read cannot publish its code', async () => {
    const state = createProfileReferral(() => 'a');
    const old = deferred<{ referralCode: string }>();
    const next = deferred<{ referralCode: string }>();
    const older = state.observe(() => old.promise);
    const reading = state.read(unused, unused);
    const newer = state.observe(() => next.promise);
    old.resolve({ referralCode: 'Old' });
    await older;
    next.resolve({ referralCode: 'New' });
    await newer;
    expect(await reading).toBe('New');
  });

  test('a legacy profile without the additive field preserves a freshly observed canonical code', async () => {
    const state = createProfileReferral(() => 'a');
    await state.observe(async () => ({ referralCode: 'Legacy' }));
    await state.observe(async () => ({}));
    expect(await state.read(unused, unused)).toBe('Legacy');
  });
});
