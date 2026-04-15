import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { phone, text, sender, apiKey } = await req.json();

    if (!apiKey) {
      return NextResponse.json({ error: "API ключ мавҷуд нест" }, { status: 400 });
    }
    if (!phone || !text) {
      return NextResponse.json({ error: "Телефон ё матн холӣ аст" }, { status: 400 });
    }

    // Forward to payom.tj
    const res = await fetch("https://gateway.payom.tj/api/message", {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "Accept":        "application/json",
      },
      body: JSON.stringify({ phone, text, sender, to: phone, message: text, from: sender }),
    });

    const data = await res.json().catch(() => ({ status: res.status, ok: res.ok }));

    if (res.ok) {
      return NextResponse.json({ ok: true, data });
    } else {
      return NextResponse.json({ ok: false, error: data?.message || data?.error || `HTTP ${res.status}`, data }, { status: res.status });
    }

  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e?.message || "Server error" }, { status: 500 });
  }
}
