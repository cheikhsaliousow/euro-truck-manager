/* ============================================================
   Fidélité des clients expéditeurs.
   Chaque livraison renforce légèrement le tarif des prochains
   contrats du même client, jusqu'à +10 %.
   ============================================================ */

export function normalizeClients(company) {
  if (!company || typeof company !== 'object') return company;
  company.clients = company.clients && typeof company.clients === 'object' ? company.clients : {};
  for (const [name, value] of Object.entries(company.clients)) {
    if (!value || typeof value !== 'object') {
      company.clients[name] = { deliveries: 0, late: 0, revenue: 0, lastAt: 0 };
      continue;
    }
    value.deliveries = Math.max(0, Number(value.deliveries) || 0);
    value.late = Math.max(0, Number(value.late) || 0);
    value.revenue = Number(value.revenue) || 0;
    value.lastAt = Number(value.lastAt) || 0;
  }
  return company;
}

export function clientRecord(company, shipper) {
  if (!company || !shipper) return { deliveries: 0, late: 0, revenue: 0, lastAt: 0 };
  if (!company.clients) company.clients = {};
  return company.clients[shipper] || { deliveries: 0, late: 0, revenue: 0, lastAt: 0 };
}

export function clientFidelity(company, shipper) {
  const record = clientRecord(company, shipper);
  return Math.min(0.10, Math.max(0, record.deliveries) * 0.01);
}

export function recordClientDelivery(company, shipper, at, lateMinutes = 0, revenue = 0) {
  if (!company || !shipper) return null;
  if (!company.clients) company.clients = {};
  const record = company.clients[shipper] || { deliveries: 0, late: 0, revenue: 0, lastAt: 0 };
  record.deliveries += 1;
  if (Number(lateMinutes) > 0) record.late += 1;
  record.revenue += Number(revenue) || 0;
  record.lastAt = Number(at) || 0;
  company.clients[shipper] = record;
  return record;
}
