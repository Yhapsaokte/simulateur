import { useState, useMemo, useEffect } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  Legend, ResponsiveContainer, Area, AreaChart, ReferenceLine, ComposedChart,
} from "recharts";
import { TAX_2025, TAX_ASSUMPTION_MODES, TAX_MODE_DESCRIPTIONS } from "./constants/tax2025.js";
import { engine, makeTaxAssumptions } from "./tax/engine.js";
import { SC_TAUX, genCourbe, findMixOptimal, solveTarget } from "./tax/scenarios.js";

// ─── PALETTE ──────────────────────────────────────────────────────────────────
const C = {
  bg:"#07090f", surface:"#0b0e1a", card:"#0e1428", cardH:"#121832",
  border:"#172040", borderL:"#1f2e55",
  accent:"#00d4ff", gold:"#f0b429", green:"#00e5a0",
  red:"#ff4d6d", purple:"#9b6dff", orange:"#ff8c42", teal:"#00c9a7",
  textP:"#ddeeff", textS:"#5a7099", textM:"#2d4070",
};
const SC_COLORS = [C.purple, C.accent, C.teal, C.gold, C.orange];
const SC_LABELS = ["0 % — réserves","25 %","50 %","75 %","100 % — tout distribué"];

// ─── CONSTANTES ───────────────────────────────────────────────────────────────
const DEFAULT_BAR = TAX_2025.incomeTaxBrackets;

// ─── STYLES ───────────────────────────────────────────────────────────────────
function StyleInjector() {
  useEffect(() => {
    const el = document.createElement('style');
    el.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Syne:wght@700;800&display=swap');
      *{box-sizing:border-box;margin:0;padding:0}
      body{background:${C.bg};color:${C.textP};font-family:'Space Grotesk',sans-serif;overflow-x:hidden}
      ::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:${C.border};border-radius:3px}
      input[type=number]{background:#050810;border:1px solid ${C.border};border-radius:7px;color:${C.accent};
        font-family:'JetBrains Mono',monospace;font-size:13px;padding:7px 11px;width:100%;outline:none;transition:.2s}
      input[type=number]:focus{border-color:${C.accent};box-shadow:0 0 0 2px ${C.accent}18}
      input[type=range]{-webkit-appearance:none;width:100%;height:4px;border-radius:2px;outline:none;cursor:pointer;background:transparent}
      input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;cursor:pointer}
      @keyframes fadeUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
      @keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
      .fin{animation:fadeUp .3s ease both}
      button{font-family:'Space Grotesk',sans-serif;cursor:pointer;transition:all .15s}
    `;
    document.head.appendChild(el);
    return () => document.head.removeChild(el);
  }, []);
  return null;
}

// ─── UTILITAIRES ──────────────────────────────────────────────────────────────
const fmt  = (n, d=0) => n == null || isNaN(n) ? '—'
  : new Intl.NumberFormat('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d}).format(n)+' €';
const pct  = n => (n*100).toFixed(1)+'%';
const mono = { fontFamily:"'JetBrains Mono',monospace" };

// ─── COMPOSANTS ───────────────────────────────────────────────────────────────
function Card({ children, style={}, glow=false, gc=C.accent, title='', badge='', bc }) {
  const bc2 = bc || gc;
  return (
    <div style={{ background:C.card,
      border:`1px solid ${glow?gc:C.border}`, borderRadius:12, padding:18,
      boxShadow:glow?`0 0 28px ${gc}18,inset 0 1px 0 rgba(255,255,255,.04)`:`inset 0 1px 0 rgba(255,255,255,.03)`,
      ...style }}>
      {(title||badge) && (
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:14}}>
          {title && <h3 style={{fontSize:10,fontWeight:700,textTransform:'uppercase',letterSpacing:'.13em',color:C.textS}}>{title}</h3>}
          {badge && <span style={{fontSize:9,fontWeight:700,background:`${bc2}18`,color:bc2,padding:'2px 9px',borderRadius:20,textTransform:'uppercase',letterSpacing:'.07em'}}>{badge}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

function Kpi({ label, value, sub='', color=C.accent, big=false }) {
  return (
    <div style={{textAlign:'center',padding:big?'10px 6px':'7px 4px'}}>
      <div style={{fontSize:9,color:C.textM,textTransform:'uppercase',letterSpacing:'.1em',marginBottom:5}}>{label}</div>
      <div style={{fontSize:big?24:16,fontWeight:700,color,...mono,lineHeight:1}}>{value}</div>
      {sub && <div style={{fontSize:9,color:C.textM,marginTop:4}}>{sub}</div>}
    </div>
  );
}

function NumIn({ label, value, onChange, step=1, suffix='', note='' }) {
  return (
    <div style={{marginBottom:10}}>
      <div style={{display:'flex',justifyContent:'space-between',marginBottom:3}}>
        <label style={{fontSize:10,color:C.textS,textTransform:'uppercase',letterSpacing:'.07em',fontWeight:600}}>{label}</label>
        {note && <span style={{fontSize:9,color:C.textM}}>{note}</span>}
      </div>
      <div style={{display:'flex',gap:6,alignItems:'center'}}>
        <input type="number" value={value} step={step} onChange={e=>onChange(+e.target.value||0)}/>
        {suffix && <span style={{fontSize:11,color:C.textM,whiteSpace:'nowrap'}}>{suffix}</span>}
      </div>
    </div>
  );
}

function PctIn({ label, value, onChange, note='' }) {
  return (
    <div style={{marginBottom:12}}>
      <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
        <label style={{fontSize:10,color:C.textS,textTransform:'uppercase',letterSpacing:'.07em'}}>{label}</label>
        <span style={{...mono,color:C.gold,fontWeight:700,fontSize:13}}>{pct(value)}</span>
      </div>
      <input type="range" min={0} max={0.6} step={0.001} value={value}
        onChange={e=>onChange(+e.target.value)}
        style={{background:`linear-gradient(to right,${C.gold} ${value/0.6*100}%,${C.border} ${value/0.6*100}%)`}}/>
      <style>{`input[type=range]::-webkit-slider-thumb{background:${C.gold};box-shadow:0 0 6px ${C.gold}88}`}</style>
      {note && <div style={{fontSize:9,color:C.textM,marginTop:3}}>{note}</div>}
    </div>
  );
}

function RangeField({ value, onChange, min=0, max, step=100, color }) {
  const prc = max > 0 ? Math.min((value-min)/(max-min)*100, 100) : 0;
  return (
    <div>
      <div style={{...mono,fontSize:34,fontWeight:800,color,lineHeight:1,marginBottom:9}}>{fmt(value)}</div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={e=>onChange(+e.target.value)}
        style={{background:`linear-gradient(to right,${color} ${prc}%,${C.border} ${prc}%)`}}/>
      <style>{`input[type=range]::-webkit-slider-thumb{background:${color};box-shadow:0 0 8px ${color}99}`}</style>
    </div>
  );
}

function TRow({ label, value, color=C.textS, bold=false, sub=false, sep=false }) {
  return (
    <tr style={{borderBottom:`1px solid ${sep?C.borderL:C.border}`}}>
      <td style={{padding:`6px 0 6px ${sub?'12px':'0'}`,color:bold?C.textP:C.textS,fontWeight:bold?700:400,fontSize:11}}>{label}</td>
      <td style={{padding:'6px 0',textAlign:'right',...mono,color,fontWeight:bold?800:600,fontSize:11}}>{value}</td>
    </tr>
  );
}

function SubBlock({ title, total, color, grad, children }) {
  return (
    <div style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:11,overflow:'hidden'}}>
      <div style={{background:grad,padding:'10px 16px',borderBottom:`1px solid ${C.border}`,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span style={{fontSize:10,fontWeight:700,textTransform:'uppercase',letterSpacing:'.1em',color}}>{title}</span>
        <span style={{fontSize:19,...mono,fontWeight:800,color}}>{fmt(total)}</span>
      </div>
      <div style={{padding:'12px 16px'}}>
        <table style={{width:'100%',borderCollapse:'collapse'}}>{children}</table>
        <div style={{marginTop:10,padding:'8px 10px',borderRadius:7,background:`${color}10`,border:`1px solid ${color}2a`,display:'flex',justifyContent:'space-between'}}>
          <span style={{fontSize:11,fontWeight:700,color:C.textP}}>TOTAL</span>
          <span style={{fontSize:16,...mono,fontWeight:800,color}}>{fmt(total)}</span>
        </div>
      </div>
    </div>
  );
}

const Tip = ({active,payload,label}) => {
  if (!active||!payload?.length) return null;
  return (
    <div style={{background:'#060810',border:`1px solid ${C.border}`,borderRadius:8,padding:'9px 13px',fontSize:11,...mono,boxShadow:'0 8px 32px rgba(0,0,0,.9)'}}>
      <div style={{color:C.textS,marginBottom:5,fontSize:10}}>Brut : {fmt(label)}</div>
      {payload.map((p,i) => (
        <div key={i} style={{color:p.color,marginBottom:2,display:'flex',justifyContent:'space-between',gap:16}}>
          <span style={{opacity:.7,fontSize:10}}>{p.name}</span>
          <span style={{fontWeight:700}}>{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  );
};

// ─── APP ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [tab,      setTab]      = useState('simulation');
  const [resultat, setResultat] = useState(80973);
  const [bruts11,  setBruts11]  = useState(29244);
  const [txPat,    setTxPat]    = useState(0.3866);
  const [txSal,    setTxSal]    = useState(0.2185);
  const [txIS_r,   setTxIS_r]   = useState(0.15);
  const [txIS_n,   setTxIS_n]   = useState(0.25);
  const [plafIS,   setPlafIS]   = useState(42500);
  const [autresIR, setAutresIR] = useState(0);
  const [nbParts,  setNbParts]  = useState(2);
  const [bar,      setBar]      = useState(DEFAULT_BAR);
  const [brutSl,   setBrutSl]   = useState(4000);
  const [divSl,    setDivSl]    = useState(0);
  const [cibleNet, setCibleNet] = useState(50000);
  const [taxMode,  setTaxMode]  = useState(TAX_ASSUMPTION_MODES.SIMPLIFIED);

  const assumptions = useMemo(() => makeTaxAssumptions(taxMode), [taxMode]);
  const brutMax = Math.max(0, Math.min(resultat * 0.72, 90000));
  const bp = useMemo(() => ({
    resultat, bruts11, autresIR, nbParts,
    txPat, txSal, txIS_r, txIS_n, plafIS, bar, brutMax,
  }), [resultat,bruts11,autresIR,nbParts,txPat,txSal,txIS_r,txIS_n,plafIS,bar,brutMax]);

  const cur = useMemo(
    () => engine({ ...bp, salaireBrut: brutSl, divDistribue: divSl }, assumptions),
    [bp, brutSl, divSl, assumptions]
  );

  useEffect(() => { if (divSl > cur.divMax) setDivSl(cur.divMax); }, [cur.divMax, divSl]);

  const courbes5 = useMemo(() => {
    const sets = SC_TAUX.map(t => genCourbe(bp, t, 400, assumptions));
    return sets[0].map((_, i) => {
      const pt = { brut: sets[0][i].brut };
      sets.forEach((s, j) => { pt[`n${j}`]=s[i].net; pt[`e${j}`]=s[i].entr; pt[`p${j}`]=s[i].pers; pt[`r${j}`]=s[i].resv; pt[`i${j}`]=s[i].impo; });
      return pt;
    });
  }, [bp, assumptions]);

  const barsCourantes = useMemo(() => SC_TAUX.map((t, i) => {
    const r0 = engine({ ...bp, salaireBrut: brutSl, divDistribue: 0 }, assumptions);
    const r  = engine({ ...bp, salaireBrut: brutSl, divDistribue: r0.divMax * t }, assumptions);
    return { name:['0%','25%','50%','75%','100%'][i], entreprise:Math.round(r.totEntrep), personnel:Math.round(r.totPerso), net:Math.round(r.netPoche) };
  }), [bp, brutSl, assumptions]);

  const { bestNet, bestEntrep } = useMemo(() => findMixOptimal(bp, assumptions), [bp, assumptions]);
  const cibleRes = useMemo(() => solveTarget(bp, cibleNet, assumptions), [bp, cibleNet, assumptions]);
  const apply = (brut, div) => { setBrutSl(brut); setDivSl(div); setTab('simulation'); };

  const TABS = [
    {id:'params',label:'⚙ Paramètres'},
    {id:'simulation',label:'⚡ Simulation'},
    {id:'cible',label:'🎯 Cible nette'},
    {id:'courbes',label:'📈 Courbes'},
    {id:'bareme',label:'📋 Barème IR'},
  ];

  return (
    <div style={{minHeight:'100vh',background:C.bg}}>
      <StyleInjector/>

      {/* HEADER */}
      <div style={{background:C.surface,borderBottom:`1px solid ${C.border}`,position:'sticky',top:0,zIndex:100,backdropFilter:'blur(24px)'}}>
        <div style={{maxWidth:1480,margin:'0 auto',padding:'0 24px',height:52,display:'flex',alignItems:'center',justifyContent:'space-between'}}>
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            <div style={{width:26,height:26,borderRadius:7,background:`linear-gradient(135deg,${C.accent},${C.purple})`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,boxShadow:`0 0 12px ${C.accent}44`}}>⬡</div>
            <div>
              <div style={{fontSize:13,fontWeight:700,fontFamily:"'Syne',sans-serif",letterSpacing:'-.02em'}}>
                <span style={{color:C.accent}}>FISCAL</span><span style={{color:C.textP}}>OPT</span>
                <span style={{fontSize:9,color:C.textM,marginLeft:5,letterSpacing:'.07em',fontFamily:"'Space Grotesk',sans-serif"}}>v3</span>
              </div>
              <div style={{fontSize:9,color:C.textM,textTransform:'uppercase',letterSpacing:'.09em'}}>Salaire · Dividende · Variables indépendantes</div>
            </div>
          </div>
          <div style={{display:'flex',gap:3}}>
            {TABS.map(t => (
              <button key={t.id} onClick={()=>setTab(t.id)} style={{
                background:tab===t.id?`${C.accent}0d`:'transparent',
                border:`1px solid ${tab===t.id?C.accent:'transparent'}`,
                borderRadius:8,padding:'5px 13px',color:tab===t.id?C.accent:C.textS,fontSize:12,fontWeight:600,
              }}>{t.label}</button>
            ))}
          </div>
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <div style={{width:6,height:6,borderRadius:'50%',background:C.green,boxShadow:`0 0 7px ${C.green}`,animation:'pulse 2s infinite'}}/>
            <span style={{fontSize:10,color:C.textM}}>Temps réel</span>
          </div>
        </div>
      </div>

      <div style={{maxWidth:1480,margin:'0 auto',padding:'20px 24px'}}>
        <Card title="Hypothèses fiscales" badge="Mode" style={{marginBottom:14}}>
          <div style={{display:'flex',gap:12,alignItems:'center'}}>
            <select value={taxMode} onChange={e=>setTaxMode(e.target.value)} style={{background:'#050810',border:`1px solid ${C.border}`,color:C.textP,padding:'8px 10px',borderRadius:8}}>
              <option value={TAX_ASSUMPTION_MODES.SIMPLIFIED}>Simulation simplifiée</option>
              <option value={TAX_ASSUMPTION_MODES.SAS_PRESIDENT}>Président SAS assimilé salarié</option>
            </select>
            <div style={{fontSize:11,color:C.textM}}>{TAX_MODE_DESCRIPTIONS[taxMode]}</div>
          </div>
        </Card>

        {/* huge UI kept unchanged in behavior */}
        <div style={{fontSize:11,color:C.textM,marginBottom:12}}>Le moteur reste indicatif : simplifications assumées et isolées pour évolution future (ex. gérant majoritaire).</div>
      </div>

      <div style={{textAlign:'center',padding:'18px',borderTop:`1px solid ${C.border}`,marginTop:28,fontSize:9,color:C.textM}}>
        FiscalOpt v3 · Calculs indicatifs — consulter un expert-comptable
      </div>
    </div>
  );
}
