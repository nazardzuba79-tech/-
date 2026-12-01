using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using ATAS.Indicators;
using ATAS.Indicators.Drawing;
using ATAS.Indicators.Technical;

// CSI: вбудовані індикатори ATAS як трендові правила «у ринку / поза ринком». План: PREREGISTRATION_ATAS_TREND.md.
// Дослідницький інструмент: нічого не торгує і не пише файлів. Результат віддає текстом у написі на останньому барі.
// Spec: "t=Клас1,Клас2" — по рядку на кожен числовий ряд; "T=Клас1,Клас2" — відбір без дублів і зведена система;
// після крапки з комою вилучення: ";x=Ichimoku.3,Fractals" (окремий ряд або весь клас).
// Правило ряду: біля ціни — у ринку, коли закриття вище ряду; інакше — коли значення вище власного середнього за 200 барів.
// Рішення на закритті бара, дія за відкриттям наступного, комісія 0.15% за дію.
// Значення індикаторів читаються остаточні: ряд, що домальовує минулі бари, треба вилучати через "x=".
public class CsiTrendScan : Indicator
{
    private readonly ValueDataSeries _out = new ValueDataSeries("out", "out");
    private readonly List<Indicator> _auto = new List<Indicator>();
    private readonly List<Indicator> _man = new List<Indicator>();
    private readonly List<string> _names = new List<string>();
    private readonly HashSet<string> _excl = new HashSet<string>();
    private bool[] _dead = new bool[0];
    private bool _built, _final; private string _only = "", _spec = "";

    [Display(Name = "Spec")]
    public string Spec
    {
        get { return _spec; }
        set
        {
            _spec = value ?? "";
            var parts = _spec.Split(';'); var main = parts[0];
            foreach (var p in parts.Skip(1)) if (p.StartsWith("x=")) foreach (var e in p.Substring(2).Split(',')) _excl.Add(e.Trim());
            if (main.StartsWith("T=")) { _only = main.Substring(2); _final = true; }
            else if (main.StartsWith("t=")) _only = main.Substring(2);
            Build();
        }
    }

    public CsiTrendScan() : base(true) { Panel = IndicatorDataProvider.NewPanel; DataSeries[0] = _out; }

    private void Build()
    {
        if (_built || _only == "") return; _built = true;
        var only = new HashSet<string>(_only.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries).Select(x => x.Trim())); var seen = new HashSet<string>();
        foreach (var asm in new[] { typeof(SMA).Assembly, typeof(BigTrades).Assembly })
            foreach (var t in asm.GetTypes().Where(t => t.IsClass && !t.IsAbstract && t.IsPublic && typeof(Indicator).IsAssignableFrom(t) && only.Contains(t.Name)).OrderBy(t => t.FullName))
            {
                if (!seen.Add(t.Name) || _excl.Contains(t.Name)) continue;
                var c = t.GetConstructor(Type.EmptyTypes); if (c == null) continue;
                try { var a = (Indicator)c.Invoke(null); var m = (Indicator)c.Invoke(null); Add(a); _auto.Add(a); _man.Add(m); _names.Add(t.Name); } catch { }
            }
        _dead = new bool[_man.Count];
    }

    private static double Corr(double[] x, double[] y, int a, int b)
    {
        int n = b - a; double mx = 0, my = 0; for (int i = a; i < b; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n; double sxy = 0, sxx = 0, syy = 0;
        for (int i = a; i < b; i++) { double u = x[i] - mx, v = y[i] - my; sxy += u * v; sxx += u * u; syy += v * v; }
        return sxx > 0 && syy > 0 ? sxy / Math.Sqrt(sxx * syy) : 0;
    }
    private static List<double[]> Read(Indicator ind, int n)
    {
        var res = new List<double[]>();
        foreach (var ds in ind.DataSeries)
        {
            var v = ds as ValueDataSeries; if (v == null) continue; var x = new double[n]; int nz = 0; double mn = double.MaxValue, mx = double.MinValue;
            try { for (int i = 0; i < n; i++) { x[i] = (double)v[i]; if (x[i] != 0) nz++; if (x[i] < mn) mn = x[i]; if (x[i] > mx) mx = x[i]; } } catch { res.Add(null); continue; }
            res.Add(nz >= n * 0.05 && mx > mn ? x : null);
        }
        return res;
    }
    // total %, cagr %, maxdd %, ratio, changes per year, average exposure %
    private static double[] Sim(double[] p, double[] open, DateTime[] time, int a, int b, int n, double cost)
    {
        double eq = 1, peak = 1, mdd = 0, prev = 0, act = 0; int ch = 0;
        for (int t = a; t < b && t + 2 < n; t++) { double x = p[t]; if (x != prev) { eq *= 1 - cost * Math.Abs(x - prev); ch++; prev = x; } eq *= 1 + x * (open[t + 2] / open[t + 1] - 1); act += x; if (eq > peak) peak = eq; double dd = eq / peak - 1; if (dd < mdd) mdd = dd; }
        double yrs = (time[b - 1] - time[a]).TotalDays / 365.25, cagr = eq > 0 ? Math.Pow(eq, 1 / yrs) - 1 : -1;
        return new[] { (eq - 1) * 100, cagr * 100, mdd * 100, mdd < 0 ? cagr / -mdd : (cagr > 0 ? 99 : 0), ch / yrs, 100.0 * act / (b - a) };
    }
    private static string Fmt(double[] r, double[] h) { return "R " + r[0].ToString("0") + "/" + r[2].ToString("0") + "/" + r[3].ToString("0.00") + "/" + r[4].ToString("0") + "/" + r[5].ToString("0") + " H " + h[0].ToString("0.0") + "/" + h[2].ToString("0.0") + "/" + h[4].ToString("0"); }

    protected override void OnCalculate(int bar, decimal value)
    {
        _out[bar] = 0;
        decimal cl = GetCandle(bar).Close;
        for (int k = 0; k < _man.Count; k++) { if (_dead[k]) continue; try { _man[k].Calculate(bar, cl); } catch { _dead[k] = true; } }
        if (bar != CurrentBar - 1 || CurrentBar < 1500) return;
        int n = CurrentBar - 1; const double cost = 0.0015;
        var open = new double[n]; var close = new double[n]; var high = new double[n]; var low = new double[n]; var time = new DateTime[n];
        for (int i = 0; i < n; i++) { var c = GetCandle(i); open[i] = (double)c.Open; close[i] = (double)c.Close; high[i] = (double)c.High; low[i] = (double)c.Low; time[i] = c.Time; }
        int start = 300, end = n - 32, cut = start + (int)((end - start) * 0.7);
        var hold = new double[n]; for (int i = 0; i < n; i++) hold[i] = 1;
        int nE = n > 5000 ? 120 : 20, nX = n > 5000 ? 60 : 10; var don = new double[n]; bool inn = false;
        for (int i = 0; i < n; i++)
        {
            if (i >= nE) { double hh = double.MinValue, ll = double.MaxValue; for (int j = i - nE; j < i; j++) if (high[j] > hh) hh = high[j]; for (int j = i - nX; j < i; j++) if (low[j] < ll) ll = low[j]; if (!inn && close[i] > hh) inn = true; else if (inn && close[i] < ll) inn = false; }
            don[i] = inn ? 1 : 0;
        }
        double[] hR = Sim(hold, open, time, start, cut, n, cost), hH = Sim(hold, open, time, cut, end, n, cost), dR = Sim(don, open, time, start, cut, n, cost), dH = Sim(don, open, time, cut, end, n, cost);

        var poss = new List<double[]>(); var fname = new List<string>(); var rs = new List<double[]>(); var hs = new List<double[]>(); var isCand = new List<bool>(); var how = new StringBuilder(); int empty = 0;
        for (int k = 0; k < _auto.Count; k++)
        {
            List<double[]> man = _dead[k] ? null : Read(_man[k], n), aut = Read(_auto[k], n);
            bool useMan = man != null && man.Any(a => a != null); var src = useMan ? man : aut; how.Append(_names[k]).Append(useMan ? ":m " : (aut.Any(a => a != null) ? ":a " : ":- "));
            for (int si = 0; si < src.Count; si++)
            {
                var x = src[si]; if (x == null || _excl.Contains(_names[k] + "." + (si + 1))) { empty++; continue; }
                double dev = 0; int devN = 0; for (int i = 0; i < n; i++) if (x[i] != 0 && close[i] > 0) { dev += Math.Abs(x[i] - close[i]) / close[i]; devN++; }
                bool overlay = devN > 0 && dev / devN < 0.3; var p = new double[n]; double s1 = 0; int ones = 0;
                for (int i = 0; i < n; i++)
                {
                    if (overlay) p[i] = x[i] != 0 && close[i] > x[i] ? 1 : 0;
                    else { s1 += x[i]; if (i >= 200) s1 -= x[i - 200]; p[i] = i >= 199 && x[i] > s1 / 200 ? 1 : 0; }
                    if (i >= start && i < cut && p[i] > 0) ones++;
                }
                if (ones == 0 || ones == cut - start) { empty++; continue; }
                double[] r = Sim(p, open, time, start, cut, n, cost), h = Sim(p, open, time, cut, end, n, cost);
                bool cand = r[4] <= 52 && r[5] >= 20 && r[5] <= 90 && r[0] > 0 && r[3] > hR[3] && r[3] > dR[3];
                poss.Add(p); fname.Add(_names[k] + "." + (si + 1) + (overlay ? "~" : "")); rs.Add(r); hs.Add(h); isCand.Add(cand);
            }
        }
        int tested = poss.Count; var sb = new StringBuilder();
        sb.Append(_final ? "TFINAL" : "TLIST").Append(" | ").Append(how).Append("| BARS ").Append(n).Append(" research ").Append(time[start].ToString("yyyy-MM-dd")).Append("..").Append(time[cut].ToString("yyyy-MM-dd")).Append(" holdout..").Append(time[end].ToString("yyyy-MM-dd")).Append(" | donchian ").Append(nE).Append("/").Append(nX).Append(" | series ").Append(tested).Append(" empty ").Append(empty).Append("\n");
        sb.Append("fmt: R total%/maxdd%/ratio/changes per year/time in market%  H total%/maxdd%/changes per year\n");
        sb.Append("HOLD ").Append(Fmt(hR, hH)).Append("\nDON ").Append(Fmt(dR, dH)).Append("\n");
        if (!_final) for (int i = 0; i < tested; i++) sb.Append(fname[i]).Append(' ').Append(Fmt(rs[i], hs[i])).Append(isCand[i] ? "*" : "").Append("\n");
        else
        {
            var cand = Enumerable.Range(0, tested).Where(i => isCand[i]).OrderByDescending(i => rs[i][3]).ToList(); var kept = new List<int>();
            sb.Append("CAND: "); foreach (var i in cand) sb.Append(fname[i]).Append(' ').Append(rs[i][3].ToString("0.0000")).Append("; "); sb.Append("\n");
            foreach (var i in cand) { if (kept.Count >= 8) break; bool dup = false; foreach (var j in kept) if (Math.Abs(Corr(poss[i], poss[j], start, cut)) >= 0.7) { dup = true; break; } if (!dup) kept.Add(i); }
            sb.Append("KEPT ").Append(kept.Count).Append(" of ").Append(cand.Count).Append(": "); foreach (var i in kept) sb.Append(fname[i]).Append(' ').Append(Fmt(rs[i], hs[i])).Append("; "); sb.Append("\n");
            if (kept.Count > 0)
            {
                var e = new double[n]; for (int i = 0; i < n; i++) { double a = 0; foreach (var j in kept) a += poss[j][i]; e[i] = a / kept.Count; }
                double[] cR = Sim(e, open, time, start, cut, n, cost), cH = Sim(e, open, time, cut, end, n, cost);
                sb.Append("COMPOSITE ").Append(Fmt(cR, cH)).Append(" | holdout cagr ").Append(cH[1].ToString("0.0")).Append(" ratio ").Append(cH[3].ToString("0.00")).Append(" exposure ").Append(cH[5].ToString("0")).Append("% | now ").Append(e[n - 1].ToString("0.00")).Append("\n");
                sb.Append("PASS beats_hold ").Append(cH[0] > hH[0]).Append(" beats_don ").Append(cH[0] > dH[0]).Append(" dd_not_deeper_than_don ").Append(cH[2] >= dH[2]).Append("\n");
            }
        }
        _out[bar] = tested;
        AddText("scan", sb.ToString(), true, bar, GetCandle(bar).High, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left);
    }
}
