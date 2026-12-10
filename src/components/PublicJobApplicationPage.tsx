import { CSSProperties, FormEvent, useEffect, useState } from 'react';
import { BriefcaseBusiness, CheckCircle2, MapPin, UploadCloud } from 'lucide-react';
import { getPublicPosting, submitPublicApplication } from '../services/recruitmentService';

export default function PublicJobApplicationPage({ postingId }: { postingId: number }) {
  const [posting,setPosting]=useState<any>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [reference,setReference]=useState('');
  const [confirmationSent,setConfirmationSent]=useState(true);
  const [busy,setBusy]=useState(false);
  const [file,setFile]=useState<File|null>(null);
  const [form,setForm]=useState({applicant_name:'',applicant_email:'',applicant_phone:'',applicant_location:'',experience_summary:'',education_summary:'',cover_letter:''});
  useEffect(()=>{let active=true;void getPublicPosting(postingId).then(result=>{if(!active)return;if(result.success)setPosting(result.posting);else setError(result.message||'This job is unavailable');setLoading(false)});return()=>{active=false}},[postingId]);
  const submit=async(e:FormEvent)=>{e.preventDefault();setError('');setBusy(true);const data=new FormData();Object.entries(form).forEach(([key,value])=>data.append(key,value));data.append('privacy_consent','true');if(file)data.append('resume',file);const result=await submitPublicApplication(postingId,data);if(result.success){setReference(result.reference||'');setConfirmationSent(Boolean(result.confirmation_sent));}else setError(result.message||'Application could not be submitted');setBusy(false)};
  const input:CSSProperties={width:'100%',padding:'.7rem .75rem',border:'1px solid #cbd5e1',borderRadius:9,font:'inherit',fontSize:'.9rem',boxSizing:'border-box'};
  return <main style={{minHeight:'100vh',background:'#f8fafc',padding:'2rem 1rem',fontFamily:'Inter,system-ui,sans-serif',color:'#0f172a'}}>
    <div style={{maxWidth:850,margin:'0 auto'}}><div style={{display:'flex',alignItems:'center',gap:'.55rem',color:'#1d4ed8',fontWeight:800,marginBottom:'1.1rem'}}><BriefcaseBusiness size={20}/> Femtech Careers</div>
    {loading?<section style={{padding:'3rem',background:'white',borderRadius:14,textAlign:'center',color:'#64748b'}}>Loading job details…</section>:error&&!posting?<section style={{padding:'3rem',background:'white',borderRadius:14,textAlign:'center',color:'#b91c1c'}}>{error}</section>:reference?<section style={{padding:'3rem',background:'white',borderRadius:14,textAlign:'center'}}><CheckCircle2 size={42} color="#059669"/><h1 style={{fontSize:'1.4rem'}}>Application received</h1><p>Thank you for applying for {posting.title}.</p><p style={{color:'#475569'}}>Your reference: <strong>{reference}</strong></p>{!confirmationSent&&<p style={{fontSize:'.8rem',color:'#a16207'}}>Your application was saved, but the confirmation email could not be sent. Keep your reference for follow-up.</p>}</section>:posting&&<>
      <section style={{background:'white',padding:'1.5rem',borderRadius:16,border:'1px solid #e2e8f0',marginBottom:'1rem'}}><div style={{fontSize:'.72rem',fontWeight:700,color:'#2563eb',textTransform:'uppercase',letterSpacing:'.06em'}}>{posting.department_name||'Femtech'}</div><h1 style={{fontSize:'1.8rem',margin:'.45rem 0'}}>{posting.title}</h1><div style={{display:'flex',gap:'1rem',flexWrap:'wrap',fontSize:'.82rem',color:'#64748b'}}><span><MapPin size={14} style={{verticalAlign:'middle'}}/> {posting.location||'Location to be discussed'}</span><span>{String(posting.employment_type||'').replace('_',' ')}</span><span>Apply by {new Date(posting.application_deadline).toLocaleDateString()}</span>{posting.salary_range_min!==null&&posting.salary_range_min!==undefined&&<span>₦{Number(posting.salary_range_min).toLocaleString()}{posting.salary_range_max?` – ₦${Number(posting.salary_range_max).toLocaleString()}`:''}</span>}</div><div style={{marginTop:'1.1rem',lineHeight:1.65,whiteSpace:'pre-wrap'}}>{posting.description}</div></section>
      <form onSubmit={submit} style={{background:'white',padding:'1.5rem',borderRadius:16,border:'1px solid #e2e8f0',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:'.9rem'}}>
        <h2 style={{gridColumn:'1/-1',fontSize:'1.1rem',margin:0}}>Apply for this role</h2>
        {error&&<div role="alert" style={{gridColumn:'1/-1',padding:'.7rem',background:'#fef2f2',color:'#b91c1c',borderRadius:8,fontSize:'.82rem'}}>{error}</div>}
        <label style={{fontSize:'.8rem'}}>Full name *<input required maxLength={255} style={input} value={form.applicant_name} onChange={e=>setForm({...form,applicant_name:e.target.value})}/></label>
        <label style={{fontSize:'.8rem'}}>Email *<input required type="email" style={input} value={form.applicant_email} onChange={e=>setForm({...form,applicant_email:e.target.value})}/></label>
        <label style={{fontSize:'.8rem'}}>Phone<input style={input} value={form.applicant_phone} onChange={e=>setForm({...form,applicant_phone:e.target.value})}/></label>
        <label style={{fontSize:'.8rem'}}>Location<input style={input} value={form.applicant_location} onChange={e=>setForm({...form,applicant_location:e.target.value})}/></label>
        <label style={{fontSize:'.8rem'}}>Experience summary<textarea rows={3} style={input} value={form.experience_summary} onChange={e=>setForm({...form,experience_summary:e.target.value})}/></label>
        <label style={{fontSize:'.8rem'}}>Education / qualifications<textarea rows={3} style={input} value={form.education_summary} onChange={e=>setForm({...form,education_summary:e.target.value})}/></label>
        <label style={{gridColumn:'1/-1',fontSize:'.8rem'}}>Cover letter<textarea rows={4} style={input} value={form.cover_letter} onChange={e=>setForm({...form,cover_letter:e.target.value})}/></label>
        <label style={{gridColumn:'1/-1',fontSize:'.8rem'}}>CV / résumé (PDF, DOC or DOCX, max 5 MB)<span style={{display:'flex',alignItems:'center',gap:'.55rem',marginTop:'.35rem',padding:'.75rem',border:'1px dashed #94a3b8',borderRadius:9,color:'#475569'}}><UploadCloud size={18}/><input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={e=>setFile(e.target.files?.[0]||null)}/></span>{file&&<small>{file.name} ({Math.ceil(file.size/1024)} KB)</small>}</label>
        <label style={{gridColumn:'1/-1',display:'flex',gap:'.5rem',alignItems:'flex-start',fontSize:'.75rem',color:'#475569'}}><input required type="checkbox"/> I consent to Femtech using the information and documents I submit to assess my application and contact me about this role.</label>
        <button type="submit" disabled={busy} style={{gridColumn:'1/-1',justifySelf:'start',border:0,borderRadius:9,padding:'.7rem 1rem',background:'#2563eb',color:'white',fontWeight:700,cursor:'pointer'}}>{busy?'Submitting…':'Submit application'}</button>
      </form><p style={{fontSize:'.7rem',color:'#64748b',textAlign:'center',marginTop:'1rem'}}>Your application materials are visible only to authorized recruitment staff.</p>
    </>}</div>
  </main>;
}
