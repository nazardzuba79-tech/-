// Збережено в ATAS як скрипт «CSI Сканер індикаторів», id 008a3611-17c1-4bf5-9e0b-0982663620d6 (вид CSharp). Копія робочої версії від 2026-12-01.
using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using ATAS.Indicators;
using ATAS.Indicators.Drawing;
using ATAS.Indicators.Technical;

// CSI: перебір усіх вбудованих індикаторів ATAS за планом PREREGISTRATION_ATAS_SCAN.md. Дослідницький інструмент:
// нічого не торгує і не пише файлів. Результат віддає текстом у написі на останньому барі.
// Налаштування Spec: "q=Клас1,Клас2" — виміряти ці класи, по рядку на кожен числовий ряд; "o=Клас1,Клас2" — те саме плюс
// відбір без дублів, зведений показник і перевірка стратегії на відкладеній частині; "n=" — лише перелік придатних класів.
// Після крапки з комою можна вилучити окремі ряди: "o=Ichimoku,KAMA;x=Ichimoku.3" (ряди, що знають майбутнє).
// Кожен індикатор створюється двічі: один підключений до графіка (для тих, що читають свічки й кластери),
// другий отримує ціну закриття вручну (для тих, що рахують від одного ряду). Береться той, що видав числа.
// УВАГА: ATAS рахує підключені індикатори по всій історії ще до першого бара цього скрипта, тому скрипт бачить
// їхні остаточні значення. Індикатор, який домальовує минулі бари (фрактали, лінія Chikou в Ішімоку), виглядає
// так, ніби знає майбутнє. Такі ряди треба вилучати через "x=". Знімки значень (_curA) цього не ловлять.
public class CsiIndicatorScan : Indicator
{
    private readonly ValueDataSeries _out = new ValueDataSeries("out", "out");
    private readonly List<Type> _all = new List<Type>();
    private readonly List<Indicator> _auto = new List<Indicator>();
    private readonly List<Indicator> _man = new List<Indicator>();
    private readonly List<string> _names = new List<string>();
    private readonly HashSet<string> _excl = new HashSet<string>();
    private readonly ATR _ref = new ATR();
    private List<List<ValueDataSeries>> _vsA, _vsM; private List<double[][]> _curA, _prvA, _curM; private double[] _refCur; private int _cap;
    private bool[] _dead = new bool[0];
    private bool _built, _quiet, _listOnly; private int _failed; private string _only = "", _spec = "";
    private static readonly HashSet<string> Skip = new HashSet<string>("AccountInfoDisplay BarTimer BarNumbering Logo Watermark VerticalGrid SessionColor TradingPanel TradingDepthOfMarket TradesOnChart TradesTrack OptionsPnL MarketNews ExternalCharts CrossInstrumentQuotes CrossTradingBestPrices MultiMarketPower RolloverDates SampleCustomViewIndicator SampleProperties MainIndicator CurrentPrice OrderBookAlerts DOM DomPower DomStrength DomLevels DOM_Reversal MboIcebergsTracker MboStopsTracker MboSweepsTracker CotIndex CotIndicator CotOi CotWilliamsIndex OpenInterestCoinglass LongShortRatioCoinglass MtfMovingAverage MutualFundBars IAAM IAAM_multi IAAMTZ OrderFlow TapePattern CsiIndicatorScan".Split(' '));

    [Display(Name = "Spec")]
    public string Spec
    {
        get { return _spec; }
        set
        {
            _spec = value ?? "";
            var parts = _spec.Split(';'); var main = parts[0];
            foreach (var p in parts.Skip(1)) if (p.StartsWith("x=")) foreach (var e in p.Substring(2).Split(',')) _excl.Add(e.Trim());
            if (main.StartsWith("o=")) _only = main.Substring(2);
            else if (main.StartsWith("q=")) { _only = main.Substring(2); _quiet = true; }
            else if (main.StartsWith("n=")) _listOnly = true;
            Build();
        }
    }

    public CsiIndicatorScan() : base(true)
    {
        Panel = IndicatorDataProvider.NewPanel; DataSeries[0] = _out; Add(_ref);
        var seen = new HashSet<string>();
        foreach (var asm in new[] { typeof(SMA).Assembly, typeof(BigTrades).Assembly })
            foreach (var t in asm.GetTypes().Where(t => t.IsClass && !t.IsAbstract && t.IsPublic && typeof(Indicator).IsAssignableFrom(t)).OrderBy(t => t.FullName))
            {
                if (!seen.Add(t.FullName) || Skip.Contains(t.Name)) continue;
                var c = t.GetConstructor(Type.EmptyTypes); if (c == null) continue;
                try { var ind = (Indicator)c.Invoke(null); bool any = false; foreach (var ds in ind.DataSeries) if (ds is ValueDataSeries) any = true; if (any) _all.Add(t); } catch { _failed++; }
            }
    }

    private void Build()
    {
        if (_built || _only == "") return; _built = true;
        var only = new HashSet<string>(_only.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim()));
        foreach (var t in _all.Where(t => only.Contains(t.Name))) { try { var c = t.GetConstructor(Type.EmptyTypes); var a = (Indicator)c.Invoke(null); var m = (Indicator)c.Invoke(null); Add(a); _auto.Add(a); _man.Add(m); _names.Add(t.Name); } catch { _failed++; } }
        _dead = new bool[_man.Count];
    }

    private static double[] Ranks(double[] v, int a, int b)
    {
        int n = b - a; var idx = new int[n]; for (int i = 0; i < n; i++) idx[i] = i; var key = new double[n]; for (int i = 0; i < n; i++) key[i] = v[a + i];
        Array.Sort(key, idx); var r = new double[n]; int p = 0; while (p < n) { int q = p; while (q + 1 < n && key[q + 1] == key[p]) q++; double m = (p + q) / 2.0; for (int k = p; k <= q; k++) r[idx[k]] = m; p = q + 1; }
        return r;
    }
    private static double Corr(double[] x, double[] y)
    {
        int n = x.Length; double mx = 0, my = 0; for (int i = 0; i < n; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n; double sxy = 0, sxx = 0, syy = 0;
        for (int i = 0; i < n; i++) { double a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
        return sxx > 0 && syy > 0 ? sxy / Math.Sqrt(sxx * syy) : 0;
    }
    private static double[] Slice(double[] v, int a, int b) { var r = new double[b - a]; Array.Copy(v, a, r, 0, b - a); return r; }
    private static double[][] Mk(int cnt, int cap) { var r = new double[cnt][]; for (int i = 0; i < cnt; i++) r[i] = new double[cap]; return r; }
    private static List<ValueDataSeries> Vs(Indicator ind) { var r = new List<ValueDataSeries>(); foreach (var ds in ind.DataSeries) { var v = ds as ValueDataSeries; if (v != null) r.Add(v); } return r; }
    private static void Snap(List<ValueDataSeries> vs, double[][] cur, double[][] prv, int bar)
    {
        for (int s = 0; s < vs.Count; s++) { try { cur[s][bar] = (double)vs[s][bar]; if (prv != null && bar > 0) prv[s][bar - 1] = (double)vs[s][bar - 1]; } catch { } }
    }
    private static List<double[]> Valid(double[][] a, int n)
    {
        var res = new List<double[]>();
        foreach (var x in a) { int nz = 0; double mn = double.MaxValue, mx = double.MinValue; for (int i = 0; i < n; i++) { if (x[i] != 0) nz++; if (x[i] < mn) mn = x[i]; if (x[i] > mx) mx = x[i]; } res.Add(nz >= n * 0.05 && mx > mn ? x : null); }
        return res;
    }
    private static int Repaint(List<ValueDataSeries> vs, double[][] asof, int n)
    {
        int worst = 0;
        for (int s = 0; s < vs.Count; s++) { int c = 0; try { for (int i = 0; i < n; i++) { double f = (double)vs[s][i]; if (Math.Abs(f - asof[s][i]) > 1e-9 * (Math.Abs(f) + 1)) c++; } } catch { } if (c > worst) worst = c; }
        return worst;
    }

    protected override void OnCalculate(int bar, decimal value)
    {
        _out[bar] = 0;
        if (_vsA == null)
        {
            _cap = CurrentBar + 8; _vsA = new List<List<ValueDataSeries>>(); _vsM = new List<List<ValueDataSeries>>(); _curA = new List<double[][]>(); _prvA = new List<double[][]>(); _curM = new List<double[][]>(); _refCur = new double[_cap];
            for (int k = 0; k < _auto.Count; k++) { _vsA.Add(Vs(_auto[k])); _vsM.Add(Vs(_man[k])); _curA.Add(Mk(_vsA[k].Count, _cap)); _prvA.Add(Mk(_vsA[k].Count, _cap)); _curM.Add(Mk(_vsM[k].Count, _cap)); }
        }
        decimal cl = GetCandle(bar).Close;
        if (bar < _cap)
        {
            try { _refCur[bar] = (double)((ValueDataSeries)_ref.DataSeries[0])[bar]; } catch { }
            for (int k = 0; k < _auto.Count; k++) Snap(_vsA[k], _curA[k], _prvA[k], bar);
        }
        for (int k = 0; k < _man.Count; k++) { if (_dead[k]) continue; try { _man[k].Calculate(bar, cl); if (bar < _cap) Snap(_vsM[k], _curM[k], null, bar); } catch { _dead[k] = true; } }
        if (bar != CurrentBar - 1) return;
        if (_listOnly) { AddText("scan", "TYPES " + _all.Count + ": " + string.Join(",", _all.Select(t => t.Name)), true, bar, GetCandle(bar).High, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left); return; }
        if (CurrentBar < 3000) return;
        int n = CurrentBar - 1; var hz = n > 12000 ? new[] { 1, 4, 24 } : new[] { 1, 6, 30 }; int mid = 1;
        var open = new double[n]; var close = new double[n]; var time = new DateTime[n];
        for (int i = 0; i < n; i++) { var c = GetCandle(i); open[i] = (double)c.Open; close[i] = (double)c.Close; time[i] = c.Time; }
        int start = 300, end = n - 32, cut = start + (int)((end - start) * 0.7);
        var y = new double[3][]; for (int h = 0; h < 3; h++) { y[h] = new double[n]; for (int i = 0; i + 1 + hz[h] < n; i++) y[h][i] = Math.Log(open[i + 1 + hz[h]] / open[i + 1]); }
        int q = (cut - start) / 4; var segs = new List<int[]> { new[] { start, cut }, new[] { start, start + q }, new[] { start + q, start + 2 * q }, new[] { start + 2 * q, start + 3 * q }, new[] { start + 3 * q, cut }, new[] { cut, end } };
        var yr = new double[3][][]; for (int h = 0; h < 3; h++) { yr[h] = new double[6][]; for (int s = 0; s < 6; s++) yr[h][s] = Ranks(y[h], segs[s][0], segs[s][1]); }
        int refNz = 0; for (int i = 0; i < n; i++) if (_refCur[i] != 0) refNz++; bool modeA = refNz > n / 2;

        var feats = new List<double[]>(); var fname = new List<string>(); var ic = new List<double[]>(); int tested = 0, empty = 0; var how = new StringBuilder();
        for (int k = 0; k < _auto.Count; k++)
        {
            var asofA = modeA ? _curA[k] : _prvA[k];
            List<double[]> man = _dead[k] ? null : Valid(_curM[k], n), aut = Valid(asofA, n);
            bool useMan = man != null && man.Any(a => a != null); var src = useMan ? man : aut;
            int rp = useMan ? Repaint(_vsM[k], _curM[k], n) : Repaint(_vsA[k], asofA, n);
            how.Append(_names[k]).Append(useMan ? ":m" : (aut.Any(a => a != null) ? ":a" : ":-")).Append(rp > 0 ? "!" + rp : "").Append(' ');
            for (int si = 0; si < src.Count; si++)
            {
                var x = src[si]; if (x == null) { empty++; continue; }
                if (_excl.Contains(_names[k] + "." + (si + 1))) { empty++; continue; }
                double dev = 0; int devN = 0; for (int i = 0; i < n; i++) if (x[i] != 0 && close[i] > 0) { dev += Math.Abs(x[i] - close[i]) / close[i]; devN++; }
                bool overlay = devN > 0 && dev / devN < 0.3;
                var z = new double[n]; double s1 = 0, s2 = 0; bool flat = true; var f = new double[n]; for (int i = 0; i < n; i++) f[i] = overlay ? (x[i] != 0 ? (close[i] - x[i]) / close[i] : 0) : x[i];
                for (int i = 0; i < n; i++) { s1 += f[i]; s2 += f[i] * f[i]; if (i >= 200) { s1 -= f[i - 200]; s2 -= f[i - 200] * f[i - 200]; } if (i >= 199) { double m = s1 / 200, sd = Math.Sqrt(Math.Max(0, s2 / 200 - m * m)); z[i] = sd > 1e-12 * (Math.Abs(m) + 1) ? (f[i] - m) / sd : 0; if (z[i] != 0) flat = false; if (z[i] > 6) z[i] = 6; if (z[i] < -6) z[i] = -6; } }
                if (flat) { empty++; continue; }
                var r = new double[21]; var xr = new double[6][]; for (int s = 0; s < 6; s++) xr[s] = Ranks(z, segs[s][0], segs[s][1]);
                for (int h = 0; h < 3; h++) { for (int s = 0; s < 6; s++) r[h * 7 + s] = Corr(xr[s], yr[h][s]); double a = r[h * 7]; bool ok = Math.Abs(a) >= 0.03; for (int s = 1; s <= 4; s++) if (Math.Sign(r[h * 7 + s]) != Math.Sign(a)) ok = false; r[h * 7 + 6] = ok ? 1 : 0; }
                feats.Add(z); fname.Add(_names[k] + "." + (si + 1) + (overlay ? "~" : "")); ic.Add(r); tested++;
            }
        }
        bool final = !_quiet; var sb = new StringBuilder();
        sb.Append(final ? "FINAL" : "LIST").Append(modeA ? " A" : " B").Append(" | ").Append(how).Append("| BARS ").Append(n).Append(" research ").Append(time[start].ToString("yyyy-MM-dd")).Append("..").Append(time[cut].ToString("yyyy-MM-dd")).Append(" holdout..").Append(time[end].ToString("yyyy-MM-dd")).Append(" | hz ").Append(string.Join(",", hz)).Append(" | series ").Append(tested).Append(" empty ").Append(empty).Append("\n");
        if (!final) for (int i = 0; i < tested; i++)
        {
            sb.Append(fname[i]);
            for (int h = 0; h < 3; h++) { sb.Append(' ').Append(ic[i][h * 7].ToString("0.000")).Append('/'); for (int s = 1; s <= 4; s++) sb.Append(ic[i][h * 7 + s] > 0 ? '+' : '-'); sb.Append('/').Append(ic[i][h * 7 + 5].ToString("0.000")).Append(ic[i][h * 7 + 6] > 0 ? "*" : ""); }
            sb.Append("\n");
        }
        if (final)
        {
            var cand = Enumerable.Range(0, tested).Where(i => ic[i][mid * 7 + 6] > 0).OrderByDescending(i => Math.Abs(ic[i][mid * 7])).ToList(); var kept = new List<int>();
            sb.Append("CAND: "); foreach (var i in cand) sb.Append(fname[i]).Append(' ').Append(ic[i][mid * 7].ToString("0.0000")).Append("; "); sb.Append("\n");
            foreach (var i in cand) { if (kept.Count >= 8) break; var a = Slice(feats[i], start, cut); bool dup = false; foreach (var j in kept) if (Math.Abs(Corr(a, Slice(feats[j], start, cut))) >= 0.7) { dup = true; break; } if (!dup) kept.Add(i); }
            sb.Append("KEPT ").Append(kept.Count).Append(" of ").Append(cand.Count).Append(" informative on H").Append(hz[mid]).Append(": "); foreach (var i in kept) sb.Append(fname[i]).Append(' ').Append(ic[i][mid * 7].ToString("0.0000")).Append(" (holdout ").Append(ic[i][mid * 7 + 5].ToString("0.000")).Append("); "); sb.Append("\n");
            if (kept.Count > 0)
            {
                var S = new double[n]; for (int i = 0; i < n; i++) { double a = 0; foreach (var j in kept) a += Math.Sign(ic[j][mid * 7]) * feats[j][i]; S[i] = a / kept.Count; }
                var sr = Slice(S, start, cut); Array.Sort(sr); double q20 = sr[(int)(sr.Length * 0.2)], q80 = sr[(int)(sr.Length * 0.8)];
                sb.Append("S rank IC research ").Append(Corr(Ranks(S, start, cut), yr[mid][0]).ToString("0.000")).Append(" holdout ").Append(Corr(Ranks(S, cut, end), yr[mid][5]).ToString("0.000")).Append(" | thresholds ").Append(q20.ToString("0.000")).Append(' ').Append(q80.ToString("0.000")).Append("\n");
                foreach (var mode in new[] { "LS", "LO", "HOLD" }) foreach (var cost in new[] { 0.0015, 0.0005, 0.0 })
                {
                    if (mode == "HOLD" && cost != 0.0015) continue;
                    foreach (var part in new[] { "research", "holdout" })
                    {
                        int a = part == "research" ? start : cut, b = part == "research" ? cut : end; double eq = 1, peak = 1, mdd = 0, prev = 0; int ch = 0, act = 0;
                        for (int t = a; t < b && t + 2 < n; t++) { double p = mode == "HOLD" ? 1 : S[t] > q80 ? 1 : (S[t] < q20 && mode == "LS" ? -1 : 0); if (p != prev) { eq *= 1 - cost * Math.Abs(p - prev); ch++; prev = p; } eq *= 1 + p * (open[t + 2] / open[t + 1] - 1); if (p != 0) act++; if (eq > peak) peak = eq; double dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
                        double yrs = (time[b - 1] - time[a]).TotalDays / 365.25, cagr = eq > 0 ? Math.Pow(eq, 1 / yrs) - 1 : -1;
                        sb.Append(mode).Append(' ').Append(cost * 100).Append("% ").Append(part).Append(": total ").Append(((eq - 1) * 100).ToString("0.0")).Append("% cagr ").Append((cagr * 100).ToString("0.0")).Append("% dd ").Append((mdd * 100).ToString("0.0")).Append("% ratio ").Append((mdd < 0 ? cagr / -mdd : 0).ToString("0.00")).Append(" chg/yr ").Append((ch / yrs).ToString("0")).Append(" active ").Append((100.0 * act / (b - a)).ToString("0")).Append("%; ");
                    }
                    sb.Append("\n");
                }
            }
        }
        _out[bar] = tested;
        AddText("scan", sb.ToString(), true, bar, GetCandle(bar).High, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left);
    }
}
