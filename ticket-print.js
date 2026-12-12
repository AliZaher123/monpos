// Rôle du fichier : Construit le reçu de vente et gère son aperçu et son impression.
'use strict';
(() => {
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  let activeLocale = 'fr-FR';
  const number = value => (Number(value) || 0).toLocaleString(activeLocale, {maximumFractionDigits: 2});
  const fc = (value, code = 'FC') => { let digits = 2; try { digits = code === 'FC' ? 0 : new Intl.NumberFormat('en', {style:'currency',currency:code}).resolvedOptions().maximumFractionDigits; } catch {} return code + ' ' + Number(value || 0).toLocaleString(activeLocale, {maximumFractionDigits: digits}); };

  // Construit le reçu, puis l’ouvre en aperçu ou lance son impression.
  function print(sale, config = {}, {duplicate = false, preview = false} = {}) {
    const seller = config.seller || {};
    activeLocale = config.numberLocale || 'fr-FR';
    const baseCurrency = String(config.baseCurrency || 'FC');
    const options = config.ticket || {};
    const companyName = String(options.companyName || seller.name || 'HelpStore').trim() || 'HelpStore';
    const secondaryCurrency = String(config.secondaryCurrency || 'USD');
    const saleCurrency = sale.currency || sale.paymentCurrency || secondaryCurrency;
    const rate = Number(sale.exchangeRate || config.currencyRates?.[saleCurrency] || config.exchangeRate) > 0 ? Number(sale.exchangeRate || config.currencyRates?.[saleCurrency] || config.exchangeRate) : 2300;
    const secondary = value => secondaryCurrency + ' ' + number(value);
    const currency = saleCurrency !== baseCurrency ? saleCurrency : baseCurrency;
    const paymentCurrency = sale.paymentCurrency !== baseCurrency ? sale.paymentCurrency : baseCurrency;
    const baseMoney = value => fc(value, baseCurrency);
    const paidFC = Number(sale.amountPaid ?? sale.total) || 0;
    const changeFC = Number(sale.change) || 0;
    const paymentValue = value => paymentCurrency !== baseCurrency ? paymentCurrency + ' ' + number(value / (Number(config.currencyRates?.[paymentCurrency]) || rate)) : fc(value, baseCurrency);
    const contacts = options.showClientContacts !== false;
    const width = options.paperWidth === '58' ? 58 : 80;
    const groups = new Map();
    // Répète le traitement pour chaque élément parcouru.
    for (const item of sale.items || []) {
      const key = String(item.taxGroup || 'À confirmer');
      const base = (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
      const taxRate = Number(item.vat) || 0;
      const row = groups.get(key) || {base:0, tax:0, rate:taxRate};
      row.base += base;
      row.tax += base * taxRate / 100;
      groups.set(key, row);
    }
    const groupRows = [...groups.entries()].map(([group, data]) => `<tr><td>Groupe ${esc(group)} · ${number(data.rate)} %</td><td>${baseMoney(data.base)}</td><td>${baseMoney(data.tax)}</td></tr>`).join('');
    const items = (sale.items || []).map(item => {
      const qty = Number(item.quantity) || 0;
      const total = (Number(item.unitPrice) || 0) * qty;
      return `<tr><td colspan="3" class="item-name">${item.type === 'service' ? 'Service · ' : ''}${esc(item.name)}</td></tr><tr class="item-detail"><td>${qty} × ${baseMoney(item.unitPrice)}</td><td>Groupe ${esc(item.taxGroup || 'À confirmer')} (${number(item.vat ?? config.defaultTaxRate ?? 16)} %)</td><td class="right">${baseMoney(total)}</td></tr>`;
    }).join('');
    const date = new Date(sale.date);
    const saleRate = Number(config.currencyRates?.[currency]) || rate;
    const displayedRateCode = currency !== baseCurrency ? currency : secondaryCurrency;
    const displayedRate = Number(config.currencyRates?.[displayedRateCode]) || rate;
    const paid = currency !== baseCurrency ? currency + ' ' + number((Number(sale.total) || 0) / saleRate) : fc(sale.total, baseCurrency);
    const otherCurrency = currency !== baseCurrency ? fc(sale.total, baseCurrency) : secondary((Number(sale.total) || 0) / rate);
    const clientDetails = [
      sale.customerNif ? `<div>NIF / référence : ${esc(sale.customerNif)}</div>` : '',
      contacts && sale.customerAddress ? `<div>${esc(sale.customerAddress)}</div>` : '',
      contacts && sale.customerPhone ? `<div>Tél. : ${esc(sale.customerPhone)}</div>` : '',
      contacts && sale.customerEmail ? `<div>${esc(sale.customerEmail)}</div>` : ''
    ].join('');
    const receipt = document.querySelector('#printReceipt');
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (!receipt) return false;
    receipt.style.setProperty('--paper-width', width + 'mm');
    receipt.innerHTML = `<header class="ticket-head">
      <div class="ticket-brand"><strong>${esc(companyName)}</strong><small>REÇU DE CAISSE · DOCUMENT INTERNE</small></div>
      ${seller.nif ? `<div>NIF : ${esc(seller.nif)}</div>` : ''}${seller.rccm ? `<div>RCCM : ${esc(seller.rccm)}</div>` : ''}
      ${seller.address ? `<div>${esc(seller.address)}</div>` : ''}${seller.phone ? `<div>Tél. : ${esc(seller.phone)}</div>` : ''}${seller.email ? `<div>${esc(seller.email)}</div>` : ''}
      <hr><div class="ticket-folio">${duplicate ? '<strong class="duplicate">DUPLICATA</strong><br>' : ''}Ticket ${esc(sale.id)}</div>
      <div>${Number.isFinite(date.getTime()) ? date.toLocaleString(activeLocale) : ''}</div>
      <div>Client : ${esc(sale.customer || 'Client de passage')} · ${esc(sale.customerType || 'PP')}</div>${clientDetails}
      <div>Opérateur : ${esc(sale.seller || 'admin')}</div><div>Paiement : ${esc(sale.paymentMethod || '—')}</div>
    </header>
    <table class="ticket-items"><thead><tr><th>Article / service</th><th>Qté</th><th class="right">Total ${baseCurrency}</th></tr></thead><tbody>${items || '<tr><td colspan="3">Aucun article</td></tr>'}</tbody></table>
    <table class="ticket-tax"><thead><tr><th>Groupe / taux</th><th>Base</th><th>Taxe estimée</th></tr></thead><tbody>${groupRows}</tbody></table>
    <div class="ticket-totals"><div><span>Sous-total</span><span>${baseMoney(sale.subtotal)}</span></div><div><span>Taxe estimée</span><span>${baseMoney(sale.tax)}</span></div>${Number(sale.discount) ? `<div><span>Remise</span><span>− ${baseMoney(sale.discount)}</span></div>` : ''}<div class="ticket-grand"><strong>À payer (${currency})</strong><strong>${paid}</strong></div><div><span>Équivalent</span><span>${otherCurrency}</span></div><div><span>Montant remis (${paymentCurrency})</span><span>${paymentValue(paidFC)}</span></div><div><span>Monnaie rendue (${paymentCurrency})</span><span>${paymentValue(changeFC)}</span></div><div><span>Taux de change</span><span>1 ${displayedRateCode} = ${number(displayedRate)} ${baseCurrency}</span></div></div>
    <footer class="ticket-footer">${esc(options.footer || 'Merci de votre confiance !')}<br>Conservez ce reçu pour vos dossiers.</footer>`;
    // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
    if (preview) {
      const previewWindow = window.open('', '_blank', 'width=480,height=760');
      // Vérifie cette condition et exécute le bloc suivant seulement si elle est vraie.
      if (previewWindow) {
        previewWindow.document.open();
        previewWindow.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aperçu du ticket ${esc(sale.id)}</title><style>body{margin:0;background:#eef1f4;color:#111;font:14px Arial,sans-serif}.actions{position:sticky;top:0;display:flex;justify-content:center;gap:10px;padding:12px;background:#fff;box-shadow:0 2px 8px #0002}.actions button{border:0;border-radius:6px;padding:10px 16px;background:#198754;color:#fff;font-weight:700;cursor:pointer}.actions button:last-child{background:#6c757d}.ticket{box-sizing:border-box;width:min(var(--paper-width),100%);margin:20px auto;padding:12px;background:#fff;box-shadow:0 2px 12px #0002;font:11px Arial,sans-serif}.ticket table{width:100%;border-collapse:collapse}.ticket td,.ticket th{padding:4px 2px;text-align:left;border-bottom:1px solid #ddd}.ticket .right{text-align:right}.ticket .ticket-head{text-align:center;line-height:1.45}.ticket .ticket-brand{text-align:center}.ticket .ticket-brand small{display:block}.ticket .ticket-grand{display:flex;justify-content:space-between;border-top:1px solid #111;padding-top:6px;margin-top:5px}.ticket-totals>div{display:flex;justify-content:space-between;gap:8px;padding:3px 0}.ticket-status{margin-top:10px;padding:7px;border:1px solid #111;font-size:9px}.ticket-footer{text-align:center;margin-top:10px}.duplicate{font-weight:bold}@media print{body{background:#fff}.actions{display:none}.ticket{width:${width}mm;margin:0 auto;padding:0;box-shadow:none}}</style></head><body><nav class="actions"><button onclick="window.print()">Imprimer le ticket</button><button onclick="window.close()">Fermer l’aperçu</button></nav><main class="ticket" style="--paper-width:${width}mm">${receipt.innerHTML}</main></body></html>`);
        previewWindow.document.close();
        previewWindow.focus();
      } else {
        window.print();
      }
    } else {
      window.print();
    }
    // Renvoie le résultat au code qui a appelé cette fonction.
    return true;
  }

  window.HelpStoreReceipt = {print};
})();
