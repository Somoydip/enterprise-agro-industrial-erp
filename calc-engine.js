// Enterprise Agro-Industrial ERP: calculation engine
// Integer kg and integer paise throughout. Pure functions, independently testable.
(function (global) {
  'use strict';
  function assertInt(v, name) { if (!Number.isInteger(v)) throw new Error(name + ' must be an integer'); }
  function netWeightKg(grossKg, tareKg) {
    assertInt(grossKg, 'grossKg'); assertInt(tareKg, 'tareKg');
    if (grossKg < 0 || tareKg < 0) throw new Error('weights cannot be negative');
    if (tareKg > grossKg) throw new Error('tare cannot exceed gross');
    return grossKg - tareKg;
  }
  // Bag tare ceiling: PP 55g, Jute 580g (report 6.2)
  function bagTareKg(ppBags, juteBags) {
    assertInt(ppBags, 'ppBags'); assertInt(juteBags, 'juteBags');
    if (ppBags < 0 || juteBags < 0) throw new Error('bag counts cannot be negative');
    return Math.ceil((ppBags * 55) / 1000) + Math.ceil((juteBags * 580) / 1000);
  }
  // Stepped moisture deduction (report 6.2). moistureTenths: 175 = 17.5%
  function moistureDeductionKg(netKg, moistureTenths) {
    assertInt(netKg, 'netKg'); assertInt(moistureTenths, 'moistureTenths');
    if (netKg < 0) throw new Error('netKg cannot be negative');
    if (moistureTenths <= 170) return 0;
    var excessTenths, rateNumerator; // deduction = net * pct / 100, integer math, half-up
    if (moistureTenths <= 190) {
      excessTenths = moistureTenths - 170; // tenths of a percent point
      // pct = excessTenths/10 * 1.25 ; deduction = net * excessTenths * 125 / 100000
      return Math.floor((netKg * excessTenths * 125 + 50000) / 100000);
    }
    excessTenths = moistureTenths - 190;
    // base 2.5% + excess*1.75% ; deduction = net*(250000 + excessTenths*1750)/10000000... use common denom
    // net * (2.5 + (excessTenths/10)*1.75)/100 = net*(250 + excessTenths*17.5)/10000 = net*(500+excessTenths*35)/20000
    return Math.floor((netKg * (500 + excessTenths * 35) + 10000) / 20000);
  }
  function creditedPaddyKg(grossKg, tareKg, ppBags, juteBags, moistureTenths) {
    var net = netWeightKg(grossKg, tareKg);
    var afterBags = net - bagTareKg(ppBags, juteBags);
    if (afterBags < 0) throw new Error('bag tare exceeds net weight');
    var cut = moistureDeductionKg(afterBags, moistureTenths);
    return { netKg: net, bagTareKg: bagTareKg(ppBags, juteBags), moistureCutKg: cut, creditedKg: afterBags - cut };
  }
  // 68.00% CMR outturn, byproducts (report ch6/9): broken 3%, husk 20%, bran 6%, loss remainder
  function millingOutturn(paddyKg) {
    assertInt(paddyKg, 'paddyKg'); if (paddyKg < 0) throw new Error('paddyKg cannot be negative');
    var rice = Math.round(paddyKg * 68 / 100);
    var broken = Math.round(paddyKg * 3 / 100);
    var husk = Math.round(paddyKg * 20 / 100);
    var bran = Math.round(paddyKg * 6 / 100);
    return { riceKg: rice, brokenKg: broken, huskKg: husk, branKg: bran, lossKg: paddyKg - rice - broken - husk - bran };
  }
  // Tare drift guardrail: >100kg from rolling mean (F03)
  function tareDrift(currentTareKg, historyKg) {
    assertInt(currentTareKg, 'currentTareKg');
    if (!historyKg || !historyKg.length) return { meanKg: null, driftKg: 0, alert: false };
    var sum = historyKg.reduce(function (a, b) { return a + b; }, 0);
    var mean = Math.round(sum / historyKg.length);
    var drift = currentTareKg - mean;
    return { meanKg: mean, driftKg: drift, alert: Math.abs(drift) > 100 };
  }
  // Transporter settlement, TDS 194C: 1% individual, 2% corporate (report 6.3), integer paise, half-up
  function transporterVoucher(grossFreightPaise, entityType, advancesPaise, shortageDebitPaise) {
    assertInt(grossFreightPaise, 'grossFreightPaise'); assertInt(advancesPaise, 'advancesPaise'); assertInt(shortageDebitPaise, 'shortageDebitPaise');
    var rate = entityType === 'corporate' ? 2 : 1;
    var tds = Math.floor((grossFreightPaise * rate + 50) / 100);
    var net = Math.max(0, grossFreightPaise - tds - advancesPaise - shortageDebitPaise);
    return { tdsRatePercent: rate, tdsPaise: tds, advancesPaise: advancesPaise, shortageDebitPaise: shortageDebitPaise, netPayablePaise: net };
  }
  function halfUpPaise(fractionalPaiseTimes100) { // input: paise*100 integer
    assertInt(fractionalPaiseTimes100, 'value');
    return Math.floor((fractionalPaiseTimes100 + 50) / 100);
  }
  // Pure FAQ quality limits (report): moisture 14, broken 25, damaged 3, chalky 5, inorganic FM 0.5, FRK 0
  var FAQ = { moistureMaxTenths: 140, brokenMaxTenths: 250, damagedMaxTenths: 30, chalkyMaxTenths: 50, inorganicMaxHundredths: 50, outturnPercent: 68, frkPercent: 0 };
  function qualityCheck(q) {
    var fails = [];
    if (q.moistureTenths > FAQ.moistureMaxTenths) fails.push('Moisture above 14.0%');
    if (q.brokenTenths > FAQ.brokenMaxTenths) fails.push('Broken grains above 25.0%');
    if (q.damagedTenths > FAQ.damagedMaxTenths) fails.push('Damaged/discoloured above 3.0%');
    if (q.chalkyTenths > FAQ.chalkyMaxTenths) fails.push('Chalky grains above 5.0%');
    if (q.inorganicHundredths > FAQ.inorganicMaxHundredths) fails.push('Inorganic foreign matter above 0.50%');
    return { pass: fails.length === 0, failures: fails };
  }
  // Statutory Register I invariants: D-K=N and E-L=N (F29)
  function registerInvariant(row) {
    var n1 = row.D - row.K, n2 = row.E - row.L;
    return { ok: n1 === row.N && n2 === row.N, expectedN: n1, expectedN2: n2 };
  }
  function assertRegisterRow(row) {
    var r = registerInvariant(row);
    if (!r.ok) throw new Error('Statutory invariant violated: D-K=' + r.expectedN + ', E-L=' + r.expectedN2 + ', N=' + row.N);
    return true;
  }
  // Standard CMR lot
  var CMR_LOT = { kg: 29000, bags: 580, kgPerBag: 50 };
  function cmrLots(riceKg) { assertInt(riceKg, 'riceKg'); return { fullLots: Math.floor(riceKg / CMR_LOT.kg), remainderKg: riceKg % CMR_LOT.kg }; }
  // Release order burndown
  function burndown(allottedKg, liftedKg) {
    assertInt(allottedKg, 'allottedKg'); assertInt(liftedKg, 'liftedKg');
    if (liftedKg > allottedKg) throw new Error('lifted exceeds allotted');
    return { remainingKg: allottedKg - liftedKg, percentLifted: allottedKg ? Math.round(liftedKg * 1000 / allottedKg) / 10 : 0 };
  }
  // Shortage on AC reconciliation
  function shortageKg(dispatchedKg, acceptedKg) { assertInt(dispatchedKg,'d'); assertInt(acceptedKg,'a'); return dispatchedKg - acceptedKg; }
  // Flyash bricks: 3000/hr (F40)
  function bricksProduced(hoursTenths) { return Math.round(3000 * hoursTenths / 10); }
  var api = { netWeightKg: netWeightKg, bagTareKg: bagTareKg, moistureDeductionKg: moistureDeductionKg, creditedPaddyKg: creditedPaddyKg, millingOutturn: millingOutturn, tareDrift: tareDrift, transporterVoucher: transporterVoucher, halfUpPaise: halfUpPaise, FAQ: FAQ, qualityCheck: qualityCheck, registerInvariant: registerInvariant, assertRegisterRow: assertRegisterRow, CMR_LOT: CMR_LOT, cmrLots: cmrLots, burndown: burndown, shortageKg: shortageKg, bricksProduced: bricksProduced };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.CalcEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
