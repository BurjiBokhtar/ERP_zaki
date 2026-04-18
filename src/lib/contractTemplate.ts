// src/lib/contractTemplate.ts

export interface ContractHTMLParams {
  clientName:         string;
  clientPassport?:    string;
  clientPassportOrg?: string;
  clientPassportDate?:string;
  clientDob?:         string;
  clientAddress?:     string;
  clientPhone?:       string;
  aptNumber:          string | number;
  floor?:             string | number;
  section?:           string | number;
  area:               number;
  rooms:              string | number;
  totalPrice:         number;
  currency?:          string;
  pricePerSqm?:       number;
  paymentType?:       string;
  downPct?:           number;
  months?:            number;
  downSum?:           number;
  monthly?:           number;
  contractDate?:      string;
  deliveryDate?:      string;
  contractId?:        string;
  projectName?:       string;
  projectLocation?:   string;
}

function fmt(n: number, cur = "TJS"): string {
  return n.toLocaleString("ru") + " " + cur;
}

function fmtDate(d?: string): string {
  if (!d) return "___________";
  const dt = new Date(d);
  return `«${dt.getDate().toString().padStart(2,"0")}» ${
    ["январ","феврал","март","апрел","май","июн","июл","август","сентябр","октябр","ноябр","декабр"][dt.getMonth()]
  } ${dt.getFullYear()} с.`;
}

function numToWords(n: number): string {
  if (!n || isNaN(n)) return "";
  // Simple approximation for large numbers
  const billions  = Math.floor(n / 1_000_000_000);
  const millions  = Math.floor((n % 1_000_000_000) / 1_000_000);
  const thousands = Math.floor((n % 1_000_000) / 1_000);
  const rest      = n % 1_000;
  const parts: string[] = [];
  if (billions)  parts.push(`${billions} миллиард`);
  if (millions)  parts.push(`${millions} миллион`);
  if (thousands) parts.push(`${thousands} ҳазор`);
  if (rest)      parts.push(`${rest}`);
  return parts.join(" ") + " сомонӣ";
}

export function generateContractHTML(p: ContractHTMLParams): string {
  const {
    clientName = "___________",
    clientPassport = "",
    clientPassportOrg = "",
    clientPassportDate = "",
    clientDob = "",
    clientAddress = "",
    clientPhone = "",
    aptNumber,
    floor = "",
    section = "",
    area,
    rooms,
    totalPrice,
    currency = "TJS",
    pricePerSqm = 0,
    paymentType = "install",
    downPct = 30,
    months = 12,
    downSum = 0,
    monthly = 0,
    contractDate,
    deliveryDate,
    contractId = "",
    projectName = "ЖК «Бурҷи Бохтар»",
    projectLocation = "Душанбе",
  } = p;

  const isInstall = paymentType === "install";
  const totalWords = numToWords(totalPrice);

  return `<!DOCTYPE html>
<html lang="tg">
<head>
  <meta charset="UTF-8"/>
  <title>Шартнома №${contractId}</title>
  <style>
    /* ── SUPPRESS browser header/footer (URL, date) ── */
    @page {
      size: A4;
      margin: 15mm 15mm 15mm 20mm;
      /* Chrome/Edge: suppress URL and date in header/footer */
    }
    @media print {
      html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      /* Hide browser-injected header/footer via margin trick */
      @page { margin-top: 10mm; margin-bottom: 10mm; }
    }
    * { box-sizing: border-box; }
    body {
      font-family: "Times New Roman", Times, serif;
      font-size: 11pt;
      color: #000;
      line-height: 1.5;
      margin: 0; padding: 0;
      background: #fff;
    }
    .page { padding: 10mm 12mm; }
    h1 { font-size: 13pt; text-align: center; margin: 0 0 4px; font-weight: bold; }
    h2 { font-size: 11pt; text-align: center; margin: 0 0 12px; font-weight: normal; }
    .contract-id { text-align: center; font-size: 10pt; color: #444; margin-bottom: 16px; }
    .parties { margin-bottom: 12px; font-size: 10.5pt; }
    .parties p { margin: 3px 0; text-align: justify; }
    .section-title {
      font-size: 11pt; font-weight: bold;
      margin: 14px 0 6px;
      border-bottom: 1px solid #000;
      padding-bottom: 2px;
    }
    table.info {
      width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5pt;
    }
    table.info td {
      padding: 3px 6px; vertical-align: top;
    }
    table.info td:first-child {
      width: 45%; color: #444; white-space: nowrap;
    }
    table.info td:last-child { font-weight: 500; }
    table.payment {
      width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 10.5pt;
    }
    table.payment th, table.payment td {
      border: 1px solid #888; padding: 4px 8px; text-align: left;
    }
    table.payment th { background: #f0f0f0; font-weight: bold; }
    .total-box {
      border: 2px solid #000; padding: 8px 12px; margin: 10px 0;
      font-size: 11pt; font-weight: bold; text-align: center;
    }
    .clause { margin: 6px 0; font-size: 10.5pt; text-align: justify; }
    .clause span { font-weight: bold; }
    .signatures {
      margin-top: 20px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      font-size: 10pt;
    }
    .sig-block p { margin: 3px 0; }
    .sig-line {
      border-bottom: 1px solid #000;
      margin: 20px 0 4px;
      height: 1px;
    }
    .stamp-area {
      border: 1px dashed #aaa;
      width: 70px; height: 70px;
      display: inline-block;
      text-align: center;
      line-height: 70px;
      font-size: 9pt;
      color: #aaa;
      vertical-align: top;
    }
    .no-print { display: none !important; }
  </style>
</head>
<body>
<div class="page">

  <h1>ШАРТНОМАИ ХАРИД-ФУРӮШ</h1>
  <h2>хонаи истиқоматӣ дар ${projectName}</h2>
  <div class="contract-id">№ ${contractId} · ${fmtDate(contractDate)}</div>

  <div class="section-title">1. ТАРАФҲОИ ШАРТНОМА</div>
  <div class="parties">
    <p><b>Фурӯшанда:</b> ҶДММ «Бурҷи Бохтар», ШТШ 010101010, дар асоси Оинномаи ширкат амал мекунад.</p>
    <p><b>Харидор:</b> ${clientName}${clientPassport ? `, паспорт: ${clientPassport}` : ""}${clientPassportOrg ? `, додашудааст: ${clientPassportOrg}` : ""}${clientPassportDate ? `, ${fmtDate(clientPassportDate)}` : ""}${clientDob ? `, т.т.: ${clientDob}` : ""}${clientAddress ? `, суроға: ${clientAddress}` : ""}${clientPhone ? `, тел.: ${clientPhone}` : ""}.</p>
  </div>

  <div class="section-title">2. МАВЗӮИ ШАРТНОМА</div>
  <p class="clause">Фурӯшанда ӯҳдадор мешавад хонаи истиқоматиро бо хусусиятҳои зайл ба Харидор интиқол диҳад:</p>

  <table class="info">
    <tr><td>Лоиҳа:</td><td>${projectName}</td></tr>
    <tr><td>Суроға:</td><td>${projectLocation}</td></tr>
    <tr><td>Рақами хона:</td><td>№ ${aptNumber}</td></tr>
    ${floor ? `<tr><td>Ошёна:</td><td>${floor}</td></tr>` : ""}
    ${section ? `<tr><td>Подъезд / Секция:</td><td>${section}</td></tr>` : ""}
    <tr><td>Майдони умумӣ:</td><td>${area} м²</td></tr>
    <tr><td>Шумораи хонаҳо:</td><td>${rooms}</td></tr>
    <tr><td>Санаи борхат:</td><td>${fmtDate(deliveryDate)}</td></tr>
  </table>

  <div class="section-title">3. НАРХ ВА ТАРТИБИ ПАРДОХТ</div>

  <div class="total-box">
    Нархи умумии хона: ${fmt(totalPrice, currency)}<br/>
    <span style="font-size:10pt;font-weight:normal">(${totalWords})</span>
  </div>

  <table class="payment">
    <tr><th>№</th><th>Нишондод</th><th>Маблағ</th></tr>
    <tr><td>1</td><td>Нарх барои 1 м²</td><td>${fmt(pricePerSqm, currency)}</td></tr>
    ${isInstall ? `
    <tr><td>2</td><td>Пешпардохт (${downPct}%)</td><td>${fmt(downSum, currency)}</td></tr>
    <tr><td>3</td><td>Қисми боқимонда</td><td>${fmt(totalPrice - downSum, currency)}</td></tr>
    <tr><td>4</td><td>Мӯҳлати қисм-қисм</td><td>${months} моҳ</td></tr>
    <tr><td>5</td><td>Пардохти моҳона</td><td>${fmt(monthly, currency)}</td></tr>
    ` : `
    <tr><td>2</td><td>Намуди пардохт</td><td>Пурра (яквақта)</td></tr>
    `}
  </table>

  <div class="section-title">4. ӮҲДАДОРИҲОИ ТАРАФҲО</div>
  <p class="clause"><span>4.1.</span> Фурӯшанда ӯҳдадор аст хонаро дар мӯҳлати муқарраршуда — ${fmtDate(deliveryDate)} — ба Харидор супорад.</p>
  <p class="clause"><span>4.2.</span> Харидор ӯҳдадор аст пардохтро мувофиқи ҷадвали дар банди 3 муайяншуда анҷом диҳад.</p>
  <p class="clause"><span>4.3.</span> Дар сурати таъхири пардохт аз ҷониби Харидор, Фурӯшанда ҳуқуқ дорад мутобиқи қонунгузории ҶТ ҷарима ситонад.</p>
  <p class="clause"><span>4.4.</span> Тарафҳо ӯҳдадоранд ба ҳамдигар дар бораи тағйироти марбут ба иҷрои шартнома дар мӯҳлати 5 рӯзи корӣ хабар диҳанд.</p>

  <div class="section-title">5. МАСЪУЛИЯТИ ТАРАФҲО</div>
  <p class="clause"><span>5.1.</span> Барои иҷро накардан ё иҷрои нодурусти шартнома тарафҳо мувофиқи қонунгузории ҶТ масъулият доранд.</p>
  <p class="clause"><span>5.2.</span> Ҳолатҳои форс-мажор (ҳодисаҳои фавқулодда) тарафҳоро аз масъулият озод мекунанд.</p>

  <div class="section-title">6. ҲАЛЛИ БАҲСҲО</div>
  <p class="clause"><span>6.1.</span> Баҳсҳои байни тарафҳо тавассути музокира ҳал карда мешаванд. Дар сурати мувофиқа нарасидан — тавассути судҳои ҶТ.</p>

  <div class="section-title">7. МӮҲЛАТИ АМАЛИ ШАРТНОМА</div>
  <p class="clause">Шартнома аз рӯзи имзо то иҷрои пурраи ӯҳдадориҳои тарафҳо амал мекунад.</p>

  <div class="section-title">8. ИМЗОИ ТАРАФҲО</div>
  <div class="signatures">
    <div class="sig-block">
      <p><b>ФУРӮШАНДА:</b></p>
      <p>ҶДММ «Бурҷи Бохтар»</p>
      <p>Директор: Сафарализода У.А.</p>
      <p>Тел: +992 10 300-50-03</p>
      <div class="sig-line"></div>
      <p>Имзо: ________________</p>
      <div class="stamp-area">М.П.</div>
    </div>
    <div class="sig-block">
      <p><b>ХАРИДОР:</b></p>
      <p>${clientName}</p>
      ${clientAddress ? `<p>${clientAddress}</p>` : ""}
      ${clientPhone ? `<p>Тел: ${clientPhone}</p>` : ""}
      <div class="sig-line"></div>
      <p>Имзо: ________________</p>
    </div>
  </div>

</div>
</body>
</html>`;
}
