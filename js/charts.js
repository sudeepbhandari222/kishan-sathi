/* ============================================================================
   Kishan Sathi (किसान साथी) — js/charts.js
   100% offline Canvas line/area chart for 7-day sample market price trends.
   No external chart libraries or CDN requests. Always paired with an HTML table.
   ============================================================================ */

(function () {
  'use strict';

  window.KishanSathi = window.KishanSathi || {};

  function renderPriceChart(canvas, seriesInfo) {
    if (!canvas || !canvas.getContext || !seriesInfo || !seriesInfo.history) return;

    var history = seriesInfo.history;
    if (history.length === 0) return;

    // Clear inline width first so shrinking viewports never lock the parent grid width
    canvas.style.width = '100%';
    canvas.style.height = 'auto';

    var parent = canvas.parentElement;
    var parentWidth = parent ? parent.getBoundingClientRect().width : 640;
    var cssWidth = Math.max(220, Math.floor(parentWidth || 640));
    var cssHeight = cssWidth < 460 ? 220 : 268;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = '100%';
    canvas.style.height = cssHeight + 'px';

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    // Palette tokens matching style.css
    var isFalling = seriesInfo.trend === 'down';
    var lineColor = isFalling ? '#B91C1C' : '#166534';
    var fillTop = isFalling ? 'rgba(185, 28, 28, 0.16)' : 'rgba(74, 140, 42, 0.22)';
    var fillBottom = isFalling ? 'rgba(185, 28, 28, 0.01)' : 'rgba(74, 140, 42, 0.02)';
    var gridColor = '#DFE7D9';
    var labelColor = '#78350F'; // Soil brown axis labels
    var textDark = '#202B23';
    var avgBlue = '#2563EB'; // Sparing blue accent for 7-day average line
    var goldRing = '#D1A24E'; // Harvest gold ring on latest point

    var padLeft = cssWidth < 460 ? 44 : 56;
    var padRight = 24;
    var padTop = 32;
    var padBottom = 42;

    var plotW = cssWidth - padLeft - padRight;
    var plotH = cssHeight - padTop - padBottom;

    var values = history.map(function (pt) { return Number(pt.priceNprPerKg); });
    var minVal = Math.min.apply(null, values);
    var maxVal = Math.max.apply(null, values);
    var span = maxVal - minVal;
    var padding = span < 4 ? 4 : Math.ceil(span * 0.28);
    var yMin = Math.max(0, Math.floor(minVal - padding));
    var yMax = Math.ceil(maxVal + padding);
    if (yMax <= yMin) yMax = yMin + 10;

    function getX(index) {
      if (history.length === 1) return padLeft + plotW / 2;
      return padLeft + (index / (history.length - 1)) * plotW;
    }

    function getY(val) {
      var ratio = (val - yMin) / (yMax - yMin);
      return padTop + plotH - ratio * plotH;
    }

    // Horizontal gridlines + Y-axis labels
    var steps = 4;
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (var s = 0; s <= steps; s++) {
      var yVal = yMin + ((yMax - yMin) * s) / steps;
      var yPos = getY(yVal);
      ctx.strokeStyle = gridColor;
      ctx.lineWidth = 1;
      ctx.setLineDash(s === 0 ? [] : [4, 4]);
      ctx.beginPath();
      ctx.moveTo(padLeft, yPos);
      ctx.lineTo(cssWidth - padRight, yPos);
      ctx.stroke();

      ctx.fillStyle = labelColor;
      ctx.fillText(Math.round(yVal), padLeft - 10, yPos);
    }
    ctx.setLineDash([]);

    // Small Y-axis unit tag
    ctx.textAlign = 'left';
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = labelColor;
    ctx.fillText('NPR / kg', 6, 14);

    // Build point coordinates
    var points = history.map(function (pt, idx) {
      return {
        x: getX(idx),
        y: getY(Number(pt.priceNprPerKg)),
        date: pt.date,
        val: Number(pt.priceNprPerKg)
      };
    });

    // Subtle sparing blue 7-day average reference line
    var avgVal = values.reduce(function (sum, v) { return sum + v; }, 0) / values.length;
    var avgY = getY(avgVal);
    ctx.save();
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.52)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(padLeft, avgY);
    ctx.lineTo(cssWidth - padRight, avgY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = avgBlue;
    ctx.fillText('Avg ' + Math.round(avgVal), cssWidth - padRight, avgY - 4);
    ctx.restore();

    // Area fill beneath line
    var gradient = ctx.createLinearGradient(0, padTop, 0, padTop + plotH);
    gradient.addColorStop(0, fillTop);
    gradient.addColorStop(1, fillBottom);

    ctx.beginPath();
    ctx.moveTo(points[0].x, padTop + plotH);
    points.forEach(function (p) { ctx.lineTo(p.x, p.y); });
    ctx.lineTo(points[points.length - 1].x, padTop + plotH);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    // Main trend line
    ctx.beginPath();
    points.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Data dots, value tags, and X-axis dates
    var showEveryDate = cssWidth >= 420 || points.length <= 5;
    points.forEach(function (p, idx) {
      var isLast = idx === points.length - 1;

      // Outer harvest gold halo on latest point
      if (isLast) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(209, 162, 78, 0.28)';
        ctx.fill();
      }

      // Outer ring + dot
      ctx.beginPath();
      ctx.arc(p.x, p.y, isLast ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = isLast ? goldRing : lineColor;
      ctx.lineWidth = isLast ? 3 : 2.5;
      ctx.stroke();

      // Value label above point
      if (showEveryDate || idx === 0 || isLast || idx % 2 === 0) {
        ctx.font = (isLast ? '700' : '600') + ' 11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = isLast ? lineColor : textDark;
        ctx.fillText(String(p.val), p.x, p.y - 10);
      }

      // Date label below axis
      if (showEveryDate || idx === 0 || isLast || idx % 2 === 0) {
        ctx.font = '11px "Segoe UI", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = labelColor;
        var label = window.KishanSathi.Store
          ? window.KishanSathi.Store.formatShortDate(p.date)
          : p.date.slice(5);
        ctx.fillText(label, p.x, padTop + plotH + 10);
      }
    });
  }

  window.KishanSathi.Charts = {
    renderPriceChart: renderPriceChart
  };
})();
