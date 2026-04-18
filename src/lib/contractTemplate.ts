// src/lib/contractTemplate.ts

export interface ContractData {
  clientName:          string;
  clientPassport?:     string;
  clientPassportOrg?:  string;
  clientPassportDate?: string;
  clientDob?:          string;
  clientAddress?:      string;
  clientPhone?:        string;
  aptNumber:           string | number;
  floor?:              string | number;
  section?:            string | number;
  area:                number;
  rooms:               string | number;
  totalPrice:          number;
  currency?:           string;
  pricePerSqm?:        number;
  paymentType?:        string;
  downPct?:            number;
  months?:             number;
  downSum?:            number;
  monthly?:            number;
  contractDate?:       string;
  deliveryDate?:       string;
  contractId?:         string;
  projectName?:        string;
  projectLocation?:    string;
}

function n2w(n: number): string {
  n = Math.round(Math.abs(n));
  if (!n) return "сифр сомонӣ";
  const o = ["","як","ду","се","чор","панҷ","шаш","ҳафт","ҳашт","нӯҳ","даҳ","ёздаҳ","дувоздаҳ","сездаҳ","чордаҳ","понздаҳ","шонздаҳ","ҳабдаҳ","ҳаждаҳ","нӯздаҳ"];
  const t = ["","","бист","си","чил","панҷоҳ","шаст","ҳафтод","ҳаштод","навад"];
  const h = ["","сад","дусад","сесад","чорсад","панҷсад","шашсад","ҳафтсад","ҳаштсад","нӯҳсад"];
  function b(x: number): string {
    let r = "";
    const hh = Math.floor(x / 100);
    const rem = x % 100;
    if (hh) r += h[hh] + " ";
    if (rem < 20) r += o[rem];
    else { r += t[Math.floor(rem / 10)]; if (rem % 10) r += " у " + o[rem % 10]; }
    return r.trim();
  }
  let res = "";
  const M = Math.floor(n / 1000000);
  const K = Math.floor((n % 1000000) / 1000);
  const R = n % 1000;
  if (M) res += b(M) + " миллион ";
  if (K) res += b(K) + " ҳазор ";
  if (R) res += b(R);
  return res.trim() + " сомонӣ";
}

function fd(s?: string): string {
  if (!s) return "___________";
  try {
    const dt = new Date(s);
    if (isNaN(dt.getTime())) return s;
    const months = ["январ","феврал","март","апрел","май","июн","июл","август","сентябр","октябр","ноябр","декабр"];
    return String(dt.getDate()).padStart(2,"0") + " " + months[dt.getMonth()] + " " + dt.getFullYear() + " с.";
  } catch { return s; }
}

function fm(n: number, cur = "TJS"): string {
  return n.toLocaleString("ru") + " " + cur;
}

export function generateContractHTML(d: ContractData): string {
  const cur = d.currency || "TJS";
  const total = d.totalPrice || 0;
  const down = d.downSum || 0;
  const mon = d.monthly || 0;
  const pps = d.pricePerSqm || (d.area ? Math.round(total / d.area) : 0);
  const isInstall = d.paymentType === "install";

  const payText = d.paymentType === "full"
    ? "пурра ҳангоми имзои шартнома"
    : isInstall
    ? "пардохти аввал " + (d.downPct||30) + "% — " + fm(down, cur) + ", боқимонда " + (d.months||12) + " моҳ ҳар моҳ " + fm(mon, cur)
    : "тавассути ипотекаи бонкӣ";

  const totalWords = n2w(total);

  return "<!DOCTYPE html>\n" +
"<html>\n" +
"<head>\n" +
'<meta charset="utf-8">\n' +
"<title>Шартнома</title>\n" +
"<style>\n" +
"@page { size: A4; margin: 15mm 15mm 15mm 20mm; }\n" +
"@media print { html,body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } }\n" +
"* { box-sizing:border-box; margin:0; padding:0; }\n" +
"body { font-family:'Times New Roman',Times,serif; font-size:11pt; line-height:1.6; color:#000; background:#fff; }\n" +
".wrap { padding:0 5mm; }\n" +
"h1 { font-size:14pt; text-align:center; font-weight:bold; margin-bottom:4px; }\n" +
"h2 { font-size:11pt; text-align:center; font-weight:normal; margin-bottom:14px; }\n" +
".cid { text-align:center; font-size:10pt; color:#444; margin-bottom:16px; }\n" +
".stitle { font-size:11pt; font-weight:bold; margin:14px 0 6px; border-bottom:1px solid #000; padding-bottom:2px; }\n" +
"p { margin:4px 0; text-align:justify; font-size:10.5pt; }\n" +
"table.t { width:100%; border-collapse:collapse; margin:8px 0; font-size:10.5pt; }\n" +
"table.t td { padding:3px 6px; vertical-align:top; }\n" +
"table.t td:first-child { width:50%; color:#333; }\n" +
"table.t td:last-child { font-weight:500; }\n" +
"table.pt { width:100%; border-collapse:collapse; margin:8px 0; font-size:10.5pt; }\n" +
"table.pt th,table.pt td { border:1px solid #999; padding:4px 8px; }\n" +
"table.pt th { background:#f0f0f0; }\n" +
".total { border:2px solid #000; padding:8px 14px; margin:10px 0; text-align:center; font-weight:bold; font-size:11pt; }\n" +
".sigs { display:grid; grid-template-columns:1fr 1fr; gap:20px; margin-top:24px; font-size:10pt; }\n" +
".sline { border-bottom:1px solid #000; margin:18px 0 4px; }\n" +
".stamp { border:1px dashed #aaa; width:70px; height:70px; display:inline-flex; align-items:center; justify-content:center; font-size:9pt; color:#aaa; }\n" +
"</style>\n" +
"</head>\n" +
"<body>\n" +
"<div class='wrap'>\n" +

"<h1>ШАРТНОМАИ ХАРИД-ФУРӮШ</h1>\n" +
"<h2>хонаи истиқоматӣ</h2>\n" +
"<div class='cid'>№ " + (d.contractId||"") + " · " + fd(d.contractDate) + "</div>\n" +

"<div class='stitle'>1. ТАРАФҲОИ ШАРТНОМА</div>\n" +
"<p><b>Фурӯшанда:</b> ҶДММ «Бурҷи Бохтар», дар асоси Оинномаи ширкат амал мекунад.</p>\n" +
"<p><b>Харидор:</b> " + (d.clientName||"") +
  (d.clientPassport ? ", паспорт: " + d.clientPassport : "") +
  (d.clientPassportOrg ? ", " + d.clientPassportOrg : "") +
  (d.clientPassportDate ? ", " + fd(d.clientPassportDate) : "") +
  (d.clientDob ? ", т.т.: " + d.clientDob : "") +
  (d.clientAddress ? ", суроға: " + d.clientAddress : "") +
  (d.clientPhone ? ", тел.: " + d.clientPhone : "") + ".</p>\n" +

"<div class='stitle'>2. МАВЗӮИ ШАРТНОМА</div>\n" +
"<table class='t'>\n" +
"<tr><td>Лоиҳа:</td><td>" + (d.projectName||"") + "</td></tr>\n" +
"<tr><td>Суроға:</td><td>" + (d.projectLocation||"") + "</td></tr>\n" +
"<tr><td>Рақами хона:</td><td>№ " + d.aptNumber + "</td></tr>\n" +
(d.floor ? "<tr><td>Ошёна:</td><td>" + d.floor + "</td></tr>\n" : "") +
(d.section ? "<tr><td>Подъезд:</td><td>" + d.section + "</td></tr>\n" : "") +
"<tr><td>Майдони умумӣ:</td><td>" + d.area + " м²</td></tr>\n" +
"<tr><td>Шумораи хонаҳо:</td><td>" + d.rooms + "</td></tr>\n" +
"<tr><td>Санаи борхат:</td><td>" + fd(d.deliveryDate) + "</td></tr>\n" +
"</table>\n" +

"<div class='stitle'>3. НАРХ ВА ТАРТИБИ ПАРДОХТ</div>\n" +
"<div class='total'>" + fm(total, cur) + "<br><span style='font-size:10pt;font-weight:normal'>(" + totalWords + ")</span></div>\n" +

"<table class='pt'>\n" +
"<tr><th>№</th><th>Нишондод</th><th>Маблағ</th></tr>\n" +
"<tr><td>1</td><td>Нарх барои 1 м²</td><td>" + fm(pps, cur) + "</td></tr>\n" +
(isInstall ?
  "<tr><td>2</td><td>Пешпардохт (" + (d.downPct||30) + "%)</td><td>" + fm(down, cur) + "</td></tr>\n" +
  "<tr><td>3</td><td>Боқимонда</td><td>" + fm(total - down, cur) + "</td></tr>\n" +
  "<tr><td>4</td><td>Мӯҳлат</td><td>" + (d.months||12) + " моҳ</td></tr>\n" +
  "<tr><td>5</td><td>Пардохти моҳона</td><td>" + fm(mon, cur) + "</td></tr>\n"
:
  "<tr><td>2</td><td>Намуди пардохт</td><td>Пурра (яквақта)</td></tr>\n"
) +
"</table>\n" +

"<div class='stitle'>4. ӮҲДАДОРИҲО</div>\n" +
"<p>а) Фурӯшанда хонаро то " + fd(d.deliveryDate) + " ба Харидор супорад.</p>\n" +
"<p>б) Харидор пардохтро мувофиқи тартиби муқарраршуда — " + payText + " — иҷро намояд.</p>\n" +
"<p>в) Тарафҳо ӯҳдадоранд ба ҳамдигар дар бораи тағйироти марбут хабар диҳанд.</p>\n" +

"<div class='stitle'>5. ҲАЛЛИ БАҲСҲО</div>\n" +
"<p>Баҳсҳо тавассути музокира ва дар сурати мувофиқа нарасидан — тавассути судҳои ҶТ ҳал карда мешаванд.</p>\n" +

"<div class='stitle'>6. ИМЗОИ ТАРАФҲО</div>\n" +
"<div class='sigs'>\n" +
"<div><p><b>ФУРӮШАНДА:</b></p><p>ҶДММ «Бурҷи Бохтар»</p><p>Директор: Сафарализода У.А.</p><p>Тел: +992 10 300-50-03</p><div class='sline'></div><p>Имзо: ______________</p><div class='stamp'>М.П.</div></div>\n" +
"<div><p><b>ХАРИДОР:</b></p><p>" + (d.clientName||"") + "</p>" +
  (d.clientAddress ? "<p>" + d.clientAddress + "</p>" : "") +
  (d.clientPhone ? "<p>Тел: " + d.clientPhone + "</p>" : "") +
  "<div class='sline'></div><p>Имзо: ______________</p></div>\n" +
"</div>\n" +

"</div>\n" +
"</body>\n" +
"</html>";
}
