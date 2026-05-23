import { useState, useMemo, useCallback, useEffect } from 'react'
import { load, save, clearAll } from './storage'

type HolderType = 'founder'|'common'|'option_active'|'option_pending'|'boa'|'scab'|'investor'|'preferred'
type ShareType = 'common'|'option'|'preferred'
type CertStatus = 'issued'|'cancelled'|'transferred'
type ValuationMethod = 'income'|'market'|'asset'|'backsolve'
type PrefType = 'non_participating'|'participating'|'participating_capped'
type AntiDilType = 'none'|'broad_weighted'|'narrow_weighted'|'full_ratchet'

interface Holder {
  id:string; name:string; type:HolderType; shareType:ShareType; shares:number
  issueDate:string; vestingSchedule?:string; vestingStart?:string; vestingCliff?:number
  vestingTotal?:number; exercisePrice?:number; notes?:string; role?:string
  institution?:string; email?:string; certIds?:string[]
  prefType?:PrefType; liquidationPref?:number; prefMultiple?:number
  antiDil?:AntiDilType; conversionRatio?:number; originalIssuePx?:number
}
interface Certificate {
  id:string; certNumber:string; holderId:string; holderName:string; shareType:ShareType
  shares:number; issueDate:string; exercisePrice?:number; status:CertStatus
  cancelDate?:string; cancelReason?:string; transferTo?:string; boardResolution?:string
  vestingSchedule?:string; notes?:string; signedBy:string[]
}
interface ExerciseEvent {
  id:string; date:string; holderId:string; holderName:string; optionsExercised:number
  exercisePrice:number; totalPaid:number; newCertNumber:string; cancelledOptCertId:string; notes:string
}
interface TransferEvent {
  id:string; date:string; fromHolderName:string; toHolderName:string; toHolderEmail:string
  shares:number; consideration:number; cancelledCertNum:string; newCertNumber:string
  transferType:'gift'|'sale'|'estate'|'pledge'; notes:string
}
interface PreferredClass {
  id:string; name:string; shares:number; originalIssuePx:number; prefType:PrefType
  liquidationPref:number; prefMultiple:number; antiDil:AntiDilType; conversionRatio:number
  votesPerShare:number; notes:string
}
interface ValuationRecord {
  id:string; date:string; fmv:number; method:ValuationMethod; firmName:string
  reportRef:string; validUntil:string; notes:string; fdSharesAtDate:number
  impliedValuation:number; safeHarbor:boolean; approvedBy:string[]
  status:'draft'|'approved'|'expired'; keyAssumptions:string
}
interface BoardResolution {
  id:string; date:string; title:string; type:string; description:string
  approvedBy:string[]; status:'draft'|'adopted'; notes:string
}
interface Round {
  id:string; name:string; date:string; newShares:number; pricePerShare:number
  totalRaised:number; investors:string; status:'completed'|'projected'; preMoneyValuation?:number
}
interface AuditEntry {
  id:string; date:string; action:string; entity:string; details:string; performedBy:string
}

const NAVY='#0D2137'; const BLUE='#1A5276'; const GREEN='#1E8449'
const TC:Record<HolderType,{bg:string;text:string;label:string}> = {
  founder:{bg:'#E6F1FB',text:'#0C447C',label:'Founder'},
  common:{bg:'#F1EFE8',text:'#444441',label:'Common'},
  option_active:{bg:'#E1F5EE',text:'#085041',label:'Options (active)'},
  option_pending:{bg:'#FAEEDA',text:'#633806',label:'Options (pending)'},
  boa:{bg:'#EEEDFE',text:'#3C3489',label:'BOA'},
  scab:{bg:'#E1F5EE',text:'#085041',label:'SCAB'},
  investor:{bg:'#FCEBEB',text:'#791F1F',label:'Investor'},
  preferred:{bg:'#FBEAF0',text:'#72243E',label:'Preferred'},
}

const IH:Holder[] = [
  {id:'1',name:'Edwin (Eddie) Bannerman-Menson',type:'founder',shareType:'common',shares:2514286,issueDate:'2015-01-01',role:'Co-Founder & CEO',vestingSchedule:'Fully vested',email:'eddie@bannermanmenson.com'},
  {id:'2',name:'Dr. Courtney W. Houchen, MD',type:'founder',shareType:'common',shares:4007143,issueDate:'2015-01-01',role:'Co-Founder, CMO & CSO',vestingSchedule:'Fully vested',institution:'OUHSC'},
  {id:'3',name:'Frank Griffiths',type:'common',shareType:'common',shares:1178571,issueDate:'2015-01-01',role:'Common Stockholder',notes:'Inactive — repurchase pending'},
  {id:'4',name:'William J. Anderson',type:'common',shareType:'common',shares:100000,issueDate:'2015-01-01',role:'Common Stockholder'},
  {id:'5',name:'Eduoard Jarbath',type:'option_active',shareType:'option',shares:500000,issueDate:'2015-01-01',role:'Advisor',vestingSchedule:'Pending documentation',exercisePrice:0,notes:'Exercise price pending 409A'},
  {id:'6',name:'Randy May',type:'option_active',shareType:'option',shares:300000,issueDate:'2015-01-01',role:'Scientific Collaborator',vestingSchedule:'Pending documentation',exercisePrice:0},
  {id:'7',name:'Dongfeng Quo',type:'option_active',shareType:'option',shares:250000,issueDate:'2015-01-01',role:'Scientific Collaborator',vestingSchedule:'Pending documentation',exercisePrice:0},
  {id:'8',name:'Sripathi Sureban',type:'option_active',shareType:'option',shares:200000,issueDate:'2015-01-01',role:'Scientific Collaborator',vestingSchedule:'Pending documentation',exercisePrice:0},
  {id:'9',name:'SCAB Pool (8 members)',type:'option_pending',shareType:'option',shares:175000,issueDate:'2026-03-26',role:'SCAB Advisory Board',vestingSchedule:'2yr, 1yr cliff',exercisePrice:0,notes:'Pending 409A',vestingCliff:12,vestingTotal:24},
  {id:'10',name:'Dr. James W. Lillard Jr., PhD (BOA)',type:'boa',shareType:'option',shares:27000,issueDate:'2026-03-26',role:'Board of Advisors',vestingSchedule:'2yr, 1yr cliff',exercisePrice:0,notes:'BOA grant — separate from SCAB',vestingCliff:12,vestingTotal:24},
]
const IC:Certificate[] = [
  {id:'c1',certNumber:'CS-001',holderId:'1',holderName:'Edwin (Eddie) Bannerman-Menson',shareType:'common',shares:2514286,issueDate:'2015-01-01',status:'issued',boardResolution:'Board Written Consent, March 26, 2026',vestingSchedule:'Fully vested',signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']},
  {id:'c2',certNumber:'CS-002',holderId:'2',holderName:'Dr. Courtney W. Houchen, MD',shareType:'common',shares:4007143,issueDate:'2015-01-01',status:'issued',boardResolution:'Board Written Consent, March 26, 2026',vestingSchedule:'Fully vested',signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']},
  {id:'c3',certNumber:'CS-003',holderId:'3',holderName:'Frank Griffiths',shareType:'common',shares:1178571,issueDate:'2015-01-01',status:'issued',boardResolution:'Board Written Consent, March 26, 2026',signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']},
  {id:'c4',certNumber:'CS-004',holderId:'4',holderName:'William J. Anderson',shareType:'common',shares:100000,issueDate:'2015-01-01',status:'issued',boardResolution:'Board Written Consent, March 26, 2026',signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']},
]
const IV:ValuationRecord[] = [{id:'v0',date:'2026-03-26',fmv:0.001,method:'asset',firmName:'Internal placeholder',reportRef:'Pending',validUntil:'2026-12-31',notes:'PLACEHOLDER — engage Carta Valuations (~$1,500) before issuing options.',fdSharesAtDate:9050000,impliedValuation:9050,safeHarbor:false,approvedBy:[],status:'draft',keyAssumptions:'No 409A yet.'}]
const IR:BoardResolution[] = [{id:'br1',date:'2026-03-26',title:'Written Consent of Board of Directors',type:'general',description:'Omnibus board resolution — March 26, 2026.',approvedBy:['Edwin Bannerman-Menson','Courtney W. Houchen'],status:'adopted',notes:'See COARE_Board_Resolution_March_2026.docx'}]
const IRD:Round[] = [
  {id:'r1',name:'Seed Round',date:'2026-Q3',newShares:1500000,pricePerShare:2.00,totalRaised:3000000,investors:'Angel / Family offices',status:'projected',preMoneyValuation:18000000},
  {id:'r2',name:'Series A',date:'2027-Q4',newShares:6000000,pricePerShare:5.00,totalRaised:30000000,investors:'Institutional VC',status:'projected',preMoneyValuation:51250000},
]

const fmt=(n:number)=>Math.round(n).toLocaleString()
const fmtP=(n:number)=>n.toFixed(2)+'%'
const fmtM=(n:number)=>n>=1000000?'$'+(n/1e6).toFixed(1)+'M':'$'+(n/1000).toFixed(0)+'K'
const fmtD=(n:number)=>'$'+n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const today=()=>new Date().toISOString().split('T')[0]

const S:React.CSSProperties={width:'100%',padding:'7px 10px',fontSize:12,border:'0.5px solid #cbd5e1',borderRadius:6,background:'white',color:NAVY,marginBottom:8,outline:'none'}
const BP:React.CSSProperties={padding:'8px 16px',background:NAVY,color:'white',border:'none',borderRadius:6,cursor:'pointer',fontSize:12,fontWeight:500}
const BS:React.CSSProperties={padding:'8px 16px',background:'white',color:NAVY,border:'0.5px solid #cbd5e1',borderRadius:6,cursor:'pointer',fontSize:12}
const BG:React.CSSProperties={padding:'6px 11px',background:'#EAF3DE',color:GREEN,border:'0.5px solid #63992244',borderRadius:6,cursor:'pointer',fontSize:11,fontWeight:500}
const BA:React.CSSProperties={padding:'6px 11px',background:'#FAEEDA',color:'#633806',border:'0.5px solid #EF9F2744',borderRadius:6,cursor:'pointer',fontSize:11,fontWeight:500}
const BR:React.CSSProperties={padding:'5px 9px',background:'white',color:'#dc2626',border:'0.5px solid #fecaca',borderRadius:4,cursor:'pointer',fontSize:11}

function Bdg({type}:{type:HolderType}){const c=TC[type];return <span style={{background:c.bg,color:c.text,fontSize:10,padding:'2px 7px',borderRadius:4,fontWeight:500,whiteSpace:'nowrap'}}>{c.label}</span>}
function SBdg({s}:{s:string}){
  const m:{[k:string]:[string,string]}={issued:['#EAF3DE',GREEN],cancelled:['#FCEBEB','#dc2626'],transferred:['#E6F1FB',BLUE],approved:['#EAF3DE',GREEN],draft:['#FAEEDA','#633806'],expired:['#FCEBEB','#dc2626'],adopted:['#EAF3DE',GREEN],'safe harbor':['#EAF3DE',GREEN],internal:['#FAEEDA','#633806']}
  const[bg,col]=m[s.toLowerCase()]||['#F1EFE8','#444']
  return <span style={{background:bg,color:col,fontSize:10,padding:'2px 7px',borderRadius:4,fontWeight:500,textTransform:'capitalize'}}>{s}</span>
}

function Modal({open,onClose,title,children,w=460}:{open:boolean;onClose:()=>void;title:string;children:React.ReactNode;w?:number}){
  if(!open)return null
  return(
    <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.45)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:100}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}>
      <div style={{background:'white',borderRadius:14,padding:24,width:w,maxWidth:'92vw',maxHeight:'88vh',overflowY:'auto'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
          <div style={{fontSize:15,fontWeight:600,color:NAVY}}>{title}</div>
          <button onClick={onClose} style={{background:'none',border:'none',cursor:'pointer',fontSize:20,color:'#94a3b8',lineHeight:1}}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function CertView({cert,onClose}:{cert:Certificate;onClose:()=>void}){
  return(
    <div style={{border:`2px solid ${NAVY}`,borderRadius:12,padding:28,maxWidth:540,margin:'0 auto',background:'white',fontFamily:'Georgia,serif'}}>
      <div style={{textAlign:'center',borderBottom:`1px solid ${NAVY}`,paddingBottom:12,marginBottom:16}}>
        <div style={{fontSize:10,letterSpacing:'0.18em',color:'#94a3b8',marginBottom:4}}>COARE HOLDINGS INC. · OKLAHOMA</div>
        <div style={{fontSize:20,fontWeight:700,color:NAVY}}>Stock Certificate</div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:16}}>
        <div><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>Certificate No.</div><div style={{fontSize:15,fontWeight:700,color:NAVY,fontFamily:'monospace'}}>{cert.certNumber}</div></div>
        <div><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>Issue Date</div><div style={{fontSize:13,color:NAVY}}>{cert.issueDate}</div></div>
      </div>
      <div style={{background:'#F8FAFC',borderRadius:8,padding:'14px 18px',marginBottom:16,textAlign:'center'}}>
        <div style={{fontSize:11,color:'#64748b',marginBottom:4}}>This certifies that</div>
        <div style={{fontSize:17,fontWeight:700,color:NAVY}}>{cert.holderName}</div>
        <div style={{fontSize:11,color:'#64748b',margin:'4px 0'}}>is the registered holder of</div>
        <div style={{fontSize:28,fontWeight:700,color:BLUE,fontFamily:'monospace'}}>{fmt(cert.shares)}</div>
        <div style={{fontSize:13,color:'#64748b'}}>shares of {cert.shareType==='common'?'Common Stock':cert.shareType==='option'?'Stock Options':'Preferred Stock'}</div>
        {cert.exercisePrice!==undefined&&cert.exercisePrice>0&&<div style={{fontSize:11,color:'#94a3b8',marginTop:4}}>Exercise price: ${cert.exercisePrice.toFixed(4)} per share</div>}
      </div>
      {cert.vestingSchedule&&<div style={{fontSize:11,color:'#64748b',marginBottom:10,padding:'8px 12px',border:'0.5px solid #e2e8f0',borderRadius:6}}><strong>Vesting:</strong> {cert.vestingSchedule}</div>}
      {cert.boardResolution&&<div style={{fontSize:10,color:'#94a3b8',marginBottom:12}}>Authorized by: {cert.boardResolution}</div>}
      {cert.status==='cancelled'&&<div style={{background:'#FCEBEB',border:'0.5px solid #fecaca',borderRadius:6,padding:'8px 12px',marginBottom:12,fontSize:11,color:'#dc2626'}}><strong>CANCELLED</strong> {cert.cancelDate} — {cert.cancelReason}</div>}
      {cert.status==='transferred'&&<div style={{background:'#E6F1FB',border:'0.5px solid #B5D4F4',borderRadius:6,padding:'8px 12px',marginBottom:12,fontSize:11,color:BLUE}}><strong>TRANSFERRED</strong> to {cert.transferTo} on {cert.cancelDate}</div>}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20,marginTop:20,paddingTop:16,borderTop:'0.5px solid #e2e8f0'}}>
        {cert.signedBy.map((s,i)=>(
          <div key={i} style={{textAlign:'center'}}><div style={{borderBottom:`1px solid ${NAVY}`,marginBottom:6,paddingBottom:16}}></div>
            <div style={{fontSize:11,color:NAVY,fontWeight:600}}>{s}</div>
            <div style={{fontSize:9,color:'#94a3b8'}}>{i===0?'Chief Executive Officer':'Chief Medical Officer'}</div>
          </div>
        ))}
      </div>
      <div style={{display:'flex',gap:8,marginTop:16,justifyContent:'center'}}>
        <button onClick={onClose} style={BS}>Close</button>
        <button onClick={()=>window.print()} style={BP}>Print / Save PDF</button>
      </div>
    </div>
  )
}

function VBar({h}:{h:Holder}){
  if(!h.vestingTotal||!h.vestingStart)return<span style={{fontSize:11,color:'#94a3b8'}}>Set start date to track</span>
  const mo=Math.max(0,(new Date().getFullYear()-new Date(h.vestingStart).getFullYear())*12+(new Date().getMonth()-new Date(h.vestingStart).getMonth()))
  const cliff=h.vestingCliff||0;const total=h.vestingTotal
  const vmo=mo>=cliff?Math.min(mo,total):0
  const pct=Math.min(100,vmo/total*100)
  return(
    <div>
      <div style={{display:'flex',justifyContent:'space-between',fontSize:10,color:'#64748b',marginBottom:3}}><span>{fmt(Math.floor(h.shares*pct/100))} vested ({pct.toFixed(0)}%)</span><span>{fmt(h.shares-Math.floor(h.shares*pct/100))} unvested</span></div>
      <div style={{height:6,background:'#e2e8f0',borderRadius:3,overflow:'hidden'}}><div style={{height:'100%',width:pct+'%',background:pct>=100?GREEN:BLUE,borderRadius:3}}/></div>
      <div style={{fontSize:10,color:'#94a3b8',marginTop:3}}>{mo>=cliff?`${pct.toFixed(0)}% vested · ${total-vmo}mo remaining`:`Cliff in ${cliff-mo}mo`}</div>
    </div>
  )
}

function Pie({data}:{data:{label:string;value:number}[]}){
  const total=data.reduce((s,d)=>s+d.value,0);let cum=0
  const C:Record<string,string>={Founder:'#1A5276',Common:'#888780','Options (active)':'#1D9E75','Options (pending)':'#EF9F27',BOA:'#534AB7',SCAB:'#5DCAA5',Investor:'#D85A30',Preferred:'#D4537E'}
  function arc(st:number,an:number,r:number){if(an>=360)return`M 50 50 m -${r} 0 a ${r} ${r} 0 1 1 0 0.001 Z`;const rd=(a:number)=>(a-90)*Math.PI/180;return`M 50 50 L ${50+r*Math.cos(rd(st))} ${50+r*Math.sin(rd(st))} A ${r} ${r} 0 ${an>180?1:0} 1 ${50+r*Math.cos(rd(st+an))} ${50+r*Math.sin(rd(st+an))} Z`}
  const sl=data.map(d=>{const a=d.value/total*360;const s=cum;cum+=a;return{...d,start:s,angle:a}})
  return(<svg viewBox="0 0 100 100" style={{width:'100%',maxWidth:180}}>{sl.map((s,i)=><path key={i} d={arc(s.start,s.angle,42)} fill={C[s.label]||'#ccc'} stroke="white" strokeWidth="0.8"/>)}<circle cx="50" cy="50" r="25" fill="white"/><text x="50" y="48" textAnchor="middle" fontSize="7" fontWeight="600" fill={NAVY}>{fmt(total)}</text><text x="50" y="56" textAnchor="middle" fontSize="5" fill="#94a3b8">FD shares</text></svg>)
}

function Waterfall({holders,prefClasses}:{holders:Holder[];prefClasses:PreferredClass[];baseFD:number}){
  const[ev,setEv]=useState(10000000)
  const result=useMemo(()=>{
    let rem=ev;const pay:{name:string;amount:number;pct:number;kind:string}[]=[]
    prefClasses.forEach(pc=>{const prefShares=holders.filter(h=>h.shareType==='preferred').reduce((s,h)=>s+h.shares,0);const pref=Math.min(rem,pc.originalIssuePx*pc.prefMultiple*prefShares);if(pref>0){pay.push({name:`${pc.name} (liq. pref)`,amount:pref,pct:pref/ev*100,kind:'preferred'});rem-=pref}})
    if(rem>0){const ch=holders.filter(h=>h.shareType==='common'&&h.shares>0);const tc=ch.reduce((s,h)=>s+h.shares,0);ch.forEach(h=>{const sh=rem*(h.shares/tc);pay.push({name:h.name,amount:sh,pct:sh/ev*100,kind:'common'})})}
    return pay
  },[ev,holders,prefClasses])
  return(
    <div>
      <div style={{marginBottom:16}}>
        <label style={{fontSize:12,color:'#64748b',display:'block',marginBottom:4}}>Exit / acquisition value</label>
        <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:8}}>
          <input type="number" value={ev} onChange={e=>setEv(parseInt(e.target.value)||0)} style={{...S,marginBottom:0,flex:1}}/>
          <div style={{fontSize:14,fontWeight:600,color:NAVY,whiteSpace:'nowrap'}}>{fmtM(ev)}</div>
        </div>
        <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
          {[1e6,5e6,10e6,25e6,50e6,100e6].map(v=><button key={v} onClick={()=>setEv(v)} style={{...BS,fontSize:11,padding:'4px 10px'}}>{fmtM(v)}</button>)}
        </div>
      </div>
      {prefClasses.length===0&&<div style={{background:'#E6F1FB',border:'0.5px solid #B5D4F4',borderRadius:8,padding:'10px 14px',marginBottom:12,fontSize:12,color:BLUE}}>No preferred classes defined. Add one in the Preferred Stock tab after your seed round closes. Until then all proceeds go to common holders pro rata.</div>}
      <div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,overflow:'hidden'}}>
        <div style={{padding:'8px 14px',background:'#F8FAFC',borderBottom:'0.5px solid #e2e8f0',display:'grid',gridTemplateColumns:'1fr auto auto',gap:8,fontSize:10,fontWeight:500,color:'#64748b'}}><span>Holder</span><span style={{textAlign:'right'}}>Payout</span><span style={{textAlign:'right'}}>% of exit</span></div>
        {result.map((r,i)=>(
          <div key={i} style={{padding:'10px 14px',borderBottom:'0.5px solid #f1f5f9',display:'grid',gridTemplateColumns:'1fr auto auto',gap:8,alignItems:'center',background:i%2===0?'white':'#fafbfc'}}>
            <div><div style={{fontSize:12,fontWeight:500,color:NAVY}}>{r.name}</div><SBdg s={r.kind}/></div>
            <div style={{fontSize:13,fontWeight:600,color:NAVY,fontFamily:'monospace',textAlign:'right'}}>{fmtD(r.amount)}</div>
            <div style={{fontSize:12,color:'#64748b',fontFamily:'monospace',textAlign:'right'}}>{fmtP(r.pct)}</div>
          </div>
        ))}
        <div style={{padding:'10px 14px',background:'#F8FAFC',borderTop:'1px solid #e2e8f0',display:'grid',gridTemplateColumns:'1fr auto auto',gap:8}}>
          <span style={{fontSize:12,fontWeight:700,color:NAVY}}>Total</span>
          <span style={{fontSize:13,fontWeight:700,color:NAVY,fontFamily:'monospace',textAlign:'right'}}>{fmtD(result.reduce((s,r)=>s+r.amount,0))}</span>
          <span style={{fontSize:12,fontWeight:700,fontFamily:'monospace',textAlign:'right'}}>100.00%</span>
        </div>
      </div>
    </div>
  )
}

function ValCalc({baseFD,onSave}:{baseFD:number;onSave:(v:ValuationRecord)=>void}){
  const[method,setMethod]=useState<ValuationMethod>('backsolve')
  const[inp,setInp]=useState({cv:0,lrp:0,lrs:0,ebitda:0,assets:0,liab:0,disc:35,dlom:30,firm:'',ref:''})
  const[res,setRes]=useState<number|null>(null)
  function calc(){let fmv=0.001;if(method==='backsolve'&&inp.lrp>0&&inp.lrs>0){const eq=inp.lrp*inp.lrs;const impl=eq/(inp.lrs/baseFD);fmv=Math.max(0.001,(impl-eq)*(1-inp.disc/100)*(1-inp.dlom/100)/baseFD)}else if(method==='market'&&inp.cv>0){fmv=Math.max(0.001,(inp.cv*(1-inp.disc/100)*(1-inp.dlom/100))/baseFD)}else if(method==='asset'&&inp.assets>0){fmv=Math.max(0.001,((inp.assets-inp.liab)*(1-inp.dlom/100))/baseFD)}else if(method==='income'&&inp.ebitda>0){fmv=Math.max(0.001,(inp.ebitda*12*(1-inp.disc/100)*(1-inp.dlom/100))/baseFD)};setRes(fmv)}
  return(
    <div>
      <div style={{background:'#FAEEDA',border:'0.5px solid #EF9F27',borderRadius:8,padding:'10px 14px',marginBottom:12,fontSize:12,color:'#633806'}}><strong>Note:</strong> This calculator documents methodology. For 409A safe harbor you need an independent appraiser (Carta Valuations ~$1,500). Internal estimates don't qualify.</div>
      <select value={method} onChange={e=>setMethod(e.target.value as ValuationMethod)} style={S}><option value="backsolve">Backsolve (from last round)</option><option value="market">Market approach (comps)</option><option value="asset">Asset approach (NAV)</option><option value="income">Income approach (EBITDA)</option></select>
      {method==='backsolve'&&<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}><div><label style={{fontSize:11,color:'#64748b'}}>Price/share ($)</label><input type="number" step="0.01" value={inp.lrp||''} onChange={e=>setInp(i=>({...i,lrp:parseFloat(e.target.value)||0}))} style={S} placeholder="2.00"/></div><div><label style={{fontSize:11,color:'#64748b'}}>New shares</label><input type="number" value={inp.lrs||''} onChange={e=>setInp(i=>({...i,lrs:parseInt(e.target.value)||0}))} style={S} placeholder="1500000"/></div></div>}
      {method==='market'&&<div style={{marginBottom:8}}><label style={{fontSize:11,color:'#64748b'}}>Implied company value from comps ($)</label><input type="number" value={inp.cv||''} onChange={e=>setInp(i=>({...i,cv:parseInt(e.target.value)||0}))} style={S}/></div>}
      {method==='asset'&&<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}><div><label style={{fontSize:11,color:'#64748b'}}>Total assets ($)</label><input type="number" value={inp.assets||''} onChange={e=>setInp(i=>({...i,assets:parseInt(e.target.value)||0}))} style={S}/></div><div><label style={{fontSize:11,color:'#64748b'}}>Total liabilities ($)</label><input type="number" value={inp.liab||''} onChange={e=>setInp(i=>({...i,liab:parseInt(e.target.value)||0}))} style={S}/></div></div>}
      {method==='income'&&<div style={{marginBottom:8}}><label style={{fontSize:11,color:'#64748b'}}>Normalized EBITDA ($)</label><input type="number" value={inp.ebitda||''} onChange={e=>setInp(i=>({...i,ebitda:parseInt(e.target.value)||0}))} style={S} placeholder="-500000"/></div>}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}>
        <div><label style={{fontSize:11,color:'#64748b'}}>Preferred discount % (30–50)</label><input type="number" min={0} max={90} value={inp.disc} onChange={e=>setInp(i=>({...i,disc:parseInt(e.target.value)||0}))} style={S}/></div>
        <div><label style={{fontSize:11,color:'#64748b'}}>DLOM % (20–35)</label><input type="number" min={0} max={50} value={inp.dlom} onChange={e=>setInp(i=>({...i,dlom:parseInt(e.target.value)||0}))} style={S}/></div>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8}}>
        <div><label style={{fontSize:11,color:'#64748b'}}>Appraiser firm (if independent)</label><input value={inp.firm} onChange={e=>setInp(i=>({...i,firm:e.target.value}))} style={S} placeholder="e.g. Carta Valuations"/></div>
        <div><label style={{fontSize:11,color:'#64748b'}}>Report reference</label><input value={inp.ref} onChange={e=>setInp(i=>({...i,ref:e.target.value}))} style={S}/></div>
      </div>
      <button onClick={calc} style={{...BP,width:'100%',marginBottom:10}}>Calculate FMV per share</button>
      {res!==null&&(<div style={{background:inp.firm?'#EAF3DE':'#FAEEDA',border:`0.5px solid ${inp.firm?'#639922':'#EF9F27'}`,borderRadius:8,padding:16}}>
        <div style={{fontSize:11,color:'#64748b',marginBottom:4}}>Estimated FMV per share</div>
        <div style={{fontSize:26,fontWeight:700,color:NAVY,fontFamily:'monospace'}}>${res.toFixed(4)}</div>
        <div style={{fontSize:11,color:'#64748b',marginTop:4}}>Implied: {fmtM(res*baseFD)} · FD: {fmt(baseFD)}</div>
        {!inp.firm&&<div style={{fontSize:11,color:'#854F0B',marginTop:8,fontWeight:500}}>⚠ Internal — not 409A safe harbor.</div>}
        <button onClick={()=>{const v:ValuationRecord={id:Date.now().toString(),date:today(),fmv:res,method,firmName:inp.firm||'Internal',reportRef:inp.ref||'Internal',validUntil:new Date(Date.now()+365*86400000).toISOString().split('T')[0],notes:`${method}. Disc:${inp.disc}%, DLOM:${inp.dlom}%.${!inp.firm?' INTERNAL.':''}`,fdSharesAtDate:baseFD,impliedValuation:Math.round(res*baseFD),safeHarbor:!!inp.firm,approvedBy:inp.firm?['Edwin Bannerman-Menson','Courtney W. Houchen']:[],status:inp.firm?'approved':'draft',keyAssumptions:`${method}, Disc:${inp.disc}%, DLOM:${inp.dlom}%`};onSave(v);setRes(null)}} style={{...BP,marginTop:10,width:'100%'}}>Save record</button>
      </div>)}
    </div>
  )
}

type TabId='table'|'exercise'|'transfer'|'preferred'|'waterfall'|'certs'|'409a'|'vesting'|'dilution'|'rounds'|'audit'

export default function App(){
  const[holders,setHolders]=useState<Holder[]>(()=>load('holders',IH))
  const[certs,setCerts]=useState<Certificate[]>(()=>load('certs',IC))
  const[vals,setVals]=useState<ValuationRecord[]>(()=>load('vals',IV))
  const[bres,setBres]=useState<BoardResolution[]>(()=>load('bres',IR))
  const[rounds,setRounds]=useState<Round[]>(()=>load('rounds',IRD))
  const[exercises,setExercises]=useState<ExerciseEvent[]>(()=>load('exercises',[]))
  const[transfers,setTransfers]=useState<TransferEvent[]>(()=>load('transfers',[]))
  const[prefClasses,setPrefClasses]=useState<PreferredClass[]>(()=>load('prefClasses',[]))
  const[audit,setAudit]=useState<AuditEntry[]>(()=>load('audit',[{id:'a1',date:'2026-03-26',action:'INITIALIZED',entity:'COARE Holdings',details:'Cap table initialized. 10 holders, 9,050,000 FD.',performedBy:'System'}]))
  const[authed,setAuthed]=useState(()=>sessionStorage.getItem('coare_auth')==='1')
  const[pw,setPw]=useState('');const[pwErr,setPwErr]=useState(false)
  const PASS=import.meta.env.VITE_ACCESS_CODE||''
  if(!PASS) throw new Error('VITE_ACCESS_CODE is required')

  useEffect(()=>{save('holders',holders)},[holders])
  useEffect(()=>{save('certs',certs)},[certs])
  useEffect(()=>{save('vals',vals)},[vals])
  useEffect(()=>{save('bres',bres)},[bres])
  useEffect(()=>{save('rounds',rounds)},[rounds])
  useEffect(()=>{save('exercises',exercises)},[exercises])
  useEffect(()=>{save('transfers',transfers)},[transfers])
  useEffect(()=>{save('prefClasses',prefClasses)},[prefClasses])
  useEffect(()=>{save('audit',audit)},[audit])

  const[tab,setTab]=useState<TabId>('table')
  const[hm,setHm]=useState(false);const[cm,setCm]=useState(false);const[rm,setRm]=useState(false)
  const[exm,setExm]=useState(false);const[trm,setTrm]=useState(false);const[pfm,setPfm]=useState(false)
  const[editH,setEditH]=useState<Holder|null>(null)
  const[hf,setHf]=useState<Partial<Holder>>({});const[cf,setCf]=useState<Partial<Certificate>>({});const[rf,setRf]=useState<Partial<Round>>({})
  const[exf,setExf]=useState({holderId:'',shares:0,date:today(),notes:''})
  const[trf,setTrf]=useState({fromId:'',shares:0,toName:'',toEmail:'',consideration:0,transferType:'sale' as 'gift'|'sale'|'estate'|'pledge',date:today(),notes:''})
  const[pff,setPff]=useState<Partial<PreferredClass>>({})
  const[prevCert,setPrevCert]=useState<Certificate|null>(null)
  const[si,setSi]=useState(0)

  const baseFD=useMemo(()=>holders.reduce((s,h)=>s+h.shares,0),[holders])
  const latestV=useMemo(()=>vals.filter(v=>v.status!=='draft').sort((a,b)=>b.date.localeCompare(a.date))[0]||vals[0],[vals])
  const addAudit=useCallback((action:string,entity:string,details:string)=>{setAudit(a=>[...a,{id:Date.now().toString(),date:today(),action,entity,details,performedBy:'Eddie Bannerman-Menson'}])},[])

  const scenarios=useMemo(()=>{
    const base={label:'Current',holders,fdTotal:baseFD}
    return rounds.reduce<Array<{label:string;holders:Holder[];fdTotal:number}>>((acc,round)=>{
      const prev=acc[acc.length-1]
      const inv:Holder={id:`inv_${round.id}`,name:round.investors,type:'preferred',shareType:'preferred',shares:round.newShares,issueDate:round.date,role:round.name}
      return[...acc,{label:round.name,holders:[...prev.holders,inv],fdTotal:prev.fdTotal+round.newShares}]
    },[base])
  },[holders,rounds,baseFD])
  const cur=scenarios[Math.min(si,scenarios.length-1)]
  const nextCN=()=>'CS-'+String(certs.length+1).padStart(3,'0')

  function saveH(){if(!hf.name||!hf.shares)return;if(editH){setHolders(h=>h.map(x=>x.id===editH.id?{...editH,...hf}as Holder:x));addAudit('UPDATED',hf.name||'','Holder updated')}else{const nh:Holder={id:Date.now().toString(),name:'',type:'common',shareType:'common',shares:0,issueDate:today(),...hf};setHolders(h=>[...h,nh]);addAudit('ADDED',nh.name,`${fmt(nh.shares)} ${nh.shareType}`)};setHf({});setEditH(null);setHm(false)}

  function execExercise(){
    if(!exf.holderId||!exf.shares)return
    const oh=holders.find(h=>h.id===exf.holderId);if(!oh)return
    if(exf.shares>oh.shares){alert('Cannot exercise more than held');return}
    const px=oh.exercisePrice||0;const paid=exf.shares*px
    const rem=oh.shares-exf.shares
    if(rem===0)setHolders(h=>h.filter(x=>x.id!==exf.holderId))
    else setHolders(h=>h.map(x=>x.id===exf.holderId?{...x,shares:rem}:x))
    const ec=holders.find(h=>h.name===oh.name&&h.shareType==='common')
    let cid=ec?.id||''
    if(ec)setHolders(h=>h.map(x=>x.id===ec.id?{...x,shares:x.shares+exf.shares}:x))
    else{const nc:Holder={id:Date.now().toString(),name:oh.name,type:'common',shareType:'common',shares:exf.shares,issueDate:exf.date,role:oh.role,email:oh.email,vestingSchedule:'Fully vested (post-exercise)',notes:`Exercised @ $${px.toFixed(4)}/sh`};cid=nc.id;setHolders(h=>[...h,nc])}
    const oc=certs.find(c=>c.holderId===exf.holderId&&c.status==='issued'&&c.shareType==='option')
    const cancelledId=oc?.id||''
    if(cancelledId)setCerts(c=>c.map(x=>x.id===cancelledId?{...x,status:'cancelled',cancelDate:exf.date,cancelReason:`Exercise: ${fmt(exf.shares)} opts @ $${px.toFixed(4)}/sh`}:x))
    const nn=nextCN()
    const nc2:Certificate={id:(Date.now()+1).toString(),certNumber:nn,holderId:cid,holderName:oh.name,shareType:'common',shares:exf.shares,issueDate:exf.date,status:'issued',boardResolution:bres[0]?.title,notes:`Post-exercise. Paid: ${fmtD(paid)}`,vestingSchedule:'Fully vested',signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']}
    setCerts(c=>[...c,nc2])
    setExercises(e=>[...e,{id:Date.now().toString(),date:exf.date,holderId:exf.holderId,holderName:oh.name,optionsExercised:exf.shares,exercisePrice:px,totalPaid:paid,newCertNumber:nn,cancelledOptCertId:cancelledId,notes:exf.notes}])
    addAudit('OPTION EXERCISE',oh.name,`${fmt(exf.shares)} opts @ $${px.toFixed(4)} · Paid: ${fmtD(paid)} · New: ${nn}`)
    setExf({holderId:'',shares:0,date:today(),notes:''});setExm(false)
  }

  function execTransfer(){
    if(!trf.fromId||!trf.shares||!trf.toName)return
    const fh=holders.find(h=>h.id===trf.fromId);if(!fh)return
    if(trf.shares>fh.shares){alert('Cannot transfer more than held');return}
    const rem=fh.shares-trf.shares
    if(rem===0)setHolders(h=>h.filter(x=>x.id!==trf.fromId))
    else setHolders(h=>h.map(x=>x.id===trf.fromId?{...x,shares:rem}:x))
    const eth=holders.find(h=>h.name===trf.toName&&h.shareType===fh.shareType)
    let tid=eth?.id||''
    if(eth)setHolders(h=>h.map(x=>x.id===eth.id?{...x,shares:x.shares+trf.shares}:x))
    else{const nh:Holder={id:Date.now().toString(),name:trf.toName,type:'common',shareType:fh.shareType,shares:trf.shares,issueDate:trf.date,role:'Common Stockholder',email:trf.toEmail,notes:`Received via ${trf.transferType} from ${fh.name}`};tid=nh.id;setHolders(h=>[...h,nh])}
    const fc=certs.find(c=>c.holderId===trf.fromId&&c.status==='issued')
    const cancelledCN=fc?.certNumber||''
    if(fc)setCerts(c=>c.map(x=>x.id===fc.id?{...x,status:'transferred',cancelDate:trf.date,cancelReason:`Transferred to ${trf.toName}`,transferTo:trf.toName}:x))
    const nn=nextCN()
    const nc:Certificate={id:Date.now().toString(),certNumber:nn,holderId:tid,holderName:trf.toName,shareType:fh.shareType,shares:trf.shares,issueDate:trf.date,status:'issued',boardResolution:bres[0]?.title,notes:trf.transferType==='sale'?`From ${fh.name} for ${fmtD(trf.consideration)}`:`${trf.transferType} from ${fh.name}`,signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']}
    setCerts(c=>[...c,nc])
    setTransfers(t=>[...t,{id:Date.now().toString(),date:trf.date,fromHolderName:fh.name,toHolderName:trf.toName,toHolderEmail:trf.toEmail,shares:trf.shares,consideration:trf.consideration,cancelledCertNum:cancelledCN,newCertNumber:nn,transferType:trf.transferType,notes:trf.notes}])
    addAudit('TRANSFER',`${fh.name} → ${trf.toName}`,`${fmt(trf.shares)} sh · ${trf.transferType}${trf.consideration>0?' · '+fmtD(trf.consideration):''} · New: ${nn}`)
    setTrf({fromId:'',shares:0,toName:'',toEmail:'',consideration:0,transferType:'sale',date:today(),notes:''});setTrm(false)
  }

  function savePref(){
    if(!pff.name||!pff.originalIssuePx)return
    const pc:PreferredClass={id:Date.now().toString(),name:'',shares:0,originalIssuePx:0,prefType:'non_participating',liquidationPref:1,prefMultiple:1,antiDil:'broad_weighted',conversionRatio:1,votesPerShare:1,notes:'',...pff}
    setPrefClasses(p=>[...p,pc])
    const ph:Holder={id:(Date.now()+1).toString(),name:`${pc.name} holders`,type:'preferred',shareType:'preferred',shares:pc.shares,issueDate:today(),role:pc.name,prefType:pc.prefType,liquidationPref:pc.liquidationPref,prefMultiple:pc.prefMultiple,antiDil:pc.antiDil,conversionRatio:pc.conversionRatio,originalIssuePx:pc.originalIssuePx}
    setHolders(h=>[...h,ph])
    addAudit('PREFERRED CLASS',pc.name,`${fmt(pc.shares)} shares @ $${pc.originalIssuePx} · ${pc.prefType} · ${pc.liquidationPref}× pref`)
    setPff({});setPfm(false)
  }

  const TABS=[{id:'table',l:'Cap table'},{id:'exercise',l:'Option exercise'},{id:'transfer',l:'Stock transfer'},{id:'preferred',l:'Preferred stock'},{id:'waterfall',l:'Waterfall'},{id:'certs',l:'Certificates'},{id:'409a',l:'409A'},{id:'vesting',l:'Vesting'},{id:'dilution',l:'Dilution'},{id:'rounds',l:'Rounds'},{id:'audit',l:'Audit log'}] as const
  const ts=(a:boolean):React.CSSProperties=>({padding:'8px 12px',fontSize:11,fontWeight:a?500:400,cursor:'pointer',borderBottom:a?`2px solid ${NAVY}`:'2px solid transparent',color:a?NAVY:'#94a3b8',background:'none',border:'none',whiteSpace:'nowrap'})

  if(!authed)return(
    <div style={{fontFamily:"'DM Sans',-apple-system,sans-serif",minHeight:'100vh',background:NAVY,display:'flex',alignItems:'center',justifyContent:'center'}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&display=swap" rel="stylesheet"/>
      <div style={{background:'white',borderRadius:16,padding:36,width:360,maxWidth:'92vw',textAlign:'center'}}>
        <div style={{fontSize:10,letterSpacing:'0.18em',color:'#94a3b8',marginBottom:8}}>COARE HOLDINGS INC.</div>
        <div style={{fontSize:20,fontWeight:700,color:NAVY,marginBottom:4}}>Equity Management</div>
        <div style={{fontSize:12,color:'#64748b',marginBottom:24}}>Confidential — authorized access only</div>
        <input type="password" placeholder="Access code" value={pw} onChange={e=>{setPw(e.target.value);setPwErr(false)}} onKeyDown={e=>{if(e.key==='Enter'){if(pw===PASS){sessionStorage.setItem('coare_auth','1');setAuthed(true)}else setPwErr(true)}}} style={{width:'100%',padding:'10px 14px',fontSize:14,border:`1px solid ${pwErr?'#dc2626':'#e2e8f0'}`,borderRadius:8,outline:'none',marginBottom:8,boxSizing:'border-box'}}/>
        {pwErr&&<div style={{fontSize:12,color:'#dc2626',marginBottom:8}}>Incorrect access code</div>}
        <button onClick={()=>{if(pw===PASS){sessionStorage.setItem('coare_auth','1');setAuthed(true)}else setPwErr(true)}} style={{width:'100%',padding:'10px',background:NAVY,color:'white',border:'none',borderRadius:8,cursor:'pointer',fontSize:13,fontWeight:500}}>Enter</button>
        <div style={{fontSize:11,color:'#94a3b8',marginTop:16}}>Contact Eddie · eddie@bannermanmenson.com</div>
      </div>
    </div>
  )

  return(
    <div style={{fontFamily:"'DM Sans',-apple-system,sans-serif",minHeight:'100vh',background:'#F8FAFC',color:NAVY}}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet"/>
      <div style={{background:NAVY,color:'white',padding:'12px 20px',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div><div style={{fontSize:10,letterSpacing:'0.14em',opacity:0.5,marginBottom:1}}>COARE HOLDINGS INC.</div><div style={{fontSize:16,fontWeight:600,letterSpacing:'-0.02em'}}>Equity Management System v2</div></div>
        <div style={{display:'flex',alignItems:'center',gap:8}}>
          <div style={{fontSize:11,opacity:0.4,marginRight:4}}>{today()}</div>
          <button onClick={()=>{if(window.confirm('Reset all data to defaults?')){clearAll();window.location.reload()}}} style={{fontSize:10,padding:'4px 10px',background:'rgba(255,255,255,0.1)',color:'white',border:'0.5px solid rgba(255,255,255,0.2)',borderRadius:4,cursor:'pointer'}}>Reset</button>
          <button onClick={()=>{sessionStorage.removeItem('coare_auth');setAuthed(false)}} style={{fontSize:10,padding:'4px 10px',background:'rgba(255,255,255,0.1)',color:'white',border:'0.5px solid rgba(255,255,255,0.2)',borderRadius:4,cursor:'pointer'}}>Lock</button>
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:8,padding:'12px 20px 0'}}>
        {[{l:'Fully diluted',v:fmt(baseFD)},{l:'Common shares',v:fmt(holders.filter(h=>h.shareType==='common').reduce((s,h)=>s+h.shares,0))},{l:'Options outstanding',v:fmt(holders.filter(h=>h.shareType==='option').reduce((s,h)=>s+h.shares,0))},{l:'Preferred shares',v:fmt(holders.filter(h=>h.shareType==='preferred').reduce((s,h)=>s+h.shares,0))},{l:'Latest FMV/share',v:latestV?'$'+latestV.fmv.toFixed(4):'Pending 409A'}].map((m,i)=>(
          <div key={i} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'10px 14px'}}>
            <div style={{fontSize:10,color:'#94a3b8',marginBottom:3}}>{m.l}</div>
            <div style={{fontSize:16,fontWeight:600,color:NAVY,fontFamily:"'DM Mono',monospace"}}>{m.v}</div>
          </div>
        ))}
      </div>

      <div style={{padding:'0 20px',background:'white',borderBottom:'0.5px solid #e2e8f0',display:'flex',gap:0,marginTop:12,overflowX:'auto'}}>
        {TABS.map(t=><button key={t.id} style={ts(tab===t.id)} onClick={()=>setTab(t.id as TabId)}>{t.l}</button>)}
      </div>

      <div style={{padding:'14px 20px'}}>

        {tab==='table'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:12,color:'#64748b'}}>{holders.length} holders · {fmt(baseFD)} FD shares</div>
            <button onClick={()=>{setHf({});setEditH(null);setHm(true)}} style={BP}>+ Add holder</button>
          </div>
          <div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:12,overflow:'hidden'}}>
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
              <thead><tr style={{background:'#F8FAFC',borderBottom:'0.5px solid #e2e8f0'}}>{['Holder','Type','Shares','% FD','Vesting','Actions'].map((h,i)=><th key={i} style={{padding:'8px 12px',textAlign:i>1?'right':'left',fontWeight:500,color:'#64748b',fontSize:10}}>{h}</th>)}</tr></thead>
              <tbody>
                {holders.map((h,i)=>(
                  <tr key={h.id} style={{borderBottom:'0.5px solid #f1f5f9',background:i%2===0?'white':'#fafbfc'}}>
                    <td style={{padding:'9px 12px'}}><div style={{fontWeight:500,color:NAVY}}>{h.name}</div><div style={{fontSize:10,color:'#94a3b8'}}>{h.role}</div>{h.notes&&<div style={{fontSize:10,color:'#f59e0b'}}>{h.notes}</div>}</td>
                    <td style={{padding:'9px 12px'}}><Bdg type={h.type}/></td>
                    <td style={{padding:'9px 12px',textAlign:'right',fontFamily:"'DM Mono',monospace"}}>{fmt(h.shares)}</td>
                    <td style={{padding:'9px 12px',textAlign:'right',fontWeight:500,fontFamily:"'DM Mono',monospace"}}>{fmtP(h.shares/baseFD*100)}</td>
                    <td style={{padding:'9px 12px',textAlign:'right',fontSize:11,color:'#64748b'}}>{h.vestingSchedule||'—'}</td>
                    <td style={{padding:'9px 12px',textAlign:'right',whiteSpace:'nowrap'}}>
                      <button onClick={()=>{setHf(h);setEditH(h);setHm(true)}} style={{...BS,fontSize:10,padding:'3px 8px',marginRight:4}}>Edit</button>
                      {h.shareType==='option'&&<button onClick={()=>{setExf(f=>({...f,holderId:h.id,shares:h.shares}));setExm(true)}} style={{...BG,fontSize:10,padding:'3px 8px',marginRight:4}}>Exercise</button>}
                      {(h.shareType==='common'||h.shareType==='preferred')&&<button onClick={()=>{setTrf(f=>({...f,fromId:h.id}));setTrm(true)}} style={{...BA,fontSize:10,padding:'3px 8px'}}>Transfer</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr style={{background:'#F8FAFC',borderTop:'1px solid #e2e8f0'}}>
                <td colSpan={2} style={{padding:'9px 12px',fontWeight:600,color:NAVY}}>Total fully diluted</td>
                <td style={{padding:'9px 12px',textAlign:'right',fontWeight:700,fontFamily:"'DM Mono',monospace"}}>{fmt(baseFD)}</td>
                <td style={{padding:'9px 12px',textAlign:'right',fontWeight:700,fontFamily:"'DM Mono',monospace"}}>100.00%</td>
                <td colSpan={2}/>
              </tr></tfoot>
            </table>
          </div>
          <div style={{display:'flex',gap:10,marginTop:10,flexWrap:'wrap'}}>{Object.entries(TC).map(([,v])=><div key={v.label} style={{display:'flex',alignItems:'center',gap:4,fontSize:11,color:'#64748b'}}><div style={{width:8,height:8,borderRadius:2,background:v.bg}}/>{v.label}</div>)}</div>
        </>}

        {tab==='exercise'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:12,color:'#64748b'}}>{exercises.length} exercise events</div>
            <button onClick={()=>setExm(true)} style={BP}>+ Record exercise</button>
          </div>
          <div style={{background:'#EAF3DE',border:'0.5px solid #639922',borderRadius:10,padding:'12px 16px',marginBottom:12,fontSize:12,color:'#27500A',lineHeight:1.6}}>
            <strong>Option exercise:</strong> Options convert to common shares. Option cert cancelled → new common cert issued. FD count stays the same, composition shifts from options to common. Holder pays exercise price × shares.
          </div>
          {exercises.length===0?<div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:24,textAlign:'center',color:'#94a3b8',fontSize:12}}>No exercise events yet</div>:<div style={{display:'grid',gap:8}}>{exercises.map(ev=>(
            <div key={ev.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'14px 16px'}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}><div><div style={{fontWeight:600,color:NAVY,fontSize:13}}>{ev.holderName}</div><div style={{fontSize:11,color:'#64748b'}}>{ev.date}</div></div><SBdg s="issued"/></div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:8}}>
                {[{l:'Options exercised',v:fmt(ev.optionsExercised)},{l:'Exercise price',v:'$'+ev.exercisePrice.toFixed(4)},{l:'Total paid',v:fmtD(ev.totalPaid)},{l:'New cert',v:ev.newCertNumber}].map((m,i)=>(
                  <div key={i} style={{background:'#F8FAFC',borderRadius:6,padding:'8px 10px'}}><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>{m.l}</div><div style={{fontSize:13,fontWeight:600,color:NAVY,fontFamily:"'DM Mono',monospace"}}>{m.v}</div></div>
                ))}
              </div>
              {ev.notes&&<div style={{fontSize:11,color:'#94a3b8',marginTop:8}}>{ev.notes}</div>}
            </div>
          ))}</div>}
        </>}

        {tab==='transfer'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:12,color:'#64748b'}}>{transfers.length} transfer events</div>
            <button onClick={()=>setTrm(true)} style={BP}>+ Record transfer</button>
          </div>
          <div style={{background:'#FAEEDA',border:'0.5px solid #EF9F27',borderRadius:10,padding:'12px 16px',marginBottom:12,fontSize:12,color:'#633806',lineHeight:1.6}}>
            <strong>Stock transfer:</strong> From-holder cert cancelled → new cert issued to recipient. FD unchanged, holder composition changes. Every transfer must be recorded for a clean chain of title. Required for gifts, sales, estate transfers, and pledges.
          </div>
          {transfers.length===0?<div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:24,textAlign:'center',color:'#94a3b8',fontSize:12}}>No transfer events yet</div>:<div style={{display:'grid',gap:8}}>{transfers.map(ev=>(
            <div key={ev.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'14px 16px'}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}><div><div style={{fontWeight:600,color:NAVY,fontSize:13}}>{ev.fromHolderName} → {ev.toHolderName}</div><div style={{fontSize:11,color:'#64748b'}}>{ev.date} · {ev.transferType}</div></div><SBdg s={ev.transferType}/></div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:8}}>
                {[{l:'Shares',v:fmt(ev.shares)},{l:'Consideration',v:ev.consideration>0?fmtD(ev.consideration):'None'},{l:'Old cert',v:ev.cancelledCertNum||'—'},{l:'New cert',v:ev.newCertNumber}].map((m,i)=>(
                  <div key={i} style={{background:'#F8FAFC',borderRadius:6,padding:'8px 10px'}}><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>{m.l}</div><div style={{fontSize:13,fontWeight:600,color:NAVY,fontFamily:"'DM Mono',monospace"}}>{m.v}</div></div>
                ))}
              </div>
            </div>
          ))}</div>}
        </>}

        {tab==='preferred'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:12,color:'#64748b'}}>{prefClasses.length} preferred class{prefClasses.length!==1?'es':''}</div>
            <button onClick={()=>setPfm(true)} style={BP}>+ Add preferred class</button>
          </div>
          <div style={{background:'#E6F1FB',border:'0.5px solid #B5D4F4',borderRadius:10,padding:'12px 16px',marginBottom:12,fontSize:12,color:BLUE,lineHeight:1.6}}>
            <strong>When to use:</strong> Add a preferred class when a financing round closes and investors receive preferred stock. This defines their liquidation preference and conversion rights, which the Waterfall tab uses to model exit payouts. Seed investors typically get 1× non-participating preferred.
          </div>
          {prefClasses.length===0&&<div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:24,textAlign:'center',color:'#94a3b8',fontSize:12}}>No preferred classes yet — add one when your seed round closes</div>}
          <div style={{display:'grid',gap:10}}>
            {prefClasses.map(pc=>(
              <div key={pc.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'14px 16px'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}><div><div style={{fontWeight:600,color:NAVY,fontSize:14}}>{pc.name}</div><div style={{fontSize:11,color:'#64748b'}}>{fmt(pc.shares)} shares @ ${pc.originalIssuePx}/share</div></div><button onClick={()=>setPrefClasses(p=>p.filter(x=>x.id!==pc.id))} style={BR}>Remove</button></div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:8}}>
                  {[{l:'Type',v:pc.prefType.replace(/_/g,' ')},{l:'Liq. pref',v:pc.liquidationPref+'×'},{l:'Multiple',v:pc.prefMultiple+'×'},{l:'Anti-dilution',v:pc.antiDil.replace(/_/g,' ')},{l:'Conversion',v:pc.conversionRatio+':1'}].map((m,i)=>(
                    <div key={i} style={{background:'#F8FAFC',borderRadius:6,padding:'8px 10px'}}><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>{m.l}</div><div style={{fontSize:13,fontWeight:600,color:NAVY}}>{m.v}</div></div>
                  ))}
                </div>
                {pc.notes&&<div style={{fontSize:11,color:'#94a3b8',marginTop:8}}>{pc.notes}</div>}
              </div>
            ))}
          </div>
        </>}

        {tab==='waterfall'&&<><div style={{fontSize:12,color:'#64748b',marginBottom:12}}>Model exit proceeds distribution across all share classes</div><Waterfall holders={holders} prefClasses={prefClasses} baseFD={baseFD}/></>}

        {tab==='certs'&&<>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
            <div style={{fontSize:12,color:'#64748b'}}>{certs.length} certs · {certs.filter(c=>c.status==='issued').length} active</div>
            <button onClick={()=>{setCf({});setCm(true)}} style={BP}>+ Issue certificate</button>
          </div>
          <div style={{display:'grid',gap:8}}>
            {certs.map(c=>(
              <div key={c.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'12px 16px',display:'flex',alignItems:'center',gap:12}}>
                <div style={{background:c.status==='issued'?'#EAF3DE':c.status==='cancelled'?'#FCEBEB':'#E6F1FB',borderRadius:8,padding:'8px 12px',textAlign:'center',minWidth:76}}>
                  <div style={{fontSize:9,color:'#94a3b8',letterSpacing:'0.1em'}}>CERT</div>
                  <div style={{fontSize:15,fontWeight:700,color:NAVY,fontFamily:'monospace'}}>{c.certNumber}</div>
                  <SBdg s={c.status}/>
                </div>
                <div style={{flex:1}}>
                  <div style={{fontWeight:600,color:NAVY,fontSize:12}}>{c.holderName}</div>
                  <div style={{fontSize:11,color:'#64748b'}}>{fmt(c.shares)} {c.shareType} · {c.issueDate}</div>
                  {c.cancelReason&&<div style={{fontSize:10,color:'#dc2626'}}>{c.cancelReason}</div>}
                </div>
                <div style={{display:'flex',gap:6}}>
                  <button onClick={()=>setPrevCert(c)} style={{...BS,fontSize:11}}>View</button>
                  {c.status==='issued'&&<button onClick={()=>{const r=prompt('Reason:');if(r){setCerts(cs=>cs.map(x=>x.id===c.id?{...x,status:'cancelled',cancelDate:today(),cancelReason:r}:x));addAudit('CERT CANCELLED',c.certNumber,r)}}} style={BR}>Cancel</button>}
                </div>
              </div>
            ))}
          </div>
        </>}

        {tab==='409a'&&<div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,alignItems:'start'}}>
          <div><div style={{fontSize:14,fontWeight:600,color:NAVY,marginBottom:12}}>Valuation calculator</div><ValCalc baseFD={baseFD} onSave={v=>{setVals(vs=>[...vs,v]);addAudit('VALUATION',v.firmName,`FMV: $${v.fmv.toFixed(4)} · ${v.method} · Safe harbor: ${v.safeHarbor?'Yes':'No'}`)}} /></div>
          <div>
            <div style={{fontSize:14,fontWeight:600,color:NAVY,marginBottom:12}}>History</div>
            {vals.map(v=>(
              <div key={v.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'12px 16px',marginBottom:8}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}><div><div style={{fontWeight:600,color:NAVY,fontSize:14}}>${v.fmv.toFixed(4)} / share</div><div style={{fontSize:11,color:'#64748b'}}>{v.date} · {v.firmName}</div></div><div style={{display:'flex',gap:5}}><SBdg s={v.safeHarbor?'safe harbor':'internal'}/><SBdg s={v.status}/></div></div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6,fontSize:11}}><div><span style={{color:'#94a3b8'}}>Method: </span>{v.method}</div><div><span style={{color:'#94a3b8'}}>Valid: </span>{v.validUntil}</div><div><span style={{color:'#94a3b8'}}>Implied: </span>{fmtM(v.impliedValuation)}</div><div><span style={{color:'#94a3b8'}}>Approved: </span>{v.approvedBy.join(', ')||'Pending'}</div></div>
                {v.notes&&<div style={{fontSize:10,color:'#94a3b8',marginTop:8,padding:'6px 8px',background:'#F8FAFC',borderRadius:6}}>{v.notes}</div>}
              </div>
            ))}
            <div style={{background:'#EAF3DE',border:'0.5px solid #639922',borderRadius:8,padding:'10px 14px',fontSize:11,color:'#27500A',marginTop:8}}><strong>Ready:</strong> carta.com/valuation or Preferred Return (844) 722-7836. ~$1,500–$2,000 · 2 weeks.</div>
          </div>
        </div>}

        {tab==='vesting'&&<>
          <div style={{fontSize:12,color:'#64748b',marginBottom:12}}>Enter vesting start dates to track in real time</div>
          <div style={{display:'grid',gap:8}}>
            {holders.filter(h=>h.shareType==='option').map(h=>(
              <div key={h.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:10,padding:'12px 16px'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}><div><div style={{fontWeight:600,color:NAVY,fontSize:13}}>{h.name}</div><div style={{fontSize:11,color:'#64748b'}}>{fmt(h.shares)} options · {h.vestingSchedule||'No schedule'}</div></div><Bdg type={h.type}/></div>
                {h.vestingStart&&h.vestingTotal?<VBar h={h}/>:(
                  <div style={{display:'grid',gridTemplateColumns:'1fr auto auto',gap:8,alignItems:'center'}}>
                    <input type="date" style={{...S,marginBottom:0}} onChange={e=>setHolders(hs=>hs.map(x=>x.id===h.id?{...x,vestingStart:e.target.value}:x))}/>
                    <input type="number" placeholder="Cliff mo" style={{...S,marginBottom:0,width:80}} onChange={e=>setHolders(hs=>hs.map(x=>x.id===h.id?{...x,vestingCliff:parseInt(e.target.value)||12}:x))}/>
                    <input type="number" placeholder="Total mo" style={{...S,marginBottom:0,width:80}} onChange={e=>setHolders(hs=>hs.map(x=>x.id===h.id?{...x,vestingTotal:parseInt(e.target.value)||24}:x))}/>
                  </div>
                )}
                <div style={{marginTop:8,fontSize:11,color:'#94a3b8'}}>Exercise price: {h.exercisePrice&&h.exercisePrice>0?'$'+h.exercisePrice.toFixed(4):<span style={{color:'#f59e0b'}}>Pending 409A</span>}</div>
              </div>
            ))}
          </div>
        </>}

        {tab==='dilution'&&<>
          <div style={{display:'flex',gap:8,marginBottom:14,flexWrap:'wrap'}}>{scenarios.map((s,i)=><button key={i} onClick={()=>setSi(i)} style={{fontSize:12,padding:'6px 14px',borderRadius:6,cursor:'pointer',border:'0.5px solid',background:si===i?NAVY:'white',color:si===i?'white':NAVY,borderColor:si===i?NAVY:'#e2e8f0'}}>{s.label}</button>)}</div>
          <div style={{display:'grid',gridTemplateColumns:'180px 1fr',gap:14,alignItems:'start'}}>
            <div>
              <Pie data={cur.holders.map(h=>({label:TC[h.type]?.label||'Other',value:h.shares}))}/>
              <div style={{marginTop:8}}>{Object.entries(TC).map(([,v])=>{const t=cur.holders.filter(h=>TC[h.type]?.label===v.label).reduce((s,h)=>s+h.shares,0);if(!t)return null;return(<div key={v.label} style={{display:'flex',justifyContent:'space-between',fontSize:11,padding:'3px 0',borderBottom:'0.5px solid #f1f5f9'}}><div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:8,height:8,borderRadius:2,background:v.bg}}/><span style={{color:'#64748b'}}>{v.label}</span></div><span style={{fontFamily:"'DM Mono',monospace",fontWeight:500}}>{fmtP(t/cur.fdTotal*100)}</span></div>)})}</div>
            </div>
            <div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:12,overflow:'hidden'}}>
              <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
                <thead><tr style={{background:'#F8FAFC',borderBottom:'0.5px solid #e2e8f0'}}>{['Holder','Shares','% FD',si>0&&'Δ'].filter(Boolean).map((h,i)=><th key={i} style={{padding:'8px 12px',textAlign:i>0?'right':'left',fontWeight:500,color:'#64748b',fontSize:10}}>{h}</th>)}</tr></thead>
                <tbody>{cur.holders.map((h,i)=>{const pct=h.shares/cur.fdTotal*100;const d=si>0?pct-h.shares/baseFD*100:null;return(<tr key={h.id} style={{borderBottom:'0.5px solid #f1f5f9',background:i%2===0?'white':'#fafbfc'}}><td style={{padding:'8px 12px'}}><div style={{fontWeight:500,color:NAVY,fontSize:12}}>{h.name}</div><Bdg type={h.type}/></td><td style={{padding:'8px 12px',textAlign:'right',fontFamily:"'DM Mono',monospace"}}>{fmt(h.shares)}</td><td style={{padding:'8px 12px',textAlign:'right',fontWeight:500,fontFamily:"'DM Mono',monospace"}}>{fmtP(pct)}</td>{si>0&&<td style={{padding:'8px 12px',textAlign:'right',fontFamily:"'DM Mono',monospace",fontSize:11,color:d===null?'#64748b':d>0.01?GREEN:d<-0.01?'#dc2626':'#64748b'}}>{d===null?'new':d>0?'+'+fmtP(d):fmtP(d)}</td>}</tr>)})}</tbody>
                <tfoot><tr style={{background:'#F8FAFC',borderTop:'1px solid #e2e8f0'}}><td style={{padding:'8px 12px',fontWeight:700}}>Total FD</td><td style={{padding:'8px 12px',textAlign:'right',fontWeight:700,fontFamily:"'DM Mono',monospace"}}>{fmt(cur.fdTotal)}</td><td style={{padding:'8px 12px',textAlign:'right',fontWeight:700,fontFamily:"'DM Mono',monospace"}}>100.00%</td>{si>0&&<td/>}</tr></tfoot>
              </table>
            </div>
          </div>
        </>}

        {tab==='rounds'&&<>
          <div style={{display:'flex',justifyContent:'space-between',marginBottom:12}}><div style={{fontSize:12,color:'#64748b'}}>{rounds.length} rounds</div><button onClick={()=>{setRf({});setRm(true)}} style={BP}>+ Add round</button></div>
          {rounds.map((r,i)=>{const preFD=scenarios[i].fdTotal;const postFD=preFD+r.newShares;return(
            <div key={r.id} style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:12,padding:'14px 18px',marginBottom:10}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}><div><div style={{fontSize:13,fontWeight:600,color:NAVY}}>{r.name}</div><div style={{fontSize:11,color:'#64748b'}}>{r.date} · {r.investors}</div></div><div style={{display:'flex',gap:6}}><SBdg s={r.status}/><button onClick={()=>setRounds(rs=>rs.filter(x=>x.id!==r.id))} style={BR}>Remove</button></div></div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(5,minmax(0,1fr))',gap:8}}>
                {[{l:'Raised',v:fmtM(r.totalRaised)},{l:'New shares',v:fmt(r.newShares)},{l:'Price/sh',v:'$'+r.pricePerShare.toFixed(2)},{l:'Dilution',v:fmtP(r.newShares/postFD*100)},{l:'Pre-money',v:r.preMoneyValuation?fmtM(r.preMoneyValuation):'—'}].map((m,i)=>(
                  <div key={i} style={{background:'#F8FAFC',borderRadius:8,padding:'8px 10px'}}><div style={{fontSize:10,color:'#94a3b8',marginBottom:2}}>{m.l}</div><div style={{fontSize:14,fontWeight:600,fontFamily:"'DM Mono',monospace",color:NAVY}}>{m.v}</div></div>
                ))}
              </div>
            </div>
          )})}
        </>}

        {tab==='audit'&&<>
          <div style={{fontSize:12,color:'#64748b',marginBottom:12}}>{audit.length} entries · immutable audit trail</div>
          <div style={{background:'white',border:'0.5px solid #e2e8f0',borderRadius:12,overflow:'hidden'}}>
            <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
              <thead><tr style={{background:'#F8FAFC',borderBottom:'0.5px solid #e2e8f0'}}>{['Date','Action','Entity','Details','By'].map((h,i)=><th key={i} style={{padding:'7px 12px',textAlign:'left',fontWeight:500,color:'#64748b',fontSize:10}}>{h}</th>)}</tr></thead>
              <tbody>{[...audit].reverse().map((a,i)=>(<tr key={a.id} style={{borderBottom:'0.5px solid #f1f5f9',background:i%2===0?'white':'#fafbfc'}}><td style={{padding:'7px 12px',fontFamily:"'DM Mono',monospace",fontSize:11,color:'#64748b',whiteSpace:'nowrap'}}>{a.date}</td><td style={{padding:'7px 12px',fontWeight:500,color:NAVY,whiteSpace:'nowrap'}}>{a.action}</td><td style={{padding:'7px 12px',color:'#64748b'}}>{a.entity}</td><td style={{padding:'7px 12px',fontSize:11,color:'#64748b',maxWidth:300}}>{a.details}</td><td style={{padding:'7px 12px',fontSize:11,color:'#94a3b8',whiteSpace:'nowrap'}}>{a.performedBy}</td></tr>))}</tbody>
            </table>
          </div>
        </>}
      </div>

      <Modal open={hm} onClose={()=>{setHm(false);setEditH(null);setHf({})}} title={editH?'Edit holder':'Add holder'}>
        <input placeholder="Full name *" value={hf.name||''} onChange={e=>setHf(f=>({...f,name:e.target.value}))} style={S}/>
        <input placeholder="Role" value={hf.role||''} onChange={e=>setHf(f=>({...f,role:e.target.value}))} style={S}/>
        <input placeholder="Email" type="email" value={hf.email||''} onChange={e=>setHf(f=>({...f,email:e.target.value}))} style={S}/>
        <select value={hf.type||'common'} onChange={e=>setHf(f=>({...f,type:e.target.value as HolderType}))} style={S}>{Object.entries(TC).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select>
        <select value={hf.shareType||'common'} onChange={e=>setHf(f=>({...f,shareType:e.target.value as ShareType}))} style={S}><option value="common">Common</option><option value="option">Option</option><option value="preferred">Preferred</option></select>
        <input placeholder="Shares *" type="number" value={hf.shares||''} onChange={e=>setHf(f=>({...f,shares:parseInt(e.target.value)||0}))} style={S}/>
        <input placeholder="Issue date" type="date" value={hf.issueDate||''} onChange={e=>setHf(f=>({...f,issueDate:e.target.value}))} style={S}/>
        <input placeholder="Vesting schedule" value={hf.vestingSchedule||''} onChange={e=>setHf(f=>({...f,vestingSchedule:e.target.value}))} style={S}/>
        <input placeholder="Exercise price ($)" type="number" step="0.0001" value={hf.exercisePrice??''} onChange={e=>setHf(f=>({...f,exercisePrice:parseFloat(e.target.value)||0}))} style={S}/>
        <input placeholder="Notes" value={hf.notes||''} onChange={e=>setHf(f=>({...f,notes:e.target.value}))} style={S}/>
        <div style={{display:'flex',gap:8}}><button onClick={()=>{setHm(false);setEditH(null);setHf({})}} style={{...BS,flex:1}}>Cancel</button><button onClick={saveH} style={{...BP,flex:1}}>{editH?'Save':'Add holder'}</button></div>
      </Modal>

      <Modal open={cm} onClose={()=>setCm(false)} title="Issue certificate">
        <select value={cf.holderId||''} onChange={e=>{const h=holders.find(x=>x.id===e.target.value);setCf(f=>({...f,holderId:e.target.value,holderName:h?.name,shareType:h?.shareType,shares:h?.shares,vestingSchedule:h?.vestingSchedule,exercisePrice:h?.exercisePrice}))}} style={S}><option value="">Select holder...</option>{holders.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select>
        <input placeholder="Shares *" type="number" value={cf.shares||''} onChange={e=>setCf(f=>({...f,shares:parseInt(e.target.value)||0}))} style={S}/>
        <select value={cf.shareType||'common'} onChange={e=>setCf(f=>({...f,shareType:e.target.value as ShareType}))} style={S}><option value="common">Common</option><option value="option">Option</option><option value="preferred">Preferred</option></select>
        <input type="date" value={cf.issueDate||today()} onChange={e=>setCf(f=>({...f,issueDate:e.target.value}))} style={S}/>
        <input placeholder="Exercise price" type="number" step="0.0001" value={cf.exercisePrice??''} onChange={e=>setCf(f=>({...f,exercisePrice:parseFloat(e.target.value)||0}))} style={S}/>
        <input placeholder="Vesting schedule" value={cf.vestingSchedule||''} onChange={e=>setCf(f=>({...f,vestingSchedule:e.target.value}))} style={S}/>
        <select value={cf.boardResolution||''} onChange={e=>setCf(f=>({...f,boardResolution:e.target.value}))} style={S}><option value="">Board resolution...</option>{bres.map(r=><option key={r.id} value={r.title}>{r.title}</option>)}</select>
        <div style={{display:'flex',gap:8}}><button onClick={()=>setCm(false)} style={{...BS,flex:1}}>Cancel</button><button onClick={()=>{if(!cf.holderId||!cf.shares)return;const nn=nextCN();const nc:Certificate={id:Date.now().toString(),certNumber:nn,holderId:cf.holderId||'',holderName:holders.find(h=>h.id===cf.holderId)?.name||'',shareType:cf.shareType||'common',shares:cf.shares||0,issueDate:cf.issueDate||today(),status:'issued',boardResolution:cf.boardResolution,vestingSchedule:cf.vestingSchedule,exercisePrice:cf.exercisePrice,notes:cf.notes,signedBy:['Edwin Bannerman-Menson','Courtney W. Houchen']};setCerts(c=>[...c,nc]);addAudit('CERT ISSUED',nn,`${cf.holderName||''}: ${fmt(cf.shares||0)} ${cf.shareType}`);setCf({});setCm(false)}} style={{...BP,flex:1}}>Issue</button></div>
      </Modal>

      <Modal open={exm} onClose={()=>setExm(false)} title="Record option exercise" w={400}>
        <div style={{background:'#EAF3DE',border:'0.5px solid #639922',borderRadius:8,padding:'10px 12px',marginBottom:12,fontSize:11,color:'#27500A'}}>Options → Common. Option cert cancelled, new common cert issued, FD unchanged.</div>
        <label style={{fontSize:11,color:'#64748b',display:'block',marginBottom:4}}>Option holder *</label>
        <select value={exf.holderId} onChange={e=>setExf(f=>({...f,holderId:e.target.value}))} style={S}><option value="">Select...</option>{holders.filter(h=>h.shareType==='option').map(h=><option key={h.id} value={h.id}>{h.name} ({fmt(h.shares)} opts @ ${(h.exercisePrice||0).toFixed(4)})</option>)}</select>
        <label style={{fontSize:11,color:'#64748b',display:'block',marginBottom:4}}>Options to exercise *</label>
        <input type="number" value={exf.shares||''} onChange={e=>setExf(f=>({...f,shares:parseInt(e.target.value)||0}))} style={S} placeholder={exf.holderId?`Max: ${fmt(holders.find(h=>h.id===exf.holderId)?.shares||0)}`:''}/>
        {exf.holderId&&exf.shares>0&&(()=>{const h=holders.find(x=>x.id===exf.holderId);const px=h?.exercisePrice||0;return(<div style={{background:'#F8FAFC',borderRadius:8,padding:10,marginBottom:8,fontSize:11,display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}><div><span style={{color:'#94a3b8'}}>Price/sh: </span><strong>${px.toFixed(4)}</strong></div><div><span style={{color:'#94a3b8'}}>Total: </span><strong>{fmtD(exf.shares*px)}</strong></div></div>)})()}
        <input type="date" value={exf.date} onChange={e=>setExf(f=>({...f,date:e.target.value}))} style={S}/>
        <input placeholder="Notes" value={exf.notes} onChange={e=>setExf(f=>({...f,notes:e.target.value}))} style={S}/>
        <div style={{display:'flex',gap:8}}><button onClick={()=>setExm(false)} style={{...BS,flex:1}}>Cancel</button><button onClick={execExercise} style={{...BP,flex:1}}>Execute exercise</button></div>
      </Modal>

      <Modal open={trm} onClose={()=>setTrm(false)} title="Record stock transfer" w={420}>
        <div style={{background:'#FAEEDA',border:'0.5px solid #EF9F27',borderRadius:8,padding:'10px 12px',marginBottom:12,fontSize:11,color:'#633806'}}>Old cert cancelled → new cert issued to recipient. FD unchanged.</div>
        <label style={{fontSize:11,color:'#64748b',display:'block',marginBottom:4}}>From holder *</label>
        <select value={trf.fromId} onChange={e=>setTrf(f=>({...f,fromId:e.target.value}))} style={S}><option value="">Select...</option>{holders.filter(h=>h.shareType==='common'||h.shareType==='preferred').map(h=><option key={h.id} value={h.id}>{h.name} ({fmt(h.shares)} {h.shareType})</option>)}</select>
        <label style={{fontSize:11,color:'#64748b',display:'block',marginBottom:4}}>Shares to transfer *</label>
        <input type="number" value={trf.shares||''} onChange={e=>setTrf(f=>({...f,shares:parseInt(e.target.value)||0}))} style={S} placeholder={trf.fromId?`Max: ${fmt(holders.find(h=>h.id===trf.fromId)?.shares||0)}`:''}/>
        <select value={trf.transferType} onChange={e=>setTrf(f=>({...f,transferType:e.target.value as typeof trf.transferType}))} style={S}><option value="sale">Sale</option><option value="gift">Gift</option><option value="estate">Estate transfer</option><option value="pledge">Pledge</option></select>
        <input placeholder="Recipient full name *" value={trf.toName} onChange={e=>setTrf(f=>({...f,toName:e.target.value}))} style={S}/>
        <input placeholder="Recipient email" type="email" value={trf.toEmail} onChange={e=>setTrf(f=>({...f,toEmail:e.target.value}))} style={S}/>
        {trf.transferType==='sale'&&<input placeholder="Consideration paid ($)" type="number" step="0.01" value={trf.consideration||''} onChange={e=>setTrf(f=>({...f,consideration:parseFloat(e.target.value)||0}))} style={S}/>}
        <input type="date" value={trf.date} onChange={e=>setTrf(f=>({...f,date:e.target.value}))} style={S}/>
        <input placeholder="Notes" value={trf.notes} onChange={e=>setTrf(f=>({...f,notes:e.target.value}))} style={S}/>
        <div style={{display:'flex',gap:8}}><button onClick={()=>setTrm(false)} style={{...BS,flex:1}}>Cancel</button><button onClick={execTransfer} style={{...BP,flex:1}}>Execute transfer</button></div>
      </Modal>

      <Modal open={pfm} onClose={()=>setPfm(false)} title="Add preferred stock class" w={460}>
        <div style={{background:'#FBEAF0',border:'0.5px solid #ED93B1',borderRadius:8,padding:'10px 12px',marginBottom:12,fontSize:11,color:'#72243E'}}>Add when a financing round closes. Defines liquidation preference and conversion rights for the Waterfall model.</div>
        <input placeholder="Class name (e.g. Series Seed Preferred) *" value={pff.name||''} onChange={e=>setPff(f=>({...f,name:e.target.value}))} style={S}/>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <div><label style={{fontSize:11,color:'#64748b'}}>Shares issued</label><input type="number" value={pff.shares||''} onChange={e=>setPff(f=>({...f,shares:parseInt(e.target.value)||0}))} style={S}/></div>
          <div><label style={{fontSize:11,color:'#64748b'}}>Issue price ($) *</label><input type="number" step="0.01" value={pff.originalIssuePx||''} onChange={e=>setPff(f=>({...f,originalIssuePx:parseFloat(e.target.value)||0}))} style={S}/></div>
        </div>
        <select value={pff.prefType||'non_participating'} onChange={e=>setPff(f=>({...f,prefType:e.target.value as PrefType}))} style={S}><option value="non_participating">Non-participating (standard)</option><option value="participating">Participating (double-dip)</option><option value="participating_capped">Participating with cap</option></select>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <div><label style={{fontSize:11,color:'#64748b'}}>Liq. preference</label><input type="number" step="0.1" value={pff.liquidationPref||1} onChange={e=>setPff(f=>({...f,liquidationPref:parseFloat(e.target.value)||1}))} style={S} placeholder="1.0"/></div>
          <div><label style={{fontSize:11,color:'#64748b'}}>Preference multiple</label><input type="number" step="0.1" value={pff.prefMultiple||1} onChange={e=>setPff(f=>({...f,prefMultiple:parseFloat(e.target.value)||1}))} style={S} placeholder="1.0"/></div>
        </div>
        <select value={pff.antiDil||'broad_weighted'} onChange={e=>setPff(f=>({...f,antiDil:e.target.value as AntiDilType}))} style={S}><option value="none">No anti-dilution</option><option value="broad_weighted">Broad-based weighted average (standard)</option><option value="narrow_weighted">Narrow-based weighted average</option><option value="full_ratchet">Full ratchet (aggressive)</option></select>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8}}>
          <div><label style={{fontSize:11,color:'#64748b'}}>Conversion ratio</label><input type="number" step="0.01" value={pff.conversionRatio||1} onChange={e=>setPff(f=>({...f,conversionRatio:parseFloat(e.target.value)||1}))} style={S} placeholder="1.0"/></div>
          <div><label style={{fontSize:11,color:'#64748b'}}>Votes per share</label><input type="number" value={pff.votesPerShare||1} onChange={e=>setPff(f=>({...f,votesPerShare:parseInt(e.target.value)||1}))} style={S} placeholder="1"/></div>
        </div>
        <input placeholder="Notes" value={pff.notes||''} onChange={e=>setPff(f=>({...f,notes:e.target.value}))} style={S}/>
        <div style={{display:'flex',gap:8}}><button onClick={()=>setPfm(false)} style={{...BS,flex:1}}>Cancel</button><button onClick={savePref} style={{...BP,flex:1}}>Add class</button></div>
      </Modal>

      <Modal open={rm} onClose={()=>setRm(false)} title="Add financing round">
        <input placeholder="Round name" value={rf.name||''} onChange={e=>setRf(f=>({...f,name:e.target.value}))} style={S}/>
        <input placeholder="Date" value={rf.date||''} onChange={e=>setRf(f=>({...f,date:e.target.value}))} style={S}/>
        <input placeholder="New shares" type="number" value={rf.newShares||''} onChange={e=>setRf(f=>({...f,newShares:parseInt(e.target.value)||0}))} style={S}/>
        <input placeholder="Price/share ($)" type="number" step="0.01" value={rf.pricePerShare||''} onChange={e=>setRf(f=>({...f,pricePerShare:parseFloat(e.target.value)||0}))} style={S}/>
        <input placeholder="Total raised ($)" type="number" value={rf.totalRaised||''} onChange={e=>setRf(f=>({...f,totalRaised:parseInt(e.target.value)||0}))} style={S}/>
        <input placeholder="Pre-money valuation ($)" type="number" value={rf.preMoneyValuation||''} onChange={e=>setRf(f=>({...f,preMoneyValuation:parseInt(e.target.value)||0}))} style={S}/>
        <input placeholder="Investors" value={rf.investors||''} onChange={e=>setRf(f=>({...f,investors:e.target.value}))} style={S}/>
        <select value={rf.status||'projected'} onChange={e=>setRf(f=>({...f,status:e.target.value as Round['status']}))} style={S}><option value="projected">Projected</option><option value="completed">Completed</option></select>
        <div style={{display:'flex',gap:8}}><button onClick={()=>setRm(false)} style={{...BS,flex:1}}>Cancel</button><button onClick={()=>{if(!rf.name||!rf.newShares)return;const nr:Round={id:Date.now().toString(),name:'',date:'',newShares:0,pricePerShare:0,totalRaised:0,investors:'',status:'projected',...rf};setRounds(r=>[...r,nr]);addAudit('ROUND ADDED',nr.name,`${fmt(nr.newShares)} @ $${nr.pricePerShare}`);setRm(false)}} style={{...BP,flex:1}}>Add round</button></div>
      </Modal>

      {prevCert&&<div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.55)',display:'flex',alignItems:'center',justifyContent:'center',zIndex:200,padding:20,overflowY:'auto'}}><CertView cert={prevCert} onClose={()=>setPrevCert(null)}/></div>}
    </div>
  )
}
