import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { phone, text, sender, apiKey } = await req.json();

    if (!apiKey) return NextResponse.json({ ok: false, error: "API ключ мавҷуд нест" }, { status: 400 });
    if (!phone || !text) return NextResponse.json({ ok: false, error: "Телефон ё матн холӣ аст" }, { status: 400 });

    // Format: +992XXXXXXXXX (with +)
    let p = phone.replace(/\D/g, "");
    if (p.startsWith("00")) p = p.slice(2);
    if (p.startsWith("0"))  p = "992" + p.slice(1);
    if (p.length === 9)     p = "992" + p;
    const telephone = "+" + p; // → +992XXXXXXXXX

    const res = await fetch("https://gateway.payom.tj/api/message", {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Accept":        "application/json",
        "Authorization": `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        telephone:  telephone,
        text:       text,
        senderName: sender || "BurjiBohtar",
        type:       "SMS",
      }),
    });

    const data = await res.json().catch(() => ({ status: res.status }));

    if (res.ok || res.status === 201) {
      return NextResponse.json({ ok: true, data });
    }
    return NextResponse.json(
      { ok: false, error: data?.message || data?.error || `HTTP ${res.status}`, data },
      { status: res.status }
    );

  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Server error" }, { status: 500 });
  }
}
