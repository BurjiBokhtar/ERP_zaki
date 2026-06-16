import { COMPANY } from "./company";

interface ContractData {
  clientName: string;
  clientPassport?: string;
  clientPassportOrg?: string;
  clientPassportDate?: string;
  clientDob?: string;
  clientAddress?: string;
  clientPhone?: string;
  aptNumber: number;
  floor: number;
  section: number;
  area: number;
  rooms: string;
  totalPrice: number;
  currency: string;
  pricePerSqm: number;
  paymentType: string;
  downPct?: number;
  months?: number;
  downSum?: number;
  monthly?: number;
  contractDate: string;
  deliveryDate: string;
  contractId: string;
  projectName: string;
  projectLocation: string;
  penaltyRate?: number;   // % per month, default 0.1
  repName?: string;       // signatory name
  contractNotes?: string; // extra clauses HTML
}

function numToWordsTJ(n: number): string {
  n = Math.round(n);
  if (n === 0) return "сифр";
  const ones = ["","як","ду","се","чор","панҷ","шаш","ҳафт","ҳашт","нӯҳ","даҳ","ёздаҳ","дувоздаҳ","сездаҳ","чордаҳ","понздаҳ","шонздаҳ","ҳабдаҳ","ҳаждаҳ","нӯздаҳ"];
  const tens = ["","","бист","си","чил","панҷоҳ","шаст","ҳафтод","ҳаштод","навад"];
  const huns = ["","сад","дусад","сесад","чорсад","панҷсад","шашсад","ҳафтсад","ҳаштсад","нӯҳсад"];
  function b(x: number): string {
    let r = ""; const h = Math.floor(x/100), rem = x%100;
    if (h) r += huns[h] + " ";
    if (rem < 20) r += ones[rem];
    else { r += tens[Math.floor(rem/10)]; if (rem%10) r += " у " + ones[rem%10]; }
    return r.trim();
  }
  let res = "";
  const M = Math.floor(n/1e6), K = Math.floor((n%1e6)/1000), R = n%1000;
  if (M) res += b(M) + " миллион ";
  if (K) res += b(K) + " ҳазор ";
  if (R) res += b(R);
  return res.trim() + " сомонӣ";
}

export function generateContractHTML(d: ContractData): string {
  const payText = d.paymentType === "full"
    ? "пурра ҳангоми имзои шартнома"
    : d.paymentType === "install"
    ? `пардохти аввал ${d.downPct}% — ${(d.downSum||0).toLocaleString("ru")} ${d.currency}, боқимонда ${d.months} моҳ ҳар моҳ ${(d.monthly||0).toLocaleString("ru")} ${d.currency}`
    : "тавассути ипотекаи бонкӣ";

  const totalWords = numToWordsTJ(d.totalPrice);
  const priceWords = numToWordsTJ(d.pricePerSqm);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  @page { size: A4; margin: 18mm 16mm 20mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Times New Roman', serif; font-size: 11pt; line-height: 1.65; color: #111; background: #fff; }

  /* HEADER */
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 3px solid #1a1a1a; }
  .logo-block { display: flex; align-items: center; gap: 12px; }
  .logo-img { width: 70px; height: 70px; object-fit: contain; background: #1a1a1a; border-radius: 10px; }
  .company-block { }
  .company-name { font-size: 13pt; font-weight: 700; letter-spacing: 0.5px; color: #1a1a1a; }
  .company-sub { font-size: 9pt; color: #555; margin-top: 2px; }
  .company-city { font-size: 9pt; color: #888; margin-top: 1px; }
  .contract-info { text-align: right; }
  .contract-label { font-size: 10pt; color: #888; }
  .contract-num { font-size: 14pt; font-weight: 700; color: #1a1a1a; }
  .contract-date { font-size: 10pt; color: #555; margin-top: 3px; }
  .contract-city { font-size: 10pt; color: #888; }

  /* TITLE */
  .title-block { text-align: center; margin: 18px 0 16px; }
  .title-main { font-size: 15pt; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: #1a1a1a; }
  .title-sub { font-size: 10pt; color: #888; margin-top: 4px; letter-spacing: 0.5px; }

  /* PARTIES */
  .parties-block { background: #f8f8f8; border-left: 4px solid #1a1a1a; border-radius: 0 6px 6px 0; padding: 12px 16px; margin-bottom: 16px; font-size: 10.5pt; line-height: 1.7; }

  /* SECTION */
  .section { margin-bottom: 14px; }
  .section-header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .section-num { width: 24px; height: 24px; background: #1a1a1a; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 10pt; font-weight: 700; flex-shrink: 0; }
  .section-title { font-size: 11.5pt; font-weight: 700; color: #1a1a1a; letter-spacing: 0.3px; }
  .section-body { font-size: 10.5pt; line-height: 1.7; padding-left: 34px; }
  .section-body p { margin-bottom: 4px; }

  /* APT TABLE */
  .apt-table { width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 10.5pt; }
  .apt-table td { padding: 6px 10px; border: 0.5px solid #ddd; vertical-align: top; }
  .apt-table td:first-child { width: 42%; background: #f4f4f4; font-weight: 600; color: #333; }
  .apt-table .highlight-row td:first-child { background: #1a1a1a; color: #fff; }
  .apt-table .highlight-row td:last-child { background: #f0f0f0; font-weight: 700; font-size: 11.5pt; }

  /* FINE / PENALTY */
  .penalty-item { display: flex; gap: 8px; margin-bottom: 6px; font-size: 10.5pt; }
  .penalty-dot { width: 6px; height: 6px; background: #1a1a1a; border-radius: 50%; margin-top: 6px; flex-shrink: 0; }

  /* APPENDIX */
  .appendix { margin-top: 20px; padding-top: 14px; border-top: 2px solid #1a1a1a; page-break-before: auto; }
  .appendix-title { font-size: 12pt; font-weight: 700; text-align: center; margin-bottom: 10px; letter-spacing: 1px; text-transform: uppercase; }
  .work-list { columns: 2; column-gap: 20px; margin: 8px 0; font-size: 10pt; }
  .work-item { display: flex; gap: 6px; margin-bottom: 5px; break-inside: avoid; }
  .work-icon { color: #1a1a1a; font-weight: 700; flex-shrink: 0; }

  /* SIGNATURES */
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 24px; }
  .sig-block { }
  .sig-title { font-size: 11pt; font-weight: 700; margin-bottom: 6px; border-bottom: 1px solid #1a1a1a; padding-bottom: 4px; }
  .sig-detail { font-size: 9.5pt; color: #444; line-height: 1.6; margin-bottom: 12px; }
  .sig-line { border-bottom: 1px solid #555; margin: 20px 0 4px; }
  .sig-hint { font-size: 9pt; color: #888; }
  .sig-date-line { border-bottom: 1px solid #555; width: 120px; margin: 16px 0 4px; }
  .seal-box { border: 1.5px dashed #bbb; border-radius: 8px; height: 70px; display: flex; align-items: center; justify-content: center; color: #ccc; font-size: 10pt; margin-top: 14px; }

  /* FOOTER */
  .footer { margin-top: 16px; padding-top: 8px; border-top: 0.5px solid #ddd; font-size: 9pt; color: #aaa; text-align: center; }

  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>

<!-- HEADER -->
<div class="header">
  <div class="logo-block">
    <img src="${COMPANY.logo}" class="logo-img" alt="Бурҷи Бохтар" />
    <div class="company-block">
      <div class="company-name">${COMPANY.name}</div>
      <div class="company-sub">Ширкати сохтмонӣ · ИНН ${COMPANY.inn}</div>
      <div class="company-city">${COMPANY.address}</div>
      <div class="company-city">${COMPANY.bank}</div>
    </div>
  </div>
  <div class="contract-info">
    <div class="contract-label">Шартнома</div>
    <div class="contract-num">№ ${d.contractId}</div>
    <div class="contract-date">${d.contractDate}</div>
    <div class="contract-city">${d.projectLocation}</div>
  </div>
</div>

<!-- TITLE -->
<div class="title-block">
  <div class="title-main">Шартномаи ҳамкорӣ</div>
  <div class="title-sub">${d.projectName} · ${d.projectLocation}</div>
</div>

<!-- PARTIES -->
<div class="parties-block">
  <strong>${COMPANY.name}</strong> дар шахсияти роҳбари ҷамъият <strong>${COMPANY.director}</strong>, ки дар асоси Оинномаи ҷамъият амал мекунад, аз як тараф, минбаъд <strong>«Фурӯшанда»</strong> ва аз тарафи дигар шаҳрванди Ҷумҳурии Тоҷикистон <strong>${d.clientName}</strong>${d.clientPassport ? `, шиноснома № ${d.clientPassport}` : ""}${d.clientPassportDate ? `, додашуда ${d.clientPassportDate}` : ""}${d.clientPassportOrg ? ` аз ҷониби ${d.clientPassportOrg}` : ""}${d.clientAddress ? `, суроға: ${d.clientAddress}` : ""}, минбаъд <strong>«Харидор»</strong>, ҳамин шартномаро бо шартҳои зерин бастанд.
</div>

<!-- SECTION 1 -->
<div class="section">
  <div class="section-header">
    <div class="section-num">1</div>
    <div class="section-title">Мақсади шартнома</div>
  </div>
  <div class="section-body">
    <p>1.1. Бо мақсади вусъат бахшидани рафти сохтмони ${d.projectName}, тарафҳо уҳдадор шуданд, ки бо шартҳои манфиати мутақобила ҳамкорӣ намоянд.</p>
    <p>1.2. «Фурӯшанда» имконият медиҳад, ки «Харидор» дар маблағгузории иншоот ширкат намуда, ба моликияти худ хонаи зеринро ба расмият дарорад:</p>
    <table class="apt-table">
      <tr><td>Объект</td><td><strong>${d.projectName}</strong> · ${d.projectLocation}</td></tr>
      <tr><td>Хонаи №</td><td><strong>${d.aptNumber}</strong></td></tr>
      <tr><td>Ошёна / бахш</td><td>${d.floor}-ошёна · даромадгоҳи ${d.section}-ум</td></tr>
      <tr><td>Намуд / майдон</td><td>${d.rooms}-хона · <strong>${d.area} м²</strong></td></tr>
      <tr><td>Нарх барои 1 м²</td><td>${d.pricePerSqm.toLocaleString("ru")} ${d.currency} (${priceWords})</td></tr>
      <tr class="highlight-row"><td>Маблағи умумӣ</td><td>${d.totalPrice.toLocaleString("ru")} ${d.currency}</td></tr>
      <tr><td>Маблағ бо ҳарф</td><td><em>${totalWords}</em></td></tr>
      <tr><td>Намуди пардохт</td><td>${payText}</td></tr>
      <tr><td>Санаи борхат</td><td>${d.deliveryDate}</td></tr>
    </table>
  </div>
</div>

<!-- SECTION 2 -->
<div class="section">
  <div class="section-header">
    <div class="section-num">2</div>
    <div class="section-title">Уҳдадориҳои тарафҳо</div>
  </div>
  <div class="section-body">
    <p><strong>2.1. «Фурӯшанда» уҳдадор мешавад:</strong></p>
    <p>а) Корҳои сохтмониро дар мӯҳлати муқарраршуда (${d.deliveryDate}) ба анҷом расонад;</p>
    <p>б) Баъди қабули иншоот ба баҳрабардорӣ шиносномаи техникии манзилро ба «Харидор» диҳад;</p>
    <p>в) Ба «Харидор» дар расмиятдарорӣ ёрӣ расонад.</p>
    <p style="margin-top:6px"><strong>2.2. «Харидор» уҳдадор мешавад:</strong></p>
    <p>а) Маблағи умумии шартномаро тибқи тартиби пардохти муқаррарнамуда пардохт намояд;</p>
    <p>б) Хароҷоти нотариалӣ ва бақайдгириро мустақилона иҷро намояд;</p>
    <p>в) Аз имзои шартнома лаҳзаи пардохтро таъмин намояд.</p>
  </div>
</div>

<!-- SECTION 3 -->
<div class="section">
  <div class="section-header">
    <div class="section-num">3</div>
    <div class="section-title">Масъулият ва чораҳои ҷаримавӣ</div>
  </div>
  <div class="section-body">
    <div class="penalty-item"><div class="penalty-dot"></div><div>Таъхири пардохт аз як моҳ зиёд — ҷарима <strong>${(d.penaltyRate??0.1).toString().replace(".",",")}%</strong> аз маблағи шартнома барои ҳар рӯзи таъхир, на зиёда аз <strong>10%</strong> маблағи умумӣ.</div></div>
    <div class="penalty-item"><div class="penalty-dot"></div><div>Рад кардани объект баъди анҷоми сохтмон — ҷарима <strong>10%</strong> аз маблағи умумии шартнома.</div></div>
    <div class="penalty-item"><div class="penalty-dot"></div><div>Дар сурати 2 (ду) моҳ пардохт накардан «Фурӯшанда» ҳуқуқ дорад шартномаро бекор созад ва хонаро ба дигар муштарӣ фурӯшад.</div></div>
  </div>
</div>

<!-- SECTION 4 -->
<div class="section">
  <div class="section-header">
    <div class="section-num">4</div>
    <div class="section-title">Форс-мажор ва ҳалли баҳсҳо</div>
  </div>
  <div class="section-body">
    <p>4.1. Офатҳои табии (сухтор, обхезӣ, заминҷунбӣ) тарафҳоро аз масъулият озод мекунанд ва мӯҳлатро дароз мекунанд.</p>
    <p>4.2. Баҳсҳо аввал бо гуфтушунид ҳал мегарданд. Агар натиҷа набошад — дар <strong>Суди иқтисодии ${d.projectLocation}</strong>.</p>
    <p>4.3. Шартнома аз лаҳзаи имзои ҳар ду тараф эътибор пайдо мекунад ва дар ду нусха тартиб дода шудааст.</p>
  </div>
</div>

<!-- SIGNATURES -->
<div class="signatures">
  <div class="sig-block">
    <div class="sig-title">«ФУРӮШАНДА»</div>
    <div class="sig-detail">
      <strong>${COMPANY.name}</strong><br>
      ${COMPANY.director}<br>
      ${COMPANY.bank}<br>
      СТ: ${COMPANY.st}<br>
      МФО: ${COMPANY.mfo} · К/СЧ: ${COMPANY.ks}<br>
      ИНН: ${COMPANY.inn}<br>
      ${COMPANY.address}
    </div>
    <div class="sig-line"></div>
    <div class="sig-hint">имзо · ${COMPANY.director}</div>
    <div class="sig-date-line"></div>
    <div class="sig-hint">сана</div>
    <div class="seal-box">М. П.</div>
  </div>
  <div class="sig-block">
    <div class="sig-title">«ХАРИДОР»</div>
    <div class="sig-detail">
      <strong>${d.clientName}</strong><br>
      ${d.clientPassport ? `Шиноснома: ${d.clientPassport}` : ""}<br>
      ${d.clientPassportDate ? `Додашуда: ${d.clientPassportDate}` : ""}${d.clientPassportOrg ? ` · ${d.clientPassportOrg}` : ""}<br>
      ${d.clientPhone ? `Тел: ${d.clientPhone}` : ""}<br>
      ${d.clientAddress || ""}
    </div>
    <div class="sig-line"></div>
    <div class="sig-hint">имзо · ${d.clientName}</div>
    <div class="sig-date-line"></div>
    <div class="sig-hint">сана</div>
  </div>
</div>

<!-- APPENDIX -->
<div class="appendix">
  <div class="appendix-title">Замима — Номгӯи корҳои иҷрошаванда</div>
  <p style="font-size:10.5pt;margin-bottom:10px;">Иншоот барои баҳрабардорӣ ва расмиятдарорӣ бо моликият пас аз анҷоми корҳои зайл омода ҳисобида мешавад:</p>
  <div class="work-list">
    <div class="work-item"><div class="work-icon">✦</div><div>Ороиши намо тибқи лоиҳа</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Ороиши пурраи даромадгоҳ</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Зинаҳо бо тахтасангҳо (кафел)</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Насбкунии лифт</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Таҷҳизоти рӯшноӣ дар зинапояҳо</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Ободонии гирду атрофи бино</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Майдончаи бозиҳои кӯдакона</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Насби дарҳои оҳанӣ</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Тирезаҳо аз ПВХ (Туркия)</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Пайвасти барқ то нуқтаи аввал</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Пайвасти оби корез</div></div>
    <div class="work-item"><div class="work-icon">✦</div><div>Домафон · Интернет · WiFi</div></div>
  </div>
  ${d.contractNotes?`<div style="margin-top:14px;padding:10px 14px;border:1px solid #e2e8f0;border-radius:8px;font-size:10pt;line-height:1.6;color:#374151;"><strong>Иловагӣ:</strong> ${d.contractNotes}</div>`:""}
  <div class="signatures" style="margin-top:16px;">
    <div>
      <div style="font-size:10pt;font-weight:700;margin-bottom:6px;">«Фурӯшанда»</div>
      <div class="sig-line"></div>
      <div class="sig-hint">${d.repName ?? COMPANY.director}</div>
    </div>
    <div>
      <div style="font-size:10pt;font-weight:700;margin-bottom:6px;">«Харидор»</div>
      <div class="sig-line"></div>
      <div class="sig-hint">${d.clientName}</div>
    </div>
  </div>
</div>

<div class="footer">
  ${COMPANY.name} · ИНН ${COMPANY.inn} · ${COMPANY.address} · ${COMPANY.bank} · МФО ${COMPANY.mfo} · К/СЧ ${COMPANY.ks}
</div>

</body>
</html>`;
}
