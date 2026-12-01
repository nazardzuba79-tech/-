using System;
using System.Collections.Generic;
using ATAS.Indicators;

// CSI: перевірка з PREREGISTRATION_ORDERFLOW.md. Рахує все на барах графіка (4 години) і віддає лише підсумкові числа.
// Числа лежать в одному ряді "out": останні 80 барів, від старішого до новішого, це поля у порядку,
// описаному в analysis/orderflow_decode.js. Нічого не малює для торгівлі і нікуди нічого не надсилає.
public class CsiOrderFlowTest : Indicator
{
    private readonly ValueDataSeries _out = new ValueDataSeries("out", "out");
    private const double Cost = 0.0015;
    private const int Win = 42;
    private const int From = 300;

    public CsiOrderFlowTest() : base(true)
    {
        Panel = IndicatorDataProvider.NewPanel;
        DataSeries[0] = _out;
    }

    private static int[] Donchian(double[] hi, double[] lo, double[] cl, int n, int nIn, int nOut)
    {
        var pos = new int[n]; int on = 0;
        for (int i = 0; i < n; i++)
        {
            if (i >= nIn)
            {
                double hh = double.MinValue, ll = double.MaxValue;
                for (int k = i - nIn; k < i; k++) if (hi[k] > hh) hh = hi[k];
                for (int k = i - nOut; k < i; k++) if (lo[k] < ll) ll = lo[k];
                if (on == 0 && cl[i] > hh) on = 1; else if (on == 1 && cl[i] < ll) on = 0;
            }
            pos[i] = on;
        }
        return pos;
    }

    private static int[] Supertrend(double[] hi, double[] lo, double[] cl, int n, int len, double mult)
    {
        var pos = new int[n]; double atr = 0, sum = 0, fu = 0, fl = 0; bool init = false, up = false;
        for (int i = 0; i < n; i++)
        {
            double tr = i == 0 ? hi[i] - lo[i] : Math.Max(hi[i] - lo[i], Math.Max(Math.Abs(hi[i] - cl[i - 1]), Math.Abs(lo[i] - cl[i - 1])));
            if (i < len) { sum += tr; if (i == len - 1) atr = sum / len; else continue; }
            else atr = (atr * (len - 1) + tr) / len;
            double mid = (hi[i] + lo[i]) / 2, bu = mid + mult * atr, bl = mid - mult * atr;
            if (!init) { fu = bu; fl = bl; up = false; init = true; }
            else
            {
                double nfu = (bu < fu || cl[i - 1] > fu) ? bu : fu;
                double nfl = (bl > fl || cl[i - 1] < fl) ? bl : fl;
                up = up ? !(cl[i] < nfl) : cl[i] > nfu;
                fu = nfu; fl = nfl;
            }
            pos[i] = up ? 1 : 0;
        }
        return pos;
    }

    // returns: cagr, mdd, ratio, changesPerYear, avgExposure
    private static double[] Stats(double[] exp, double[] open, DateTime[] time, int from, int to, int n)
    {
        double eq = 1, peak = 1, mdd = 0, prev = 0, sumE = 0; int changes = 0, bars = 0, last = from;
        for (int t = from; t <= to && t + 2 < n; t++)
        {
            double e = exp[t];
            if (Math.Abs(e - prev) > 1e-12) { eq *= 1 - Cost * Math.Abs(e - prev); changes++; prev = e; }
            eq *= 1 + e * (open[t + 2] / open[t + 1] - 1); sumE += e; bars++; last = t;
            if (eq > peak) peak = eq; double dd = eq / peak - 1; if (dd < mdd) mdd = dd;
        }
        eq *= 1 - Cost * prev;
        double yrs = (time[last] - time[from]).TotalDays / 365.25 + (1.0 / 6) / 365.25;
        double cagr = Math.Pow(eq, 1 / yrs) - 1;
        return new[] { cagr * 100, mdd * 100, mdd < 0 ? cagr / -mdd : 0, changes / yrs, bars > 0 ? 100 * sumE / bars : 0 };
    }

    protected override void OnCalculate(int bar, decimal value)
    {
        _out[bar] = 0;
        if (bar != CurrentBar - 1 || CurrentBar < 1000) return;
        int n = CurrentBar - 1; // closed bars only
        var o = new double[n]; var h = new double[n]; var l = new double[n]; var c = new double[n];
        var dl = new double[n]; var oi = new double[n]; var tm = new DateTime[n];
        for (int i = 0; i < n; i++)
        {
            var k = GetCandle(i);
            o[i] = (double)k.Open; h[i] = (double)k.High; l[i] = (double)k.Low; c[i] = (double)k.Close;
            dl[i] = (double)k.Delta; oi[i] = (double)k.OI; tm[i] = k.Time;
        }
        // daily bars (UTC days) from the 4h bars, starting from the first 00:00 bar
        var dH = new List<double>(); var dL = new List<double>(); var dC = new List<double>(); var dayOf = new int[n]; bool started = false;
        for (int i = 0; i < n; i++)
        {
            if (tm[i].Hour == 0) { started = true; dH.Add(h[i]); dL.Add(l[i]); dC.Add(c[i]); }
            else if (started) { int j = dH.Count - 1; dH[j] = Math.Max(dH[j], h[i]); dL[j] = Math.Min(dL[j], l[i]); dC[j] = c[i]; }
            dayOf[i] = started ? dH.Count - 1 : -1;
        }
        var dPos = Donchian(dH.ToArray(), dL.ToArray(), dC.ToArray(), dH.Count, 20, 10);
        var st = Supertrend(h, l, c, n, 10, 3); var d4 = Donchian(h, l, c, n, 55, 20);
        var hold = new double[n]; var e3 = new double[n]; var v1 = new double[n]; var v2 = new double[n]; var v3 = new double[n]; var v4 = new double[n]; var v5 = new double[n];
        int e3Changes = 0, prevSum = 0, dUpBars = 0, oiUpBars = 0, zeroOi = 0; double roll = 0;
        for (int i = 0; i < n; i++)
        {
            int kd = tm[i].Hour == 20 ? dayOf[i] : dayOf[i] - 1; int c1 = kd >= 0 ? dPos[kd] : 0;
            int s = c1 + st[i] + d4[i]; if (s != prevSum) { e3Changes++; prevSum = s; }
            roll += dl[i]; if (i >= Win) roll -= dl[i - Win];
            bool dUp = i >= Win - 1 && roll > 0; bool oiUp = i >= Win && oi[i] > oi[i - Win];
            if (oi[i] <= 0) zeroOi++;
            if (i >= From) { if (dUp) dUpBars++; if (oiUp) oiUpBars++; }
            hold[i] = 1; e3[i] = s / 3.0; v1[i] = dUp ? e3[i] : 0; v2[i] = oiUp ? e3[i] : 0;
            v3[i] = (s + (dUp ? 1 : 0)) / 4.0; v4[i] = (s + (oiUp ? 1 : 0)) / 4.0; v5[i] = dUp && oiUp ? 1 : 0;
        }
        int lastT = n - 3, mid = From + (lastT - From) / 2;
        var res = new List<double>();
        foreach (var e in new[] { hold, e3, v1, v2, v3, v4, v5 })
        {
            var a = Stats(e, o, tm, From, n - 1, n); var b = Stats(e, o, tm, From, mid, n); var d = Stats(e, o, tm, mid + 1, n - 1, n);
            res.AddRange(new[] { a[0], a[1], a[2], a[3], a[4], b[0], b[1], b[2], d[0], d[1], d[2] }); // 11 per variant
        }
        res.AddRange(new double[] { n, e3Changes, dUpBars, oiUpBars, zeroOi, mid, 20261201 });
        // write the numbers into the last bars, oldest first, ending at the last bar
        int cnt = res.Count; // 7*11 + 7 = 84
        for (int j = 0; j < cnt; j++) { int b2 = bar - (cnt - 1) + j; if (b2 >= 0) _out[b2] = (decimal)Math.Round(res[j], 4); }
    }
}
