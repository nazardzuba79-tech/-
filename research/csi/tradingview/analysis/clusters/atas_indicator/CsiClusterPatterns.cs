using System;
using System.Linq;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using ATAS.Indicators;
using ATAS.Indicators.Drawing;

// CSI Кластерні патерни. Звірка (не статистика) до плану PREREGISTRATION_CLUSTERS.md, п. 8.1.
// Позначає сигнали 20 родин C01..C20 (лонг і шорт) за правилами розділу 5 плану на таймфреймі графіка.
// Рішення лише на закритих барах. Рівні кластера ATAS зводяться в робочі рівні кроку "Шаг уровня"
// за правилом "вгору": c = ceil(ціна / крок), рівень c містить ((c-1)*крок, c*крок].
// Ордерів не ставить. Кожна родина+напрям має свою серію: +1 (лонг) / -1 (шорт) на барі сигналу, інакше 0.
public class CsiClusterPatterns : Indicator
{
    private class Stack { public int First; public int Last; }
    private class BI
    {
        public DateTime T; public long O, H, L, C, V, D, CVD; public bool HasLv;
        public int CBot, CTop; public long[] Bid, Ask; public bool[] BuyImb, SellImb;
        public List<Stack> BS = new List<Stack>(), SS = new List<Stack>();
        public int Poc; public long M; public decimal OI; public bool DOIok; public decimal DOI;
        public long Vl(int c) { return c < CBot || c > CTop ? 0 : Bid[c - CBot] + Ask[c - CBot]; }
        public long Bd(int c) { return c < CBot || c > CTop ? 0 : Bid[c - CBot]; }
        public long Ak(int c) { return c < CBot || c > CTop ? 0 : Ask[c - CBot]; }
    }

    private static readonly string[] Fam = { "C01", "C02", "C03", "C04", "C05", "C06", "C07", "C08", "C09", "C10", "C11", "C12", "C13", "C14", "C15", "C16", "C17", "C18", "C19", "C20" };
    private static readonly string[] LblL = { "STACK BUY", "STACK RETEST BUY", "DAY LOW STACK BUY", "TRAP BUY", "ABSORB BUY", "UA TOP", "QS BUY", "b BUY", "PIN BUY", "EXH BUY", "DTRAP BUY", "DPOC BUY", "FP1 BUY", "FP2 BUY", "CVD ABS BUY", "BREAK BUY", "VPOC BUY", "LIQ BUY", "INIT BUY", "NEWPOS BUY" };
    private static readonly string[] LblS = { "STACK SELL", "STACK RETEST SELL", "DAY HIGH STACK SELL", "TRAP SELL", "ABSORB SELL", "UA BOT", "QS SELL", "P SELL", "PIN SELL", "EXH SELL", "DTRAP SELL", "DPOC SELL", "FP1 SELL", "FP2 SELL", "CVD ABS SELL", "BREAK SELL", "VPOC SELL", "LIQ SELL", "INIT SELL", "NEWPOS SELL" };

    private readonly ValueDataSeries[] _long = new ValueDataSeries[20];
    private readonly ValueDataSeries[] _short = new ValueDataSeries[20];
    private readonly ValueDataSeries _chkTime = new ValueDataSeries("chk_utc_hhmm", "Проверка: время бара UTC (ЧЧММ)");
    private readonly ValueDataSeries _chkLv = new ValueDataSeries("chk_levels", "Проверка: число рабочих уровней");
    private readonly ValueDataSeries _chkOI = new ValueDataSeries("chk_doi", "Проверка: изменение OI за бар");

    private readonly ValueDataSeries _mask = new ValueDataSeries("mask", "Экспорт маска"); // бит i = лонг C(i+1), бит 20+i = шорт C(i+1)
    private readonly ValueDataSeries _cumN = new ValueDataSeries("chk_cum_n", "Проверка: накоплено баров с сигналом");
    private readonly ValueDataSeries _cumM = new ValueDataSeries("chk_cum_mask", "Проверка: накопленная сумма маски");
    private decimal _sumN, _sumM;

    private readonly List<BI> _h = new List<BI>();
    private int _done = -1;
    private DateTime _day = DateTime.MinValue; private readonly Dictionary<int, long> _dayVol = new Dictionary<int, long>();
    private long _dayMaxH, _dayMinL; private int _dayBars; private double _dayMinutes;
    private double _durMin = 0;

    private decimal _stepUsd = 10m; private int _ratio = 300; private decimal _imbVol = 30m; private int _stackLen = 3;
    private decimal _uaFilter = 20m; private decimal _csMin = 50m; private int _win = 20; private bool _labels = true; private int _font = 8;

    [Display(Name = "Шаг уровня, USD (план: 10 для BTC)", GroupName = "Кластер", Order = 10)]
    public decimal StepUsd { get { return _stepUsd; } set { if (value > 0) { _stepUsd = value; RecalculateValues(); } } }
    [Display(Name = "Дисбаланс, % (план: 300)", GroupName = "Дисбаланс", Order = 20)]
    public int Ratio { get { return _ratio; } set { if (value > 0) { _ratio = value; RecalculateValues(); } } }
    [Display(Name = "Мин. объём дисбаланса, монет (план: 30)", GroupName = "Дисбаланс", Order = 21)]
    public decimal ImbVol { get { return _imbVol; } set { if (value >= 0) { _imbVol = value; RecalculateValues(); } } }
    [Display(Name = "Длина стека, уровней (план: 3)", GroupName = "Дисбаланс", Order = 22)]
    public int StackLen { get { return _stackLen; } set { if (value > 0) { _stackLen = value; RecalculateValues(); } } }
    [Display(Name = "Фильтр незавершённого аукциона, монет (план: 20)", GroupName = "Фильтры", Order = 30)]
    public decimal UaFilter { get { return _uaFilter; } set { if (value >= 0) { _uaFilter = value; RecalculateValues(); } } }
    [Display(Name = "Cluster Search: мин. объём уровня, монет (план: 50)", GroupName = "Фильтры", Order = 31)]
    public decimal CsMin { get { return _csMin; } set { if (value >= 0) { _csMin = value; RecalculateValues(); } } }
    [Display(Name = "Окно экстремумов, CVD и объёма, баров (план: 20)", GroupName = "Фильтры", Order = 32)]
    public int Win { get { return _win; } set { if (value > 1) { _win = value; RecalculateValues(); } } }
    [Display(Name = "Показывать метки на графике", GroupName = "Вид", Order = 40)]
    public bool ShowLabels { get { return _labels; } set { _labels = value; RecalculateValues(); } }
    [Display(Name = "Размер шрифта меток", GroupName = "Вид", Order = 41)]
    public int FontSize { get { return _font; } set { if (value > 4) { _font = value; RecalculateValues(); } } }

    public CsiClusterPatterns() : base(true)
    {
        Panel = IndicatorDataProvider.CandlesPanel;
        for (int i = 0; i < 20; i++)
        {
            _long[i] = new ValueDataSeries(Fam[i] + "_long", Fam[i] + " лонг") { VisualType = VisualMode.Hide, ShowZeroValue = false };
            _short[i] = new ValueDataSeries(Fam[i] + "_short", Fam[i] + " шорт") { VisualType = VisualMode.Hide, ShowZeroValue = false };
        }
        DataSeries[0] = _long[0]; DataSeries.Add(_short[0]);
        for (int i = 1; i < 20; i++) { DataSeries.Add(_long[i]); DataSeries.Add(_short[i]); }
        _chkTime.VisualType = VisualMode.Hide; _chkLv.VisualType = VisualMode.Hide; _chkOI.VisualType = VisualMode.Hide;
        _mask.VisualType = VisualMode.Hide; _mask.ShowZeroValue = false;
        DataSeries.Add(_chkTime); DataSeries.Add(_chkLv); DataSeries.Add(_chkOI); DataSeries.Add(_mask);
        _cumN.VisualType = VisualMode.Hide; _cumM.VisualType = VisualMode.Hide; DataSeries.Add(_cumN); DataSeries.Add(_cumM);
    }

    private long StepC { get { return (long)Math.Round(_stepUsd * 100m); } }
    private static long Cents(decimal p) { return (long)Math.Round(p * 100m); }
    private static long U(decimal v) { return (long)Math.Round(v * 1000000m); }
    private long Lo(int c) { return (c - 1) * StepC; }
    private long Hi(int c) { return c * StepC; }
    private long Mid(int c) { return c * StepC - StepC / 2; }
    private int LevelOf(long cents) { long s = StepC; return (int)(cents > 0 ? (cents + s - 1) / s : -((-cents) / s)); }

    private void Reset()
    {
        _h.Clear(); _done = -1; _day = DateTime.MinValue; _dayVol.Clear(); _dayBars = 0; _dayMinutes = 0; _durMin = 0; _sumN = 0; _sumM = 0;
        try { Labels.Clear(); } catch { }
    }

    protected override void OnCalculate(int bar, decimal value)
    {
        if (bar == 0) Reset();
        for (int b = _done + 1; b <= bar - 1; b++) { Process(b); _done = b; }
    }

    private BI Build(int bar)
    {
        var c = GetCandle(bar);
        var x = new BI { T = c.Time, O = Cents(c.Open), H = Cents(c.High), L = Cents(c.Low), C = Cents(c.Close), OI = c.OI };
        var map = new Dictionary<int, long[]>();
        try
        {
            var lv = c.GetAllPriceLevels();
            if (lv != null)
                foreach (var p in lv)
                {
                    long bid = U(p.Bid), ask = U(p.Ask); if (bid == 0 && ask == 0) continue;
                    int k = LevelOf(Cents(p.Price)); long[] a; if (!map.TryGetValue(k, out a)) { a = new long[2]; map[k] = a; }
                    a[0] += bid; a[1] += ask;
                }
        }
        catch { }
        x.HasLv = map.Count > 0;
        if (x.HasLv)
        {
            x.CBot = map.Keys.Min(); x.CTop = map.Keys.Max(); int n = x.CTop - x.CBot + 1;
            x.Bid = new long[n]; x.Ask = new long[n];
            foreach (var kv in map) { x.Bid[kv.Key - x.CBot] = kv.Value[0]; x.Ask[kv.Key - x.CBot] = kv.Value[1]; }
            for (int i = 0; i < n; i++) { x.V += x.Bid[i] + x.Ask[i]; x.D += x.Ask[i] - x.Bid[i]; }
            // POC: max V; tie -> min |2*mid - (H+L)|; tie -> lower
            int best = x.CBot; long bv = -1, bdist = long.MaxValue;
            for (int cc = x.CBot; cc <= x.CTop; cc++)
            {
                long v = x.Vl(cc), dist = Math.Abs(2 * Mid(cc) - (x.H + x.L));
                if (v > bv || (v == bv && dist < bdist)) { best = cc; bv = v; bdist = dist; }
            }
            x.Poc = best; x.M = Mid(best);
            // imbalances (StackedImbalance.cs), F in micro-units
            long F = U(_imbVol);
            x.BuyImb = new bool[n]; x.SellImb = new bool[n];
            for (int cc = x.CBot + 1; cc <= x.CTop; cc++)
            {
                long ask = x.Ak(cc), bidPrev = x.Bd(cc - 1);
                if (ask * 100 > bidPrev * _ratio && ask > F) x.BuyImb[cc - x.CBot] = true;
                if (bidPrev * 100 > ask * _ratio && bidPrev > F) x.SellImb[cc - 1 - x.CBot] = true;
            }
            x.BS = Runs(x.BuyImb, x.CBot); x.SS = Runs(x.SellImb, x.CBot);
        }
        else
        {
            x.V = U(c.Volume); x.D = U(c.Delta);
        }
        return x;
    }

    private List<Stack> Runs(bool[] f, int cBot)
    {
        var r = new List<Stack>(); int i = 0;
        while (i < f.Length)
        {
            if (!f[i]) { i++; continue; }
            int j = i; while (j + 1 < f.Length && f[j + 1]) j++;
            if (j - i + 1 >= _stackLen) r.Add(new Stack { First = cBot + i, Last = cBot + j });
            i = j + 1;
        }
        return r;
    }

    private void Process(int bar)
    {
        var x = Build(bar);
        BI p1 = _h.Count > 0 ? _h[_h.Count - 1] : null;
        x.CVD = (p1 != null ? p1.CVD : 0) + x.D;
        if (p1 != null)
        {
            double dm = (x.T - p1.T).TotalMinutes;
            if (dm > 0 && (_durMin == 0 || dm < _durMin)) _durMin = dm;
            // dOI = OI(t_close) - OI(t_open); OI at open = OI at close of the previous contiguous bar
            x.DOIok = x.OI > 0 && p1.OI > 0 && _durMin > 0 && Math.Abs(dm - _durMin) < 0.01;
            x.DOI = x.OI - p1.OI;
        }
        _h.Add(x);
        int t = _h.Count - 1;

        _chkTime[bar] = x.T.Hour * 100 + x.T.Minute;
        _chkLv[bar] = x.HasLv ? x.CTop - x.CBot + 1 : 0;
        _chkOI[bar] = x.DOIok ? x.DOI : 0;

        // UTC day state (bars of the same day before t)
        if (x.T.Date != _day) { _day = x.T.Date; _dayVol.Clear(); _dayBars = 0; _dayMinutes = 0; _dayMaxH = long.MinValue; _dayMinL = long.MaxValue; }

        var sig = new int[20]; // +1 long, -1 short, 2 both
        if (x.HasLv) Eval(t, x, sig);

        // add bar t to day state
        if (x.HasLv) for (int cc = x.CBot; cc <= x.CTop; cc++) { long v = x.Vl(cc); if (v == 0) continue; long a; _dayVol.TryGetValue(cc, out a); _dayVol[cc] = a + v; }
        _dayBars++; _dayMinutes += _durMin > 0 ? _durMin : 15; if (x.H > _dayMaxH) _dayMaxH = x.H; if (x.L < _dayMinL) _dayMinL = x.L;

        string tl = "", ts = ""; decimal mk = 0m, bit = 1m;
        for (int i = 0; i < 20; i++)
        {
            bool l = sig[i] == 1 || sig[i] == 2, s = sig[i] == -1 || sig[i] == 2;
            _long[i][bar] = l ? 1m : 0m; _short[i][bar] = s ? -1m : 0m;
            if (l) mk += bit; if (s) mk += bit * 1048576m; bit *= 2m;
            if (l) tl += (tl.Length > 0 ? "\n" : "") + LblL[i];
            if (s) ts += (ts.Length > 0 ? "\n" : "") + LblS[i];
        }
        _mask[bar] = mk; if (mk > 0) _sumN += 1; _sumM += mk; _cumN[bar] = _sumN; _cumM[bar] = _sumM;
        if (_labels)
        {
            var cd = GetCandle(bar);
            if (tl.Length > 0) AddText("csl_L" + bar, tl, false, bar, cd.Low, System.Drawing.Color.LimeGreen, System.Drawing.Color.Transparent, _font, DrawingText.TextAlign.Center);
            if (ts.Length > 0) AddText("csl_S" + bar, ts, true, bar, cd.High, System.Drawing.Color.OrangeRed, System.Drawing.Color.Transparent, _font, DrawingText.TextAlign.Center);
        }
    }

    private void Set(int[] sig, int i, bool l, bool s) { sig[i] = l && s ? 2 : l ? 1 : s ? -1 : 0; }

    private bool Win20(int t, out long maxH, out long minL, out long maxCvd, out long minCvd, out long sumV)
    {
        maxH = long.MinValue; minL = long.MaxValue; maxCvd = long.MinValue; minCvd = long.MaxValue; sumV = 0;
        if (t < _win) return false;
        for (int k = t - _win; k < t; k++)
        {
            var b = _h[k]; if (b.H > maxH) maxH = b.H; if (b.L < minL) minL = b.L;
            if (b.CVD > maxCvd) maxCvd = b.CVD; if (b.CVD < minCvd) minCvd = b.CVD; sumV += b.V;
        }
        return true;
    }

    private int Cls(BI b)
    {
        if (!b.HasLv) return 0;
        if (b.C > b.O && b.M < b.C) return 1;  // SB
        if (b.C > b.O && b.M > b.C) return 2;  // WB
        if (b.C < b.O && b.M > b.C) return 3;  // SS
        if (b.C < b.O && b.M < b.C) return 4;  // WS
        return 0;
    }

    private bool AnyBuyImb(BI b) { return b.BuyImb != null && b.BuyImb.Any(z => z); }
    private bool AnySellImb(BI b) { return b.SellImb != null && b.SellImb.Any(z => z); }

    private bool Setup15(int s, bool shortSide)
    {
        if (s < 0) return false; var b = _h[s]; if (!b.HasLv) return false;
        long maxH, minL, maxCvd, minCvd, sumV; if (!Win20(s, out maxH, out minL, out maxCvd, out minCvd, out sumV)) return false;
        int nlev = b.CTop - b.CBot + 1; long sd = 0, sv = 0; bool anomaly = false, imb = false;
        for (int k = 0; k < 3; k++)
        {
            int c = shortSide ? b.CTop - k : b.CBot + k; if (c < b.CBot || c > b.CTop) continue;
            sd += b.Ak(c) - b.Bd(c); sv += b.Vl(c);
            if ((long)nlev * b.Vl(c) >= 3 * b.V) anomaly = true;
            if (shortSide && b.BuyImb[c - b.CBot]) imb = true;
            if (!shortSide && b.SellImb[c - b.CBot]) imb = true;
        }
        bool smallDelta = 10 * Math.Abs(sd) <= sv;
        if (shortSide) return b.CVD > maxCvd && b.H <= maxH && !imb && smallDelta && anomaly;
        return b.CVD < minCvd && b.L >= minL && !imb && smallDelta && anomaly;
    }

    private void Eval(int t, BI x, int[] sig)
    {
        long O = x.O, H = x.H, L = x.L, C = x.C, V = x.V, D = x.D, m = x.M, step = StepC;
        long maxH, minL, maxCvd, minCvd, sumV;
        bool w = Win20(t, out maxH, out minL, out maxCvd, out minCvd, out sumV);
        BI p1 = t >= 1 ? _h[t - 1] : null, p2 = t >= 2 ? _h[t - 2] : null;

        // C01
        Set(sig, 0, x.BS.Count > 0 && x.SS.Count == 0 && D > 0, x.SS.Count > 0 && x.BS.Count == 0 && D < 0);
        // C02
        Set(sig, 1, C > O && x.BS.Any(s => Hi(s.Last) < C), C < O && x.SS.Any(s => Lo(s.First) > C));
        // C03 (new UTC-day extreme vs previous bars of the day)
        bool hasPrevDay = _dayBars > 0;
        Set(sig, 2,
            hasPrevDay && L < _dayMinL && x.BS.Any(s => 2 * Mid(s.Last) <= H + L) && D > 0,
            hasPrevDay && H > _dayMaxH && x.SS.Any(s => 2 * Mid(s.First) >= H + L) && D < 0);
        // C04
        {
            long F = U(_imbVol); bool multi = x.CTop > x.CBot;
            bool sh = multi && x.Ak(x.CTop) * 100 > x.Bd(x.CTop - 1) * _ratio && x.Ak(x.CTop) > F && 2 * C < H + L;
            bool lg = multi && x.Bd(x.CBot) * 100 > x.Ak(x.CBot + 1) * _ratio && x.Bd(x.CBot) > F && 2 * C > H + L;
            Set(sig, 3, lg, sh);
        }
        // C05
        if (w)
        {
            bool sh = false, lg = false;
            if (H >= maxH) for (int k = 0; k < 3 && !sh; k++) { int j = x.CTop - k; if (j < x.CBot) break; if (Absorb(x, j) && x.Ak(j) > x.Bd(j) && C < Lo(j)) sh = true; }
            if (L <= minL) for (int k = 0; k < 3 && !lg; k++) { int j = x.CBot + k; if (j > x.CTop) break; if (Absorb(x, j) && x.Bd(j) > x.Ak(j) && C > Hi(j)) lg = true; }
            Set(sig, 4, lg, sh);
        }
        // C06
        {
            long f = U(_uaFilter);
            bool uh = x.Ak(x.CTop) > f && x.Bd(x.CTop) > 0, ul = x.Bd(x.CBot) > f && x.Ak(x.CBot) > 0;
            Set(sig, 5, uh && !ul, ul && !uh);
        }
        // C07
        if (p1 != null) { int a = Cls(p1), b = Cls(x); Set(sig, 6, a == 4 && b == 1, a == 2 && b == 3); }
        // C08
        if (w) Set(sig, 7, L <= minL && 3 * (m - L) <= (H - L) && D < 0, H >= maxH && 3 * (m - L) >= 2 * (H - L) && D > 0);
        // C09
        if (H > L)
        {
            long wl = Math.Min(O, C) - L, wu = H - Math.Max(O, C), bd = Math.Abs(C - O);
            Set(sig, 8,
                wl >= 2 * bd && wl >= 2 * wu && m < Math.Min(O, C) && 3 * (m - L) <= (H - L),
                wu >= 2 * bd && wu >= 2 * wl && m > Math.Max(O, C) && 3 * (H - m) <= (H - L));
        }
        // C10
        if (w && x.CTop - x.CBot + 1 >= 5)
        {
            bool lg = L <= minL, sh = H >= maxH;
            for (int k = 0; k < 5; k++) { if (x.Vl(x.CBot + k) <= 0) lg = false; if (x.Vl(x.CTop - k) <= 0) sh = false; }
            for (int k = 0; k < 4; k++) { if (!(x.Bd(x.CBot + k) < x.Bd(x.CBot + k + 1))) lg = false; if (!(x.Ak(x.CTop - k) < x.Ak(x.CTop - k - 1))) sh = false; }
            Set(sig, 9, lg, sh);
        }
        // C11
        if (w)
        {
            long mn = U(_csMin); bool lj = false, sj = false;
            for (int c = x.CBot; c <= x.CTop; c++)
            {
                long v = x.Vl(c); if (v < mn) continue;
                if (5 * x.Bd(c) >= 4 * v) lj = true; if (5 * x.Ak(c) >= 4 * v) sj = true;
            }
            Set(sig, 10, C > O && lj && L <= minL, C < O && sj && H >= maxH);
        }
        // C12 (day POC from bars of the same UTC day before t; at least 60 minutes of bars)
        if (_dayBars > 0 && _dayMinutes >= 60 - 0.01 && _dayVol.Count > 0)
        {
            int best = 0; long bv = -1, bdist = long.MaxValue;
            foreach (var kv in _dayVol.OrderBy(z => z.Key))
            {
                long dist = Math.Abs(2 * Mid(kv.Key) - (_dayMaxH + _dayMinL));
                if (kv.Value > bv || (kv.Value == bv && dist < bdist)) { best = kv.Key; bv = kv.Value; bdist = dist; }
            }
            long pp = Mid(best);
            Set(sig, 11, O < pp && pp < C && 10 * D >= 3 * V, O > pp && pp > C && 10 * D <= -3 * V);
        }
        // C13
        if (p1 != null && p2 != null && p1.HasLv)
        {
            bool sh = p1.H > p2.H && p1.M > Math.Max(p1.O, p1.C) && H >= Lo(p1.Poc) && C < Lo(p1.Poc);
            bool lg = p1.L < p2.L && p1.M < Math.Min(p1.O, p1.C) && L <= Hi(p1.Poc) && C > Hi(p1.Poc);
            Set(sig, 12, lg, sh);
        }
        // C14
        if (p1 != null && p1.HasLv)
        {
            bool lg = p1.C > p1.O && 2 * (p1.C - p1.O) >= (p1.H - p1.L) && p1.D > 0 && p1.C > Hi(p1.Poc)
                      && L < p1.C && L >= Lo(p1.Poc) && C > Hi(p1.Poc);
            bool sh = p1.C < p1.O && 2 * (p1.O - p1.C) >= (p1.H - p1.L) && p1.D < 0 && p1.C < Lo(p1.Poc)
                      && H > p1.C && H <= Hi(p1.Poc) && C < Lo(p1.Poc);
            Set(sig, 13, lg, sh);
        }
        // C15
        {
            bool trigS = 10 * D <= -V && AnySellImb(x), trigL = 10 * D >= V && AnyBuyImb(x);
            bool sh = trigS && (Setup15(t - 1, true) || Setup15(t - 2, true) || Setup15(t - 3, true));
            bool lg = trigL && (Setup15(t - 1, false) || Setup15(t - 2, false) || Setup15(t - 3, false));
            Set(sig, 14, lg, sh);
        }
        // C16
        if (w && p1 != null)
        {
            bool lg = C > maxH && Lo(x.Poc) > maxH && V > p1.V && 4 * (C - L) >= 3 * (H - L) && x.Ak(x.Poc) - x.Bd(x.Poc) > 0;
            bool sh = C < minL && Hi(x.Poc) < minL && V > p1.V && 4 * (H - C) >= 3 * (H - L) && x.Ak(x.Poc) - x.Bd(x.Poc) < 0;
            Set(sig, 15, lg, sh);
        }
        // C17
        if (w) Set(sig, 16, 10 * V > sumV && D > 0 && C > Hi(x.Poc), 10 * V > sumV && D < 0 && C < Lo(x.Poc));
        // C18..C20 (OI from ATAS)
        if (w && x.DOIok)
        {
            bool lg18 = L < minL && C > minL && x.CVD > minCvd && x.DOI < 0 && x.Poc <= x.CBot + 2 && x.Bd(x.Poc) > x.Ak(x.Poc);
            bool sh18 = H > maxH && C < maxH && x.CVD < maxCvd && x.DOI < 0 && x.Poc >= x.CTop - 2 && x.Ak(x.Poc) > x.Bd(x.Poc);
            Set(sig, 17, lg18, sh18);
            Set(sig, 18, x.BS.Count > 0 && 10 * D >= V && x.CVD > maxCvd && x.DOI > 0, x.SS.Count > 0 && 10 * D <= -V && x.CVD < minCvd && x.DOI > 0);
            Set(sig, 19, L < minL && x.CVD >= minCvd && x.DOI > 0 && C > m, H > maxH && x.CVD <= maxCvd && x.DOI > 0 && C < m);
        }
    }

    private bool Absorb(BI x, int j)
    {
        long v = x.Vl(j); if (v <= 0) return false;
        bool hasDn = j - 1 >= x.CBot, hasUp = j + 1 <= x.CTop;
        if (hasDn && hasUp) return 2 * v >= 3 * (x.Vl(j - 1) + x.Vl(j + 1));
        if (hasDn) return v >= 3 * x.Vl(j - 1);
        if (hasUp) return v >= 3 * x.Vl(j + 1);
        return false;
    }
}
