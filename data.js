// Seed demonstration data. Clearly demo data, resettable from Employee Admin.
window.SEED = function () {
  return {
    version: 1,
    mills: [
      { code: 'M220101', name: 'Head Mill, Rairangpur', paddyKg: 2427400, riceKg: 412300, capacityQDay: 1500 },
      { code: 'M220102', name: 'Satellite Mill, Betnoti', paddyKg: 1186500, riceKg: 196800, capacityQDay: 900 }
    ],
    users: [
      { id: 'u1', name: 'Somoydip Chakraborty', role: 'OWNER', pin: '1001', mill: 'ALL' },
      { id: 'u2', name: 'Rajesh Mohanty', role: 'MILL_MANAGER', pin: '1002', mill: 'M220101' },
      { id: 'u3', name: 'Tapan Kumar', role: 'WEIGHBRIDGE_OPERATOR', pin: '1003', mill: 'M220101' },
      { id: 'u4', name: 'Bikash Mahapatra', role: 'FIELD_OPERATOR', pin: '1004', mill: 'M220101' },
      { id: 'u5', name: 'Sunil Rout', role: 'MILLER', pin: '1005', mill: 'M220101' },
      { id: 'u6', name: 'Debendra Nayak', role: 'QUALITY_INSPECTOR', pin: '1006', mill: 'M220101' },
      { id: 'u7', name: 'Manoj Sahoo', role: 'ACCOUNTANT', pin: '1007', mill: 'ALL' },
      { id: 'u8', name: 'Lohar Transport', role: 'TRANSPORTER', pin: '1008', mill: 'ALL' }
    ],
    societies: [
      { id: 's1', name: 'BADADUNDU LAMPCS', type: 'LAMPCS', mandi: 'Baisinga', district: 'Mayurbhanj' },
      { id: 's2', name: 'Rairangpur PACS', type: 'PACS', mandi: 'Rairangpur', district: 'Mayurbhanj' },
      { id: 's3', name: 'Betnoti LAMPCS', type: 'LAMPCS', mandi: 'Betnoti', district: 'Mayurbhanj' },
      { id: 's4', name: 'Kusumi PACS', type: 'PACS', mandi: 'Kusumi', district: 'Mayurbhanj' }
    ],
    farmers: [
      { id: 'f1', name: 'Bikash Mahapatra', token: 'TK-8821', society: 'BADADUNDU LAMPCS', village: 'Badadundu' },
      { id: 'f2', name: 'Suresh Hansda', token: 'TK-8822', society: 'Rairangpur PACS', village: 'Jamda' },
      { id: 'f3', name: 'Anita Soren', token: 'TK-8823', society: 'Betnoti LAMPCS', village: 'Betnoti' },
      { id: 'f4', name: 'Ramesh Tudu', token: 'TK-8824', society: 'Kusumi PACS', village: 'Kusumi' }
    ],
    trucks: [
      { plate: 'OD-11-A-4821', owner: 'Lohar Transport', tareHistory: [13480, 13510, 13495, 13520] },
      { plate: 'OD-11-B-1934', owner: 'Lohar Transport', tareHistory: [12840, 12860, 12855] },
      { plate: 'OD-05-C-7712', owner: 'Sahoo Logistics', tareHistory: [14120, 14100, 14135] },
      { plate: 'OD-11-D-3308', owner: 'Mahapatra Fleet', tareHistory: [11980, 12005, 11990] }
    ],
    weighments: [
      { id: 'RST-1042', plate: 'OD-11-A-4821', grossKg: 42800, tareKg: 13510, netKg: 29290, source: 'RS-232 (simulated)', status: 'COMPLETED', at: '2026-12-20 09:14', mill: 'M220101' },
      { id: 'RST-1043', plate: 'OD-11-B-1934', grossKg: 39100, tareKg: 12860, netKg: 26240, source: 'RS-232 (simulated)', status: 'COMPLETED', at: '2026-12-20 10:02', mill: 'M220101' },
      { id: 'RST-1044', plate: 'OD-05-C-7712', grossKg: 44250, tareKg: 14310, netKg: 29940, source: 'Manual override', status: 'ALERT: tare drift', at: '2026-12-20 11:37', mill: 'M220102' }
    ],
    procurement: [
      { uuid: 'seed-p1', farmer: 'Bikash Mahapatra', token: 'TK-8821', society: 'BADADUNDU LAMPCS', ppBags: 0, juteBags: 50, grossKg: 2529, creditedKg: 2500, moistureTenths: 165, status: 'SYNCED', at: '2026-12-20 08:40' },
      { uuid: 'seed-p2', farmer: 'Suresh Hansda', token: 'TK-8822', society: 'Rairangpur PACS', ppBags: 80, juteBags: 0, grossKg: 4020, creditedKg: 3985, moistureTenths: 178, status: 'SYNCED', at: '2026-12-20 09:25' },
      { uuid: 'seed-p3', farmer: 'Anita Soren', token: 'TK-8823', society: 'Betnoti LAMPCS', ppBags: 40, juteBags: 30, grossKg: 3545, creditedKg: 3491, moistureTenths: 172, status: 'SYNCED', at: '2026-12-20 10:11' }
    ],
    transitPasses: [
      { id: 'TP-9421', society: 'BADADUNDU LAMPCS', paddyKg: 28500, vehicle: 'OD-11-A-4821', status: 'ACCEPTED', moistureTenths: 168 },
      { id: 'TP-9422', society: 'Rairangpur PACS', paddyKg: 26240, vehicle: 'OD-11-B-1934', status: 'ACCEPTED', moistureTenths: 174 },
      { id: 'TP-9423', society: 'Betnoti LAMPCS', paddyKg: 29940, vehicle: 'OD-05-C-7712', status: 'PENDING GATE', moistureTenths: 181 },
      { id: 'TP-9424', society: 'Kusumi PACS', paddyKg: 24100, vehicle: 'OD-11-D-3308', status: 'IN TRANSIT', moistureTenths: 166 }
    ],
    releaseOrders: [
      { id: 'RO-2026-118', authority: 'CSO Mayurbhanj', allottedKg: 850000, liftedKg: 612000, season: 'KMS 2026-27', status: 'OPEN' },
      { id: 'RO-2026-119', authority: 'CSO Mayurbhanj', allottedKg: 420000, liftedKg: 420000, season: 'KMS 2026-27', status: 'CLOSED' },
      { id: 'RO-2026-121', authority: 'CSO Mayurbhanj', allottedKg: 300000, liftedKg: 88000, season: 'KMS 2026-27', status: 'OPEN' }
    ],
    milling: [
      { id: 'MB-331', date: '2026-12-19', mill: 'M220101', paddyKg: 62000, riceKg: 42160, huskKg: 12400, branKg: 3720, brokenKg: 1860, energyKwhPerQ: 8.12, status: 'COMPLETED' },
      { id: 'MB-332', date: '2026-12-20', mill: 'M220101', paddyKg: 58500, riceKg: 39780, huskKg: 11700, branKg: 3510, brokenKg: 1755, energyKwhPerQ: 8.04, status: 'COMPLETED' },
      { id: 'MB-333', date: '2026-12-20', mill: 'M220102', paddyKg: 41000, riceKg: 27880, huskKg: 8200, branKg: 2460, brokenKg: 1230, energyKwhPerQ: 8.31, status: 'PARBOILING' }
    ],
    quality: [
      { id: 'QC-778', batch: 'MB-331', moistureTenths: 132, brokenTenths: 184, damagedTenths: 16, chalkyTenths: 31, inorganicHundredths: 22, result: 'PASS', inspector: 'Debendra Nayak', at: '2026-12-19 16:20' },
      { id: 'QC-779', batch: 'MB-332', moistureTenths: 138, brokenTenths: 211, damagedTenths: 21, chalkyTenths: 38, inorganicHundredths: 31, result: 'PASS', inspector: 'Debendra Nayak', at: '2026-12-20 15:44' },
      { id: 'QC-780', batch: 'MB-333', moistureTenths: 146, brokenTenths: 240, damagedTenths: 28, chalkyTenths: 44, inorganicHundredths: 40, result: 'FAIL', inspector: 'Debendra Nayak', at: '2026-12-20 17:02' }
    ],
    challans: [
      { id: 'DC-5510', depot: 'RRC Rairangpur', riceKg: 29000, bags: 580, vehicle: 'OD-11-A-4821', transporter: 'Lohar Transport', status: 'ACCEPTED', at: '2026-12-18' },
      { id: 'DC-5511', depot: 'RRC Betnoti', riceKg: 29000, bags: 580, vehicle: 'OD-11-B-1934', transporter: 'Lohar Transport', status: 'IN TRANSIT', at: '2026-12-20' },
      { id: 'DC-5512', depot: 'OSCSC Baripada', riceKg: 29000, bags: 580, vehicle: 'OD-05-C-7712', transporter: 'Sahoo Logistics', status: 'DISPATCHED', at: '2026-12-20' }
    ],
    acNotes: [
      { id: 'AC-90117', challan: 'DC-5510', depot: 'RRC Rairangpur', dispatchedKg: 29000, acceptedKg: 28850, shortageKg: 150, status: 'RECONCILED', at: '2026-12-19' }
    ],
    gunny: [
      { day: 18, opening: 18420, received: 1200, issued: 1160, damaged: 14 },
      { day: 19, opening: 18446, received: 0, issued: 580, damaged: 6 },
      { day: 20, opening: 17860, received: 2000, issued: 1160, damaged: 9 }
    ],
    settlements: [
      { id: 'PV-221', transporter: 'Lohar Transport', entity: 'individual', grossPaise: 18450000, tdsPaise: 184500, advancesPaise: 4000000, shortagePaise: 125000, netPaise: 14140500, status: 'PAID', month: 'Nov 2026' },
      { id: 'PV-222', transporter: 'Sahoo Logistics', entity: 'corporate', grossPaise: 9620000, tdsPaise: 192400, advancesPaise: 1500000, shortagePaise: 0, netPaise: 7927600, status: 'PENDING', month: 'Dec 2026' }
    ],
    bricks: [
      { id: 'FB-88', date: '2026-12-19', hoursTenths: 80, bricks: 24000, flyashKg: 9600, status: 'CURED' },
      { id: 'FB-89', date: '2026-12-20', hoursTenths: 65, bricks: 19500, flyashKg: 7800, status: 'CURING' }
    ],
    alerts: [
      { id: 'a1', level: 'HIGH', text: 'Tare drift on OD-05-C-7712: +190 kg against rolling mean. Supervisor review required.', at: '2026-12-20 11:37', read: false },
      { id: 'a2', level: 'MEDIUM', text: 'Quality batch MB-333 failed moisture limit at 14.6%. Hold dispatch pending re-drying.', at: '2026-12-20 17:02', read: false },
      { id: 'a3', level: 'LOW', text: 'Release Order RO-2026-118 is 72% lifted. Plan next week feeding accordingly.', at: '2026-12-20 09:00', read: true }
    ],
    audit: [],
    syncLog: [
      { uuid: 'seed-p1', result: 'SYNCED', at: '2026-12-20 08:41' },
      { uuid: 'seed-p2', result: 'SYNCED', at: '2026-12-20 09:26' }
    ],
    form5a: []
  };
};
