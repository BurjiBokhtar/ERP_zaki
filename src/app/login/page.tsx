"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
import type { ModuleKey } from "@/lib/authStore";

// ── Role-based home page ──────────────────────────────────
function getHomePage(user: any): string {
  if (!user) return "/";
  const role = user.role;
  if (role === "admin" || role === "office" || role === "viewer") return "/";
  if (role === "production") return "/production";
  if (role === "warehouse")  return "/warehouse";
  if (role === "finance")    return "/finance";
  if (role === "agent")      return "/agent";
  const ORDER: { path: string; mod: ModuleKey }[] = [
    { path: "/production", mod: "production" },
    { path: "/warehouse",  mod: "warehouse"  },
    { path: "/tasks",      mod: "tasks"      },
    { path: "/finance",    mod: "finance"    },
    { path: "/crm",        mod: "crm"        },
  ];
  const levels = ["none","view","edit","admin"];
  const access = user.access ?? {};
  for (const { path, mod } of ORDER) {
    if (levels.indexOf(access[mod] ?? "none") >= levels.indexOf("view")) return path;
  }
  return "/";
}

// ── Time-based theme ──────────────────────────────────────
type WeatherType = "sunny"|"cloudy"|"rain"|"snow"|"night";

interface SceneTheme {
  sky: string;
  sunColor: string; sunShadow: string; sunTop: string; sunLeft: string; sunSize: number;
  bldColor: string; bldBorder: string;
  winLit: number[]; winLitColor: string;
  groundColor: string; snowHeight: number;
  cloudColor: string;
  btnColor: string;
  title: string;
  particles: "rain"|"snow"|"stars"|null;
}

const SCENE_THEMES: Record<WeatherType, SceneTheme> = {
  sunny: {
    sky: "linear-gradient(180deg,#0369a1 0%,#0284c7 40%,#38bdf8 75%,#bae6fd 100%)",
    sunColor:"#fef08a", sunShadow:"0 0 40px #fbbf24,0 0 80px #fde047", sunTop:"15%", sunLeft:"60%", sunSize:52,
    bldColor:"#2d3748", bldBorder:"#4a5568",
    winLit:[2,5,9,13], winLitColor:"rgba(186,230,253,0.8)",
    groundColor:"#1e293b", snowHeight:0,
    cloudColor:"rgba(255,255,255,0.25)",
    btnColor:"#0369a1", title:"Рӯзи нек · Хуш омадед",
    particles: null,
  },
  cloudy: {
    sky: "linear-gradient(180deg,#374151 0%,#4b5563 50%,#6b7280 100%)",
    sunColor:"rgba(255,255,200,0.2)", sunShadow:"none", sunTop:"20%", sunLeft:"45%", sunSize:38,
    bldColor:"#1f2937", bldBorder:"#374151",
    winLit:[1,4,7,11], winLitColor:"rgba(253,230,138,0.7)",
    groundColor:"#111827", snowHeight:0,
    cloudColor:"rgba(200,200,200,0.55)",
    btnColor:"#374151", title:"Абрнок · Хуш омадед",
    particles: null,
  },
  rain: {
    sky: "linear-gradient(180deg,#1e293b 0%,#263244 50%,#334155 100%)",
    sunColor:"transparent", sunShadow:"none", sunTop:"10%", sunLeft:"50%", sunSize:0,
    bldColor:"#0f172a", bldBorder:"#1e293b",
    winLit:[0,3,6,8,10,12], winLitColor:"rgba(253,230,138,0.9)",
    groundColor:"#0a0f1a", snowHeight:0,
    cloudColor:"rgba(100,116,139,0.75)",
    btnColor:"#1e3a5f", title:"Борон · Хуш омадед",
    particles: "rain",
  },
  snow: {
    sky: "linear-gradient(180deg,#1e1e2e 0%,#2d2d44 50%,#3d3d55 100%)",
    sunColor:"rgba(200,200,255,0.15)", sunShadow:"none", sunTop:"15%", sunLeft:"40%", sunSize:32,
    bldColor:"#1a1a2e", bldBorder:"#2d2d42",
    winLit:[0,2,4,6,8,10,12,13], winLitColor:"rgba(253,230,138,1)",
    groundColor:"#e2e8f0", snowHeight:18,
    cloudColor:"rgba(226,232,240,0.45)",
    btnColor:"#1e1e4e", title:"Барф · Хуш омадед",
    particles: "snow",
  },
  night: {
    sky: "linear-gradient(180deg,#000005 0%,#05050f 40%,#0a0a1f 70%,#0f0f30 100%)",
    sunColor:"#e2e8f0", sunShadow:"0 0 15px rgba(226,232,240,0.4),0 0 40px rgba(148,163,184,0.2)", sunTop:"22%", sunLeft:"28%", sunSize:36,
    bldColor:"#0a0a1a", bldBorder:"#1a1a30",
    winLit:[0,1,2,3,5,6,8,9,11,12,13], winLitColor:"#fbbf24",
    groundColor:"#050508", snowHeight:0,
    cloudColor:"rgba(30,30,60,0.5)",
    btnColor:"#1e1b4b", title:"Шаб · Хуш омадед",
    particles: "stars",
  },
};

// ── Main Page ─────────────────────────────────────────────
export default function LoginPage() {
  const [email, setEmail]       = useState("");
  const [pass, setPass]         = useState("");
  const [showPass, setShowPass] = useState(false);
  const [error, setError]       = useState("");
  const [attempts, setAttempts] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [weather, setWeather]   = useState<WeatherType>("sunny");
  const [temp, setTemp]         = useState("");
  const [weatherDesc, setWeatherDesc] = useState("Душанбе");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef   = useRef<number>(0);

  const { login, isLoggedIn, currentUser, isLockedOut, lockoutUntil } = useAuthStore();
  const router = useRouter();

  // Rehydrate store
  useEffect(() => { useAuthStore.persist.rehydrate(); }, []);

  // Redirect if already logged in
  useEffect(() => {
    if (isLoggedIn && currentUser) router.replace(getHomePage(currentUser));
  }, [isLoggedIn, currentUser]);

  // Lockout countdown
  useEffect(() => {
    if (!isLockedOut || !lockoutUntil) return;
    const update = () => setCountdown(Math.max(0, Math.ceil((lockoutUntil - Date.now()) / 1000)));
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [isLockedOut, lockoutUntil]);

  // Load real weather from wttr.in
  useEffect(() => {
    const h = new Date().getHours();
    // Default by time
    let def: WeatherType = "sunny";
    if (h >= 21 || h < 5) def = "night";
    else if (h >= 17) def = "cloudy";
    setWeather(def);

    fetch("https://wttr.in/Dushanbe?format=j1")
      .then(r => r.json())
      .then(d => {
        const cur = d.current_condition[0];
        const t   = cur.temp_C;
        const code = +cur.weatherCode;
        setTemp(`${t}°C`);
        setWeatherDesc(cur.weatherDesc[0].value);

        let wkey: WeatherType = "sunny";
        if (code >= 200 && code < 600) wkey = "rain";
        else if (code >= 600 && code < 700) wkey = "snow";
        else if (code >= 801) wkey = "cloudy";
        if (h >= 21 || h < 5) wkey = "night";
        setWeather(wkey);
      })
      .catch(() => {}); // keep default
  }, []);

  // Canvas particle animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const theme = SCENE_THEMES[weather];
    let drops:  {x:number;y:number;speed:number;len:number;op:number}[]  = [];
    let flakes: {x:number;y:number;r:number;speed:number;drift:number;op:number}[] = [];
    let stars:  {x:number;y:number;r:number;op:number;tw:number}[] = [];

    const W = canvas.width  = canvas.offsetWidth  || 400;
    const H = canvas.height = canvas.offsetHeight || 500;

    if (theme.particles === "rain") {
      for (let i = 0; i < 120; i++)
        drops.push({x:Math.random()*W, y:Math.random()*H, speed:8+Math.random()*6, len:12+Math.random()*8, op:0.3+Math.random()*0.4});
    }
    if (theme.particles === "snow") {
      for (let i = 0; i < 80; i++)
        flakes.push({x:Math.random()*W, y:Math.random()*H, r:1.5+Math.random()*2.5, speed:1+Math.random()*1.5, drift:Math.random()*6, op:0.5+Math.random()*0.5});
    }
    if (theme.particles === "stars") {
      for (let i = 0; i < 100; i++)
        stars.push({x:Math.random()*W, y:Math.random()*H*0.7, r:0.5+Math.random()*1.5, op:0.3+Math.random()*0.7, tw:Math.random()*Math.PI*2});
    }

    if (!theme.particles) { ctx.clearRect(0,0,W,H); return; }

    function draw() {
      ctx!.clearRect(0,0,W,H);
      drops.forEach(d => {
        ctx!.beginPath(); ctx!.strokeStyle=`rgba(147,197,253,${d.op})`; ctx!.lineWidth=1;
        ctx!.moveTo(d.x,d.y); ctx!.lineTo(d.x-2,d.y+d.len); ctx!.stroke();
        d.y+=d.speed; d.x-=1;
        if(d.y>H){d.y=-d.len;d.x=Math.random()*W;}
      });
      flakes.forEach(s => {
        ctx!.beginPath(); ctx!.arc(s.x,s.y,s.r,0,Math.PI*2);
        ctx!.fillStyle=`rgba(226,232,240,${s.op})`; ctx!.fill();
        s.y+=s.speed; s.x+=Math.sin(s.drift+=0.02)*0.5;
        if(s.y>H){s.y=-5;s.x=Math.random()*W;}
      });
      stars.forEach(s => {
        const op=0.3+0.5*Math.abs(Math.sin(s.tw+=0.02));
        ctx!.beginPath(); ctx!.arc(s.x,s.y,s.r,0,Math.PI*2);
        ctx!.fillStyle=`rgba(255,255,255,${op})`; ctx!.fill();
      });
      animRef.current = requestAnimationFrame(draw);
    }
    draw();
    return () => cancelAnimationFrame(animRef.current);
  }, [weather]);

  // Login handler
  const tryLogin = () => {
    if (countdown > 0) return;
    setError("");
    const result = login(email.trim(), pass);
    if (result === "ok") {
      const user = useAuthStore.getState().currentUser;
      router.replace(getHomePage(user));
    } else if (result === "locked") {
      // handled by countdown effect
    } else {
      setError("Логин ё парол нодуруст аст");
      setAttempts(a => a + 1);
    }
  };

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;
  const locked  = countdown > 0;
  const theme   = SCENE_THEMES[weather];

  // Building window indices that are lit
  const litWins = theme.winLit;

  const inp: React.CSSProperties = {
    width:"100%", padding:"10px 13px",
    border:"1px solid #eee", borderRadius:9,
    fontSize:12, color:"#0f0f0f", background:"#fafafa",
    outline:"none", marginBottom:12,
  };

  return (
    <div style={{minHeight:"100vh", background:"#f0f0ee", display:"flex", alignItems:"center", justifyContent:"center", padding:16}}>
      <div style={{
        display:"grid", gridTemplateColumns:"1fr 1fr",
        width:"100%", maxWidth:820,
        borderRadius:20, overflow:"hidden",
        boxShadow:"0 8px 48px rgba(0,0,0,0.18)",
      }}>

        {/* ── LEFT: Building scene ── */}
        <div style={{position:"relative", overflow:"hidden", minHeight:520, background:theme.sky, transition:"background 1.2s"}}>

          {/* Canvas particles */}
          <canvas ref={canvasRef} style={{position:"absolute", inset:0, zIndex:3, pointerEvents:"none", width:"100%", height:"100%"}}/>

          {/* Sun / Moon */}
          {theme.sunSize > 0 && (
            <div style={{
              position:"absolute", borderRadius:"50%", zIndex:1, transition:"all 1s",
              width:theme.sunSize, height:theme.sunSize,
              background:theme.sunColor, boxShadow:theme.sunShadow,
              top:theme.sunTop, left:theme.sunLeft,
            }}/>
          )}

          {/* Clouds */}
          <div style={{position:"absolute", top:0, left:0, right:0, zIndex:2}}>
            {[{w:90,l:"8%",t:45},{w:60,l:"40%",t:28},{w:75,l:"65%",t:55},{w:100,l:"5%",t:30,o:.6}].map((c,i)=>(
              <div key={i} style={{
                position:"absolute", borderRadius:50,
                height:22, width:c.w, left:c.l, top:c.t,
                background:theme.cloudColor, opacity:(c as any).o??1,
                transition:"background 1s",
              }}/>
            ))}
          </div>

          {/* Buildings */}
          <div style={{position:"absolute", bottom:50, left:0, right:0, zIndex:2, display:"flex", alignItems:"flex-end", justifyContent:"center", gap:3, padding:"0 8px"}}>
            {[
              {w:42,h:160, wins:[{t:14,l:7},{t:14,l:21},{t:28,l:7},{t:42,l:21},{t:56,l:7},{t:70,l:21}]},
              {w:58,h:270, wins:[{t:12,l:7},{t:12,l:22},{t:12,l:38},{t:26,l:7},{t:26,l:38},{t:40,l:22},{t:54,l:7},{t:54,l:38},{t:68,l:22},{t:82,l:7},{t:96,l:38},{t:110,l:22},{t:124,l:7}], spire:true},
              {w:48,h:210, wins:[{t:14,l:7},{t:14,l:24},{t:28,l:7},{t:42,l:24},{t:56,l:7},{t:70,l:24},{t:84,l:7}]},
              {w:33,h:130, wins:[{t:14,l:6},{t:28,l:17},{t:42,l:6},{t:56,l:17}]},
              {w:52,h:190, wins:[{t:14,l:7},{t:14,l:26},{t:28,l:7},{t:42,l:26},{t:56,l:7},{t:70,l:26},{t:84,l:7}]},
            ].map((b,bi) => {
              let winIdx = 0;
              // offset win index by previous buildings
              const prevWins = [0,6,13,20,24];
              const offset = prevWins[bi] || 0;
              return (
                <div key={bi} style={{
                  position:"relative", width:b.w, height:b.h,
                  background:theme.bldColor,
                  border:`1px solid ${theme.bldBorder}`, borderBottom:"none",
                  borderRadius:"3px 3px 0 0", flexShrink:0, transition:"all 1s",
                }}>
                  {/* Floor lines */}
                  <div style={{position:"absolute",inset:0,background:"repeating-linear-gradient(0deg,transparent,transparent 14px,rgba(0,0,0,.12) 14px,rgba(0,0,0,.12) 15px)"}}/>
                  <div style={{position:"absolute",inset:0,background:"repeating-linear-gradient(90deg,transparent,transparent 10px,rgba(0,0,0,.08) 10px,rgba(0,0,0,.08) 11px)"}}/>
                  {/* Spire */}
                  {(b as any).spire && (
                    <div style={{position:"absolute",top:-14,left:"50%",transform:"translateX(-50%)",width:8,height:14,background:theme.bldBorder,borderRadius:"2px 2px 0 0"}}/>
                  )}
                  {/* Windows */}
                  {b.wins.map((w,wi) => {
                    const globalIdx = offset + wi;
                    const isLit = litWins.includes(globalIdx);
                    return (
                      <div key={wi} style={{
                        position:"absolute", top:w.t, left:w.l,
                        width:wi<3?8:7, height:5, borderRadius:1,
                        background: isLit ? theme.winLitColor : "rgba(0,0,0,0)",
                        opacity: isLit ? 1 : 0.1,
                        transition:"all 0.8s",
                      }}/>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Snow ground */}
          {theme.snowHeight > 0 && (
            <div style={{position:"absolute", bottom:50, left:0, right:0, height:theme.snowHeight, background:"#e2e8f0", borderRadius:"50%", zIndex:2, transition:"height 1s"}}/>
          )}

          {/* Ground */}
          <div style={{position:"absolute", bottom:0, left:0, right:0, height:50, background:theme.groundColor, zIndex:2, transition:"background 1s"}}/>

          {/* Logo top-left */}
          <div style={{position:"absolute", top:16, left:16, zIndex:5, display:"flex", alignItems:"center", gap:8}}>
            <div style={{width:34,height:34,background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.2)",borderRadius:9,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16}}>🏢</div>
            <span style={{fontSize:12,fontWeight:600,color:"#fff",textShadow:"0 1px 4px rgba(0,0,0,0.5)"}}>Бурҷи Бохтар</span>
          </div>

          {/* Weather top-right */}
          <div style={{position:"absolute", top:14, right:14, zIndex:5, textAlign:"right"}}>
            <div style={{fontSize:20,fontWeight:600,color:"#fff",textShadow:"0 1px 6px rgba(0,0,0,0.5)",lineHeight:1}}>
              {temp || ""}
            </div>
            <div style={{fontSize:10,color:"rgba(255,255,255,0.7)",marginTop:2,textShadow:"0 1px 3px rgba(0,0,0,0.5)"}}>
              {weatherDesc}
            </div>
          </div>

          {/* Bottom overlay */}
          <div style={{position:"absolute",bottom:0,left:0,right:0,padding:"28px 22px",background:"linear-gradient(0deg,rgba(0,0,0,0.75) 0%,transparent 100%)",zIndex:4}}>
            <div style={{fontSize:9,color:"rgba(255,255,255,0.5)",letterSpacing:"0.12em",textTransform:"uppercase",marginBottom:5}}>
              ҶДММ «Бурҷи Бохтар» · Душанбе
            </div>
            <div style={{fontSize:18,fontWeight:600,color:"#fff",lineHeight:1.2,marginBottom:3}}>
              {theme.title}
            </div>
            <div style={{fontSize:11,color:"rgba(255,255,255,0.4)"}}>
              Низоми идоракунии корпоративӣ
            </div>
          </div>
        </div>

        {/* ── RIGHT: Login form ── */}
        <div style={{background:"#fff", padding:"48px 40px", display:"flex", flexDirection:"column", justifyContent:"center"}}>
          <div style={{fontSize:22,fontWeight:600,color:"#0f0f0f",marginBottom:4}}>Хуш омадед</div>
          <div style={{fontSize:13,color:"#999",marginBottom:30}}>Ворид шавед ба суратҳисоби худ</div>

          {/* Lockout */}
          {locked && (
            <div style={{background:"#fffbeb",border:"1px solid #fcd34d",borderRadius:12,padding:"12px 16px",marginBottom:20,textAlign:"center"}}>
              <div style={{fontSize:13,fontWeight:600,color:"#92400e",marginBottom:4}}>⏱ Ҳисоб қулфшуда</div>
              <div style={{fontSize:22,fontWeight:700,color:"#b45309",fontFamily:"monospace"}}>
                {minutes}:{String(seconds).padStart(2,"0")}
              </div>
              <div style={{fontSize:11,color:"#b45309",marginTop:4}}>3 кӯшиши нодуруст — 30 дақиқа интизор шавед</div>
            </div>
          )}

          {/* Error */}
          {error && !locked && (
            <div style={{background:"#fef2f2",border:"1px solid #fecaca",borderRadius:12,padding:"10px 14px",marginBottom:16,fontSize:12,color:"#dc2626",display:"flex",alignItems:"center",gap:8}}>
              🔒 {error}
              {attempts > 0 && attempts < 3 && (
                <div style={{display:"flex",gap:4,marginLeft:"auto"}}>
                  {[1,2,3].map(i=>(
                    <div key={i} style={{width:8,height:8,borderRadius:"50%",background:i<=attempts?"#dc2626":"#e5e7eb"}}/>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Email */}
          <label style={{display:"block",fontSize:10,fontWeight:500,color:"#aaa",marginBottom:6,letterSpacing:"0.1em",textTransform:"uppercase"}}>Логин (Email)</label>
          <input
            type="email" value={email}
            onChange={e=>setEmail(e.target.value)}
            onKeyDown={e=>e.key==="Enter"&&tryLogin()}
            disabled={locked}
            placeholder="ном@burjibokhtar.tj"
            style={inp}
          />

          {/* Password */}
          <label style={{display:"block",fontSize:10,fontWeight:500,color:"#aaa",marginBottom:6,letterSpacing:"0.1em",textTransform:"uppercase"}}>Парол</label>
          <div style={{position:"relative",marginBottom:12}}>
            <input
              type={showPass?"text":"password"} value={pass}
              onChange={e=>setPass(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&tryLogin()}
              disabled={locked}
              placeholder="••••••••"
              style={{...inp, paddingRight:40, marginBottom:0}}
            />
            <button
              onClick={()=>setShowPass(!showPass)}
              style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:14,color:"#aaa"}}>
              {showPass?"🙈":"👁"}
            </button>
          </div>

          {/* Submit */}
          <button
            onClick={tryLogin}
            disabled={locked||!email||!pass}
            style={{
              width:"100%", padding:"12px",
              background: locked||!email||!pass ? "#e5e5e5" : theme.btnColor,
              color: locked||!email||!pass ? "#aaa" : "#fff",
              border:"none", borderRadius:10,
              fontSize:13, fontWeight:600,
              cursor: locked||!email||!pass ? "not-allowed" : "pointer",
              transition:"background 0.5s",
              marginBottom:4,
            }}>
            Вуруд кардан →
          </button>

          {/* Divider */}
          <div style={{display:"flex",alignItems:"center",gap:12,margin:"18px 0"}}>
            <div style={{flex:1,height:1,background:"#f0f0f0"}}/>
            <span style={{fontSize:11,color:"#ccc"}}>ёрдам</span>
            <div style={{flex:1,height:1,background:"#f0f0f0"}}/>
          </div>

          {/* Help */}
          <div style={{textAlign:"center",fontSize:12,color:"#bbb"}}>
            Паролро фаромӯш кардед?{" "}
            <a href="tel:+992103005003" style={{color:"#0f0f0f",fontWeight:600,textDecoration:"none"}}>
              +992 10 300-50-03
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}
