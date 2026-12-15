using System;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using ATAS.Indicators;
using ATAS.Indicators.Drawing;
using ATAS.Indicators.Technical;

// Збережено в ATAS як скрипт «CSI Зведений (ATAS)», id ec0db237-e5a0-4d10-a4bc-52cef24738b7 (вид CSharp).
// CSI Зведений (ATAS). Показник стану, НЕ сигнал купити чи продати.
// Зібраний з восьми вбудованих індикаторів ATAS, які в переборі всіх індикаторів (PREREGISTRATION_ATAS_SCAN.md,
// RESULTS_ATAS_SCAN_UA.md) мали найсильніший стабільний зв'язок з рухом ціни на наступні бари і не дублюють один одного.
// Кожен береться як відхилення від власної норми за 200 барів, зі знаком свого зв'язку; показник це їхнє середнє.
// Вище верхньої межі: у минулому після цього ціна частіше трохи росла. Нижче нижньої: частіше трохи падала.
// Перевірка на відкладеній частині історії: стратегія на цьому показнику після комісії збиткова на обох таймфреймах,
// тому написів «купити / продати» тут немає і не буде. Набір для 1 години і набір для 4 годин різні.
public class CsiAtasComposite : Indicator
{
    private class Feat { public Indicator Ind; public bool Manual; public int Series; public bool Overlay; public int Sign; public ValueDataSeries V; public List<double> F = new List<double>(); }
    private readonly ValueDataSeries _s = new ValueDataSeries("S", "Зведений показник");
    private readonly ValueDataSeries _up = new ValueDataSeries("Up", "Верхня межа");
    private readonly ValueDataSeries _dn = new ValueDataSeries("Dn", "Нижня межа");
    private readonly List<Feat> _h1 = new List<Feat>(), _h4 = new List<Feat>();
    private int _set; private bool _check, _is4h;

    [Display(Name = "Набір ознак: 0 сам за таймфреймом, 1 для 1 години, 4 для 4 годин")]
    public int FeatureSet { get { return _set; } set { _set = value; RecalculateValues(); } }

    [Display(Name = "Показати числа перевірки на останньому барі")]
    public bool Check { get { return _check; } set { _check = value; RecalculateValues(); } }

    public CsiAtasComposite() : base(true)
    {
        Panel = IndicatorDataProvider.NewPanel; DataSeries[0] = _s; DataSeries.Add(_up); DataSeries.Add(_dn);
        // набір для 1 години (відбір на горизонті 4 бари)
        AddF(_h1, new StdDevBands(), true, 1, true, -1); AddF(_h1, new CotHigh(), false, 1, false, -1); AddF(_h1, new SqueezeMomentum(), false, 1, false, -1); AddF(_h1, new ChaikinOscillator(), false, 1, false, -1);
        AddF(_h1, new BlockMA(), false, 1, true, -1); AddF(_h1, new ParabolicSAR(), false, 1, true, -1); AddF(_h1, new HVR(), false, 1, false, 1); AddF(_h1, new WAD(), false, 1, false, -1);
        // набір для 4 годин (відбір на горизонті 6 барів)
        AddF(_h4, new ATRN(), false, 1, false, 1); AddF(_h4, new SyntheticVix(), false, 1, false, 1); AddF(_h4, new StdErrBands(), true, 1, true, -1); AddF(_h4, new BollingerBands(), true, 2, true, -1);
        AddF(_h4, new HVR(), false, 1, false, 1); AddF(_h4, new WoodiesCCI(), false, 7, false, -1); AddF(_h4, new SPVO(), false, 1, false, 1); AddF(_h4, new GreatestSwing(), false, 1, true, -1);
    }

    private void AddF(List<Feat> set, Indicator ind, bool manual, int series, bool overlay, int sign)
    {
        if (!manual) Add(ind);
        var f = new Feat { Ind = ind, Manual = manual, Series = series, Overlay = overlay, Sign = sign }; int k = 0;
        foreach (var ds in ind.DataSeries) { var v = ds as ValueDataSeries; if (v == null) continue; k++; if (k == series) f.V = v; }
        set.Add(f);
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

    private double Score(List<Feat> set, int bar, decimal closeDec)
    {
        double close = (double)closeDec, sum = 0;
        foreach (var f in set)
        {
            if (f.Manual) { try { f.Ind.Calculate(bar, closeDec); } catch { } }
            double x = 0; try { if (f.V != null) x = (double)f.V[bar]; } catch { }
            double v = f.Overlay ? (x != 0 && close > 0 ? (close - x) / close : 0) : x;
            while (f.F.Count <= bar) f.F.Add(0); f.F[bar] = v;
            if (bar < 199) continue;
            double s1 = 0, s2 = 0; for (int i = bar - 199; i <= bar; i++) { s1 += f.F[i]; s2 += f.F[i] * f.F[i]; }
            double m = s1 / 200, sd = Math.Sqrt(Math.Max(0, s2 / 200 - m * m)), z = sd > 1e-12 * (Math.Abs(m) + 1) ? (v - m) / sd : 0;
            if (z > 6) z = 6; if (z < -6) z = -6; sum += f.Sign * z;
        }
        return sum / set.Count;
    }

    protected override void OnCalculate(int bar, decimal value)
    {
        var c = GetCandle(bar);
        if (bar == 0) _is4h = _set == 4;
        if (bar == 1 && _set == 0) _is4h = (c.Time - GetCandle(0).Time).TotalMinutes >= 180;
        double s1h = Score(_h1, bar, c.Close), s4h = Score(_h4, bar, c.Close), s = _is4h ? s4h : s1h;
        _s[bar] = (decimal)s; _up[bar] = _is4h ? 0.50m : 0.477m; _dn[bar] = _is4h ? -0.55m : -0.454m;
        if (!_check || bar != CurrentBar - 1 || CurrentBar < 3000) return;
        int n = CurrentBar - 1, hz = _is4h ? 6 : 4; var S = new double[n]; var open = new double[n];
        for (int i = 0; i < n; i++) { S[i] = (double)_s[i]; open[i] = (double)GetCandle(i).Open; }
        var y = new double[n]; for (int i = 0; i + 1 + hz < n; i++) y[i] = Math.Log(open[i + 1 + hz] / open[i + 1]);
        int start = 300, end = n - 32, cut = start + (int)((end - start) * 0.7);
        string txt = "CHECK set " + (_is4h ? "4H" : "1H") + " bars " + n + " S IC research " + Corr(Ranks(S, start, cut), Ranks(y, start, cut)).ToString("0.000") + " holdout " + Corr(Ranks(S, cut, end), Ranks(y, cut, end)).ToString("0.000") + " last " + s.ToString("0.000");
        AddText("csi_check", txt, true, bar, (decimal)s, System.Drawing.Color.White, System.Drawing.Color.Transparent, 8, DrawingText.TextAlign.Left);
    }
}
