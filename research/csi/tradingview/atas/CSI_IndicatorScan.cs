using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using ATAS.Indicators;
using ATAS.Indicators.Drawing;
using ATAS.Indicators.Technical;

// CSI: перебір усіх вбудованих індикаторів ATAS за планом PREREGISTRATION_ATAS_SCAN.md.
// Скрипт сам створює кожен індикатор з налаштуваннями за замовчуванням, рахує для кожного числового ряду рангову
// кореляцію з майбутньою дохідністю, відбирає інформативні без дублів, будує зведений показник і перевіряє стратегію
// на відкладеній частині історії. Результат віддає текстом у написі на останньому барі. Нічого не торгує і не пише файлів.
public class CsiIndicatorScan : Indicator
{
    private readonly ValueDataSeries _out = new ValueDataSeries("out", "out");
    private readonly List<Indicator> _kids = new List<Indicator>();
    private readonly List<string> _names = new List<string>();
    private static readonly HashSet<string> Skip = new HashSet<string>("AccountInfoDisplay BarTimer BarNumbering Logo Watermark VerticalGrid SessionColor TradingPanel TradingDepthOfMarket TradesOnChart TradesTrack OptionsPnL MarketNews ExternalCharts CrossInstrumentQuotes CrossTradingBestPrices MultiMarketPower RolloverDates SampleCustomViewIndicator SampleProperties MainIndicator CurrentPrice OrderBookAlerts DOM DomPower DomStrength DomLevels DOM_Reversal MboIcebergsTracker MboStopsTracker MboSweepsTracker CotIndex CotIndicator CotOi CotWilliamsIndex OpenInterestCoinglass LongShortRatioCoinglass MtfMovingAverage MutualFundBars IAAM IAAM_multi IAAMTZ OrderFlow TapePattern CsiIndicatorScan".Split(' '));
    private int _failed;
    private readonly List<Type> _types = new List<Type>();
    private bool _built;

    // Усі індикатори за один раз ATAS порахувати не встигає (ліміт 30 секунд), тому перебір іде частинами.
    [Display(Name = "Batch")] public int Batch { get; set; } = 0;      // номер частини
    [Display(Name = "Size")] public int Size { get; set; } = 25;       // індикаторів у частині
    [Display(Name = "Only")] public string Only { get; set; } = "";   // якщо задано: лише ці класи (через кому), з відбором і стратегією

    public CsiIndicatorScan() : base(true)
    {
        Panel = IndicatorDataProvider.NewPanel; DataSeries[0] = _out;
        var seen = new HashSet<string>();
        foreach (var asm in new[] { typeof(SMA).Assembly, typeof(BigTrades).Assembly })
            foreach (var t in asm.GetTypes().Where(t => t.IsClass && !t.IsAbstract && t.IsPublic && typeof(Indicator).IsAssignableFrom(t)).OrderBy(t => t.FullName))
            {
                if (!seen.Add(t.FullName) || Skip.Contains(t.Name)) continue;
                var c = t.GetConstructor(Type.EmptyTypes); if (c == null) continue;
                try { var ind = (Indicator)c.Invoke(null); bool any = false; foreach (var ds in ind.DataSeries) if (ds is ValueDataSeries) any = true; if (any) _types.Add(t); } catch { _failed++; }
            }
    }

    private void Build()
    {
        if (_built) return; _built = true;
        var only = new HashSet<string>((Only ?? "").Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim()));
        var pick = only.Count > 0 ? _types.Where(t => only.Contains(t.Name)).ToList() : _types.Skip(Batch * Size).Take(Size).ToList();
        foreach (var t in pick) { try { var ind = (Indicator)t.GetConstructor(Type.EmptyTypes).Invoke(null); Add(ind); _kids.Add(ind); _names.Add(t.Name); } catch { _failed++; } }
    }

    protected override void OnInitialize() { Build(); }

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

    protected override void OnCalculate(int bar, decimal value)
    {
        _out[bar] = 0;
        if (bar != CurrentBar - 1 || CurrentBar < 3000) return;
        int n = CurrentBar - 1; var hz = n > 12000 ? new[] { 1, 4, 24 } : new[] { 1, 6, 30 }; int mid = 1;
        var open = new double[n]; var close = new double[n]; var time = new DateTime[n];
        for (int i = 0; i < n; i++) { var c = GetCandle(i); open[i] = (double)c.Open; close[i] = (double)c.Close; time[i] = c.Time; }
        int start = 300, end = n - 32, cut = start + (int)((end - start) * 0.7);
        var y = new double[3][]; for (int h = 0; h < 3; h++) { y[h] = new double[n]; for (int i = 0; i + 1 + hz[h] < n; i++) y[h][i] = Math.Log(open[i + 1 + hz[h]] / open[i + 1]); }
        int q = (cut - start) / 4; var segs = new List<int[]> { new[] { start, cut }, new[] { start, start + q }, new[] { start + q, start + 2 * q }, new[] { start + 2 * q, start + 3 * q }, new[] { start + 3 * q, cut }, new[] { cut, end } };
        var yr = new double[3][][]; for (int h = 0; h < 3; h++) { yr[h] = new double[6][]; for (int s = 0; s < 6; s++) yr[h][s] = Ranks(y[h], segs[s][0], segs[s][1]); }

        var feats = new List<double[]>(); var fname = new List<string>(); var ic = new List<double[]>(); // per feature: [h*7 + s] s=0 research,1..4 chunks,5 holdout, 6 = ok flag
        int tested = 0, skippedFlat = 0;
        for (int k = 0; k < _kids.Count; k++)
        {
            int si = 0;
            foreach (var ds in _kids[k].DataSeries)
            {
                var v = ds as ValueDataSeries; if (v == null) continue; si++;
                var x = new double[n]; int nz = 0; double dev = 0; int devN = 0;
                try { for (int i = 0; i < n; i++) { x[i] = (double)v[i]; if (x[i] != 0) { nz++; if (close[i] > 0) { dev += Math.Abs(x[i] - close[i]) / close[i]; devN++; } } } } catch { skippedFlat++; continue; }
                if (nz < n * 0.05) { skippedFlat++; continue; }
                bool overlay = devN > 0 && dev / devN < 0.3;
                var f = new double[n]; for (int i = 0; i < n; i++) f[i] = overlay ? (x[i] != 0 ? (close[i] - x[i]) / close[i] : 0) : x[i];
                var z = new double[n]; double s1 = 0, s2 = 0; bool flat = true;
                for (int i = 0; i < n; i++) { s1 += f[i]; s2 += f[i] * f[i]; if (i >= 200) { s1 -= f[i - 200]; s2 -= f[i - 200] * f[i - 200]; } if (i >= 199) { double m = s1 / 200, sd = Math.Sqrt(Math.Max(0, s2 / 200 - m * m)); z[i] = sd > 1e-12 * (Math.Abs(m) + 1) ? (f[i] - m) / sd : 0; if (z[i] != 0) flat = false; if (z[i] > 6) z[i] = 6; if (z[i] < -6) z[i] = -6; } }
                if (flat) { skippedFlat++; continue; }
                var r = new double[21]; var xr = new double[6][]; for (int s = 0; s < 6; s++) xr[s] = Ranks(z, segs[s][0], segs[s][1]);
                for (int h = 0; h < 3; h++) { for (int s = 0; s < 6; s++) r[h * 7 + s] = Corr(xr[s], yr[h][s]); double a = r[h * 7]; bool ok = Math.Abs(a) >= 0.03; for (int s = 1; s <= 4; s++) if (Math.Sign(r[h * 7 + s]) != Math.Sign(a)) ok = false; r[h * 7 + 6] = ok ? 1 : 0; }
                feats.Add(z); fname.Add(_names[k] + "." + si + (overlay ? "~" : "")); ic.Add(r); tested++;
            }
        }
        var sb = new StringBuilder();
        bool final = !string.IsNullOrEmpty(Only);
        sb.Append(final ? "FINAL " : "BATCH " + Batch + " of " + ((_types.Count + Size - 1) / Size) + " (" + string.Join(",", _names) + ") ");
        sb.Append("BARS ").Append(n).Append(" from ").Append(time[0].ToString("yyyy-MM-dd")).Append(" research ").Append(time[start].ToString("yyyy-MM-dd")).Append("..").Append(time[cut].ToString("yyyy-MM-dd")).Append(" holdout..").Append(time[end].ToString("yyyy-MM-dd")).Append(" | horizons ").Append(string.Join(",", hz)).Append(" | indicators ").Append(_kids.Count).Append(" failed ").Append(_failed).Append(" series tested ").Append(tested).Append(" skipped ").Append(skippedFlat).Append("\n");
        for (int h = 0; h < 3; h++)
        {
            var ord = Enumerable.Range(0, tested).OrderByDescending(i => Math.Abs(ic[i][h * 7])).ToList(); int nOk = ord.Count(i => ic[i][h * 7 + 6] > 0), nHold = ord.Count(i => ic[i][h * 7 + 6] > 0 && Math.Sign(ic[i][h * 7 + 5]) == Math.Sign(ic[i][h * 7]) && Math.Abs(ic[i][h * 7 + 5]) >= 0.02);
            sb.Append("H").Append(hz[h]).Append(" informative ").Append(nOk).Append(" of ").Append(tested).Append(", of them confirmed on holdout ").Append(nHold).Append(" | TOP: ");
            foreach (var i in (final ? ord.Take(30) : ord.Where(i => ic[i][h * 7 + 6] > 0).Concat(ord.Where(i => ic[i][h * 7 + 6] == 0).Take(6)))) { sb.Append(fname[i]).Append(' ').Append(ic[i][h * 7].ToString("0.000")).Append('/'); for (int s = 1; s <= 4; s++) sb.Append(ic[i][h * 7 + s] > 0 ? '+' : '-'); sb.Append('/').Append(ic[i][h * 7 + 5].ToString("0.000")).Append(ic[i][h * 7 + 6] > 0 ? "*" : "").Append("; "); }
            sb.Append("\n");
        }
        // selection without duplicates on the middle horizon
        if (!final) { _out[bar] = tested; AddText("scan", sb.ToString(), true, bar, GetCandle(bar).High, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left); return; }
        var cand = Enumerable.Range(0, tested).Where(i => ic[i][mid * 7 + 6] > 0).OrderByDescending(i => Math.Abs(ic[i][mid * 7])).ToList(); var kept = new List<int>();
        foreach (var i in cand) { if (kept.Count >= 8) break; var a = Slice(feats[i], start, cut); bool dup = false; foreach (var j in kept) if (Math.Abs(Corr(a, Slice(feats[j], start, cut))) >= 0.7) { dup = true; break; } if (!dup) kept.Add(i); }
        sb.Append("KEPT ").Append(kept.Count).Append(" of ").Append(cand.Count).Append(" informative on H").Append(hz[mid]).Append(": "); foreach (var i in kept) sb.Append(fname[i]).Append(' ').Append(ic[i][mid * 7].ToString("0.000")).Append(" (holdout ").Append(ic[i][mid * 7 + 5].ToString("0.000")).Append("); "); sb.Append("\n");
        if (kept.Count > 0)
        {
            var S = new double[n]; for (int i = 0; i < n; i++) { double a = 0; foreach (var j in kept) a += Math.Sign(ic[j][mid * 7]) * feats[j][i]; S[i] = a / kept.Count; }
            var sr = Slice(S, start, cut); Array.Sort(sr); double q20 = sr[(int)(sr.Length * 0.2)], q80 = sr[(int)(sr.Length * 0.8)];
            sb.Append("S rank IC research ").Append(Corr(Ranks(S, start, cut), yr[mid][0]).ToString("0.000")).Append(" holdout ").Append(Corr(Ranks(S, cut, end), yr[mid][5]).ToString("0.000")).Append(" | thresholds ").Append(q20.ToString("0.00")).Append(' ').Append(q80.ToString("0.00")).Append("\n");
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
        _out[bar] = tested;
        AddText("scan", sb.ToString(), true, bar, GetCandle(bar).High, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left);
    }
}
