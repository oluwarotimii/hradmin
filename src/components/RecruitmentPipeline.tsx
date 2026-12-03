import { CSSProperties, FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, FileText, MessageSquareText, Plus, RefreshCw, Send, UserPlus, X } from 'lucide-react';
import { T } from '../theme';
import { getAvailableRolesForInvitation } from '../services/staffManagementService';
import { getAllBranches, Branch } from '../services/branchManagementService';
import { getAllDepartments, Department } from '../services/departmentManagementService';
import { Role } from '../services/roleManagementService';
import {
  addCandidateNote, addPipelineStage, createSourcedCandidate, downloadCandidateResume, emailCandidate, getCandidateProfile, hireCandidate,
  getPipeline, moveCandidate, RecruitmentApplication, RecruitmentStage,
} from '../services/recruitmentService';

interface Props { openingId: number; openingTitle: string; onClose: () => void; canManage: boolean; canManageStages: boolean; canCreateCandidate: boolean; canAddNote: boolean; canEmail: boolean; canHire: boolean; }
const field: CSSProperties = { width: '100%', padding: '.55rem .65rem', border: `1px solid ${T.borderStrong}`, borderRadius: 8, font: 'inherit', fontSize: '.8rem', boxSizing: 'border-box' };
const btn: CSSProperties = { border: `1px solid ${T.border}`, borderRadius: 8, padding: '.48rem .65rem', background: T.surface, color: T.textSub, cursor: 'pointer', font: 'inherit', fontSize: '.76rem', display: 'inline-flex', alignItems: 'center', gap: '.35rem' };

export default function RecruitmentPipeline({ openingId, openingTitle, onClose, canManage, canManageStages, canCreateCandidate, canAddNote, canEmail, canHire }: Props) {
  const [stages, setStages] = useState<RecruitmentStage[]>([]);
  const [applications, setApplications] = useState<RecruitmentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<RecruitmentApplication | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [showCandidate, setShowCandidate] = useState(false);
  const [showStage, setShowStage] = useState(false);
  const [candidateForm, setCandidateForm] = useState({ applicant_name: '', applicant_email: '', applicant_phone: '', applicant_location: '', source: 'sourced', experience_summary: '', education_summary: '', cover_letter: '' });
  const [candidateResume, setCandidateResume] = useState<File | null>(null);
  const [stageName, setStageName] = useState('');
  const [note, setNote] = useState('');
  const [interviewAt,setInterviewAt]=useState('');
  const [interviewType,setInterviewType]=useState('');
  const [recommendation,setRecommendation]=useState('');
  const [rating,setRating]=useState('');
  const [emailForm, setEmailForm] = useState({ subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'overview'|'notes'|'history'|'email'>('overview');
  const [notice, setNotice] = useState('');
  const [showHire, setShowHire] = useState(false);
  const [roles,setRoles]=useState<Role[]>([]);
  const [branches,setBranches]=useState<Branch[]>([]);
  const [departments,setDepartments]=useState<Department[]>([]);
  const [hireForm,setHireForm]=useState({role_id:'',branch_id:'',department_id:''});

  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    const result = await getPipeline(openingId);
    if (result.success && result.data) {
      setStages(result.data.stages || []);
      setApplications(result.data.applications || []);
    } else setError(result.message || 'Could not load the recruitment pipeline');
    setLoading(false);
  }, [openingId]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(()=>{if(!canHire)return;void Promise.all([getAvailableRolesForInvitation(),getAllBranches(),getAllDepartments()]).then(([roleResult,branchResult,departmentResult])=>{if(roleResult.success)setRoles(roleResult.roles||[]);if(branchResult.success)setBranches(branchResult.branches||[]);if(departmentResult.success)setDepartments(departmentResult.departments||[])});},[canHire]);

  const showProfile = async (app: RecruitmentApplication) => {
    setSelected(app); setProfile(null); setTab('overview');
    const result = await getCandidateProfile(app.id);
    if (result.success) setProfile(result.data);
    else setError(result.message || 'Could not load candidate profile');
  };

  const saveCandidate = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    const payload = new FormData();
    Object.entries(candidateForm).forEach(([key, value]) => payload.append(key, value));
    if (candidateResume) payload.append('resume', candidateResume);
    const result = await createSourcedCandidate(openingId, payload);
    if (result.success) { setShowCandidate(false); setCandidateForm({ applicant_name:'',applicant_email:'',applicant_phone:'',applicant_location:'',source:'sourced',experience_summary:'',education_summary:'',cover_letter:'' }); setCandidateResume(null); await refresh(); }
    else setError(result.message || 'Could not add candidate');
    setBusy(false);
  };

  const createStage = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    const result = await addPipelineStage(openingId, { name: stageName.trim(), stage_type: 'custom' });
    if (result.success) { setStageName(''); setShowStage(false); await refresh(); }
    else setError(result.message || 'Could not add stage');
    setBusy(false);
  };

  const handleMove = async (app: RecruitmentApplication, decision: string) => {
    const result = await moveCandidate(app.id, { decision, stage_id: null, explanation: decision === 'rejected' ? 'Rejected by reviewer' : undefined });
    if (!result.success) setError(result.message || 'Could not update candidate');
    else await refresh();
  };

  const saveNote = async (event: FormEvent) => {
    event.preventDefault(); if (!selected) return; setBusy(true);
    const result = await addCandidateNote(selected.id, { note, interview_at: interviewAt || null, interview_type: interviewType || null, recommendation: recommendation || null, rating: rating ? Number(rating) : null });
    if (result.success) { setNote('');setInterviewAt('');setInterviewType('');setRecommendation('');setRating(''); setNotice('Private interview note saved'); const updated = await getCandidateProfile(selected.id); if (updated.success) setProfile(updated.data); }
    else setError(result.message || 'Could not save note');
    setBusy(false);
  };

  const sendEmail = async (event: FormEvent) => {
    event.preventDefault(); if (!selected) return; setBusy(true);
    const result = await emailCandidate(selected.id, emailForm);
    if (result.success) { setEmailForm({ subject:'',body:'' }); setNotice('Email sent'); const updated = await getCandidateProfile(selected.id); if (updated.success) setProfile(updated.data); }
    else setError(result.message || 'Could not send email');
    setBusy(false);
  };

  const completeHire = async (event:FormEvent) => {
    event.preventDefault(); if(!selected)return; setBusy(true);setError('');
    const result=await hireCandidate(selected.id,{role_id:Number(hireForm.role_id),branch_id:Number(hireForm.branch_id),department_id:Number(hireForm.department_id)});
    if(result.success){setShowHire(false);setNotice('Candidate invited to staff onboarding and linked to this application.');await refresh();const updated=await getCandidateProfile(selected.id);if(updated.success)setProfile(updated.data);}
    else setError(result.message||'Could not start staff onboarding');
    setBusy(false);
  };

  const activeStages = stages.filter(stage => stage.application_count !== undefined || applications.some(app => app.stage_id === stage.id));
  const columns = stages.length ? stages : activeStages;
  const overlay: CSSProperties = { position:'fixed', inset:0, background:'rgba(15,23,42,.45)', zIndex:50, display:'grid', placeItems:'center', padding:'1rem' };
  const panel: CSSProperties = { width:'min(900px, 96vw)', maxHeight:'90vh', overflow:'auto', borderRadius:16, background:T.surface, boxShadow:'0 20px 60px rgba(15,23,42,.2)' };

  return <div style={{ position:'fixed', inset:0, background:'#f8fafc', zIndex:30, display:'flex', flexDirection:'column', color:T.text }}>
    <header style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'.8rem', padding:'1rem 1.25rem', borderBottom:`1px solid ${T.border}`, background:T.surface }}>
      <div><div style={{ fontSize:'.7rem', color:T.textMuted, marginBottom:'.2rem' }}>Recruitment pipeline</div><h2 style={{ margin:0,fontSize:'1.05rem' }}>{openingTitle}</h2></div>
      <div style={{ display:'flex', gap:'.5rem', flexWrap:'wrap' }}>
        <button style={btn} onClick={() => void refresh()}><RefreshCw size={14}/> Refresh</button>
        {canManageStages && <button style={btn} onClick={() => setShowStage(true)}><Plus size={14}/> Add stage</button>}
        {canCreateCandidate && <button className="btn btn-primary btn-sm" onClick={() => setShowCandidate(true)}><UserPlus size={15}/> Add candidate</button>}
        <button style={btn} onClick={onClose} aria-label="Close pipeline"><X size={16}/></button>
      </div>
    </header>
    {notice && <div role="status" style={{ padding:'.45rem 1.25rem', background:'#ecfdf5', color:'#047857',fontSize:'.78rem' }}><CheckCircle2 size={14} style={{verticalAlign:'middle',marginRight:'.35rem'}}/>{notice}<button onClick={()=>setNotice('')} style={{float:'right',border:0,background:'none',cursor:'pointer'}}>Dismiss</button></div>}
    {error && <div role="alert" style={{ padding:'.55rem 1.25rem', background:'#fef2f2', color:'#b91c1c',fontSize:'.8rem' }}>{error}<button onClick={()=>setError('')} style={{float:'right',border:0,background:'none',cursor:'pointer'}}>Dismiss</button></div>}
    {loading ? <div style={{flex:1,display:'grid',placeItems:'center',color:T.textMuted}}><RefreshCw className="animate-spin" size={18}/> Loading pipeline…</div> : !stages.length ? <div style={{flex:1,display:'grid',placeItems:'center',color:T.textMuted}}>No stages configured for this opening yet.</div> :
      <div style={{ flex:1, overflow:'auto', padding:'1rem', display:'grid', gridTemplateColumns:`repeat(${Math.max(stages.length,1)}, minmax(235px, 1fr))`, gap:'.8rem', alignItems:'start' }}>
        {stages.map(stage => {
          const candidates = applications.filter(app => app.stage_id === stage.id && !['rejected','hired','withdrawn'].includes(app.decision));
          return <section key={stage.id} style={{ background:'#f1f5f9', borderRadius:12, minHeight:180, padding:'.7rem' }}>
            <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',padding:'.1rem .1rem .65rem' }}><strong style={{fontSize:'.82rem'}}>{stage.name}</strong><span style={{fontSize:'.7rem',background:T.surface,borderRadius:99,padding:'.18rem .45rem'}}>{candidates.length}</span></div>
            <div style={{display:'grid',gap:'.55rem'}}>{candidates.map(app => <article key={app.id} style={{padding:'.75rem',background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,boxShadow:'0 1px 2px rgba(15,23,42,.04)'}}>
              <button onClick={()=>void showProfile(app)} style={{padding:0,border:0,background:'transparent',textAlign:'left',cursor:'pointer',color:T.text,width:'100%'}}><strong style={{fontSize:'.82rem'}}>{app.applicant_name}</strong><span style={{display:'block',fontSize:'.7rem',color:T.textMuted,marginTop:'.22rem'}}>{app.applicant_email}</span></button>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:'.65rem',fontSize:'.68rem',color:T.textMuted}}><span>{app.source.replace('_',' ')}</span><span>{new Date(app.applied_at).toLocaleDateString()}</span></div>
              {canManage && <div style={{display:'flex',gap:'.35rem',marginTop:'.65rem',flexWrap:'wrap'}}>
                <button style={btn} onClick={()=>void handleMove(app,'passed')}><ChevronRight size={13}/> Pass</button>
                <button style={{...btn,color:'#b91c1c'}} onClick={()=>void handleMove(app,'rejected')}>Reject</button>
                <button style={btn} onClick={()=>void handleMove(app,'on_hold')}>Hold</button>
                {app.decision==='on_hold'&&<button style={btn} onClick={()=>void handleMove(app,'pending')}>Resume</button>}
              </div>}
            </article>)}</div>
          </section>;
        })}
        <section style={{background:'#f8fafc',border:'1px dashed #cbd5e1',borderRadius:12,padding:'.75rem',minHeight:110}}><strong style={{fontSize:'.82rem'}}>Closed applications</strong><div style={{fontSize:'.72rem',color:T.textMuted,marginTop:'.4rem'}}>{applications.filter(a=>['rejected','hired','withdrawn'].includes(a.decision)).length} rejected, hired or withdrawn</div></section>
      </div>}

    {showCandidate && <div style={overlay} onClick={()=>setShowCandidate(false)}><form onSubmit={saveCandidate} onClick={e=>e.stopPropagation()} style={{...panel,width:'min(520px,96vw)'}}>
      <div style={{padding:'1rem 1.15rem',borderBottom:`1px solid ${T.border}`,display:'flex',justifyContent:'space-between'}}><div><h3 style={{margin:0,fontSize:'.95rem'}}>Add candidate</h3><p style={{margin:'.25rem 0 0',fontSize:'.75rem',color:T.textMuted}}>This candidate will enter the first pipeline stage.</p></div><button type="button" style={btn} onClick={()=>setShowCandidate(false)}><X size={15}/></button></div>
      <div style={{padding:'1rem 1.15rem',display:'grid',gap:'.7rem'}}><label style={{fontSize:'.76rem'}}>Full name *<input required maxLength={255} style={field} value={candidateForm.applicant_name} onChange={e=>setCandidateForm({...candidateForm,applicant_name:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Email *<input required type="email" style={field} value={candidateForm.applicant_email} onChange={e=>setCandidateForm({...candidateForm,applicant_email:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Phone<input style={field} value={candidateForm.applicant_phone} onChange={e=>setCandidateForm({...candidateForm,applicant_phone:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Location<input style={field} value={candidateForm.applicant_location} onChange={e=>setCandidateForm({...candidateForm,applicant_location:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Source<select style={field} value={candidateForm.source} onChange={e=>setCandidateForm({...candidateForm,source:e.target.value})}><option value="sourced">Sourced</option><option value="referral">Referral</option><option value="direct">Direct</option></select></label><label style={{fontSize:'.76rem'}}>CV / Resume (PDF, DOC, DOCX; max 5 MB)<input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" style={field} onChange={e=>setCandidateResume(e.target.files?.[0] || null)}/></label><label style={{fontSize:'.76rem'}}>Experience summary<textarea rows={3} style={field} value={candidateForm.experience_summary} onChange={e=>setCandidateForm({...candidateForm,experience_summary:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Education summary<textarea rows={2} style={field} value={candidateForm.education_summary} onChange={e=>setCandidateForm({...candidateForm,education_summary:e.target.value})}/></label><label style={{fontSize:'.76rem'}}>Cover letter<textarea rows={3} style={field} value={candidateForm.cover_letter} onChange={e=>setCandidateForm({...candidateForm,cover_letter:e.target.value})}/></label></div>
      <div style={{padding:'.8rem 1.15rem',borderTop:`1px solid ${T.border}`,display:'flex',justifyContent:'flex-end',gap:'.5rem'}}><button type="button" style={btn} onClick={()=>setShowCandidate(false)}>Cancel</button><button className="btn btn-primary btn-sm" disabled={busy}>{busy?'Saving…':'Add candidate'}</button></div>
    </form></div>}
    {showStage && <div style={overlay} onClick={()=>setShowStage(false)}><form onSubmit={createStage} onClick={e=>e.stopPropagation()} style={{...panel,width:'min(420px,96vw)'}}><div style={{padding:'1rem'}}><h3 style={{margin:'0 0 .7rem',fontSize:'.95rem'}}>Add pipeline stage</h3><input autoFocus required maxLength={100} style={field} placeholder="e.g. Technical interview" value={stageName} onChange={e=>setStageName(e.target.value)}/><div style={{display:'flex',justifyContent:'flex-end',gap:'.5rem',marginTop:'1rem'}}><button type="button" style={btn} onClick={()=>setShowStage(false)}>Cancel</button><button className="btn btn-primary btn-sm" disabled={busy}>Add stage</button></div></div></form></div>}

    {selected && <div style={overlay} onClick={()=>{setSelected(null);setProfile(null)}}><section role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()} style={{...panel,width:'min(760px,96vw)'}}>
      <header style={{padding:'1rem 1.2rem',borderBottom:`1px solid ${T.border}`,display:'flex',justifyContent:'space-between',alignItems:'start'}}><div><h3 style={{margin:0,fontSize:'1rem'}}>{selected.applicant_name}</h3><p style={{margin:'.25rem 0 0',fontSize:'.78rem',color:T.textMuted}}>{selected.applicant_email} · {selected.stage_name || 'No stage'}</p></div><div style={{display:'flex',gap:'.4rem'}}>{canHire&&profile?.application?.decision!=='hired'&&profile?.application?.decision!=='rejected'&&<button className="btn btn-primary btn-sm" onClick={()=>setShowHire(true)}>Invite as staff</button>}<button style={btn} onClick={()=>{setSelected(null);setProfile(null)}}><X size={16}/></button></div></header>
      {!profile ? <div style={{padding:'2rem',textAlign:'center',color:T.textMuted}}>Loading candidate profile…</div> : <>
        <nav style={{display:'flex',gap:'.35rem',padding:'.65rem 1rem',borderBottom:`1px solid ${T.border}`,overflowX:'auto'}}>{(['overview','notes','history','email'] as const).map(item=><button key={item} style={{...btn,background:tab===item?T.primaryPale:T.surface,color:tab===item?T.primary:T.textSub}} onClick={()=>setTab(item)}>{item==='overview'?'Profile':item==='notes'?'Private notes':item==='history'?'Timeline':'Email candidate'}</button>)}</nav>
        <div style={{padding:'1rem 1.2rem',maxHeight:'60vh',overflow:'auto'}}>
          {tab==='overview' && <div style={{display:'grid',gap:'.75rem',fontSize:'.8rem'}}><div><b>Phone:</b> {profile.application.applicant_phone || '—'} · <b>Location:</b> {profile.application.applicant_location || '—'}</div><div><b>Source:</b> {profile.application.source} · <b>Applied:</b> {new Date(profile.application.applied_at).toLocaleString()}</div><div><b>Experience</b><p style={{whiteSpace:'pre-wrap',color:T.textSub}}>{profile.application.experience_summary || 'No experience details provided.'}</p></div><div><b>Education</b><p style={{whiteSpace:'pre-wrap',color:T.textSub}}>{profile.application.education_summary || 'No education details provided.'}</p></div><div><b>Cover letter</b><p style={{whiteSpace:'pre-wrap',color:T.textSub}}>{profile.application.cover_letter || 'No cover letter provided.'}</p></div>{profile.application.resume_file_path && <button style={btn} onClick={async()=>{const result=await downloadCandidateResume(selected.id);if(!result.success)setError(result.message||'Could not download the CV')}}><FileText size={14}/> Download CV</button>}</div>}
          {tab==='notes' && <div style={{display:'grid',gap:'.75rem'}}>{canAddNote && <form onSubmit={saveNote}>
            <label style={{fontSize:'.77rem'}}>Internal interview feedback<textarea required rows={4} style={{...field,marginTop:'.3rem'}} value={note} onChange={e=>setNote(e.target.value)} placeholder="Capture evidence and feedback. This is private to authorized staff."/></label>
            <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'.55rem',marginTop:'.55rem'}}>
              <label style={{fontSize:'.74rem'}}>Interview date<input type="datetime-local" style={field} value={interviewAt} onChange={e=>setInterviewAt(e.target.value)}/></label>
              <label style={{fontSize:'.74rem'}}>Interview type<input style={field} placeholder="Panel, phone, technical…" value={interviewType} onChange={e=>setInterviewType(e.target.value)}/></label>
              <label style={{fontSize:'.74rem'}}>Recommendation<select style={field} value={recommendation} onChange={e=>setRecommendation(e.target.value)}><option value="">No recommendation</option><option value="strong_yes">Strong yes</option><option value="yes">Yes</option><option value="undecided">Undecided</option><option value="no">No</option><option value="strong_no">Strong no</option></select></label>
              <label style={{fontSize:'.74rem'}}>Rating<select style={field} value={rating} onChange={e=>setRating(e.target.value)}><option value="">No rating</option><option value="1">1 / 5</option><option value="2">2 / 5</option><option value="3">3 / 5</option><option value="4">4 / 5</option><option value="5">5 / 5</option></select></label>
            </div>
            <button className="btn btn-primary btn-sm" disabled={busy} style={{marginTop:'.6rem'}}><MessageSquareText size={14}/> Save private note</button>
          </form>}{(profile.notes || []).map((item:any)=><article key={item.id} style={{padding:'.7rem',border:`1px solid ${T.border}`,borderRadius:9}}><div style={{fontSize:'.7rem',color:T.textMuted}}>{item.author} · {item.stage_name || 'No stage'} · {item.interview_at ? new Date(item.interview_at).toLocaleString() : new Date(item.created_at).toLocaleString()}{item.interview_type ? ` · ${item.interview_type}` : ''}</div><p style={{whiteSpace:'pre-wrap',margin:'.45rem 0 0',fontSize:'.8rem'}}>{item.note}</p>{item.recommendation && <div style={{fontSize:'.72rem',color:T.textSub,marginTop:'.4rem'}}>Recommendation: {item.recommendation}{item.rating ? ` · Rating ${item.rating}/5` : ''}</div>}</article>)}</div>}
          {tab==='history' && <div style={{display:'grid',gap:'.55rem'}}>{(profile.history || []).map((item:any)=><div key={item.id} style={{padding:'.65rem',borderLeft:`3px solid ${T.primary}`,background:'#f8fafc',fontSize:'.78rem'}}><b>{item.decision}</b> · {item.from_stage_name || 'New'} → {item.to_stage_name || 'Closed'}<div style={{color:T.textMuted,marginTop:'.2rem'}}>{item.changed_by_name || 'Public applicant'} · {new Date(item.created_at).toLocaleString()}</div>{item.explanation && <div style={{marginTop:'.3rem'}}>{item.explanation}</div>}</div>)}</div>}
          {tab==='email' && <div style={{display:'grid',gap:'.75rem'}}>{canEmail&&<form onSubmit={sendEmail}><label style={{fontSize:'.77rem'}}>Subject<input required maxLength={255} style={{...field,marginTop:'.3rem'}} value={emailForm.subject} onChange={e=>setEmailForm({...emailForm,subject:e.target.value})}/></label><label style={{fontSize:'.77rem',display:'block',marginTop:'.6rem'}}>Message<textarea required rows={5} style={{...field,marginTop:'.3rem'}} value={emailForm.body} onChange={e=>setEmailForm({...emailForm,body:e.target.value})}/></label><button className="btn btn-primary btn-sm" disabled={busy} style={{marginTop:'.55rem'}}><Send size={14}/> Send email</button></form>}{(profile.communications || []).map((item:any)=><div key={item.id} style={{borderTop:`1px solid ${T.border}`,paddingTop:'.6rem',fontSize:'.75rem'}}><b>{item.subject}</b> · {item.delivery_status}<span style={{color:T.textMuted}}> · {new Date(item.created_at).toLocaleString()}</span></div>)}</div>}
        </div>
      </>}
    </section></div>}
    {showHire&&selected&&<div style={{...overlay,zIndex:60}} onClick={()=>!busy&&setShowHire(false)}><form onSubmit={completeHire} onClick={e=>e.stopPropagation()} style={{...panel,width:'min(480px,96vw)'}}><div style={{padding:'1rem 1.2rem',borderBottom:`1px solid ${T.border}`}}><h3 style={{margin:0,fontSize:'.95rem'}}>Invite {selected.applicant_name} to Femtech</h3><p style={{margin:'.3rem 0 0',fontSize:'.75rem',color:T.textMuted}}>This creates the staff account and sends an invitation. The application will be marked hired after the invitation succeeds.</p></div><div style={{padding:'1rem 1.2rem',display:'grid',gap:'.7rem'}}><label style={{fontSize:'.76rem'}}>Role *<select required style={field} value={hireForm.role_id} onChange={e=>setHireForm({...hireForm,role_id:e.target.value})}><option value="">Select role</option>{roles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></label><label style={{fontSize:'.76rem'}}>Branch *<select required style={field} value={hireForm.branch_id} onChange={e=>setHireForm({...hireForm,branch_id:e.target.value})}><option value="">Select branch</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label><label style={{fontSize:'.76rem'}}>Department *<select required style={field} value={hireForm.department_id} onChange={e=>setHireForm({...hireForm,department_id:e.target.value})}><option value="">Select department</option>{departments.map(department=><option key={department.id} value={department.id}>{department.name}</option>)}</select></label></div><div style={{padding:'.8rem 1.2rem',borderTop:`1px solid ${T.border}`,display:'flex',justifyContent:'flex-end',gap:'.5rem'}}><button type="button" style={btn} disabled={busy} onClick={()=>setShowHire(false)}>Cancel</button><button className="btn btn-primary btn-sm" disabled={busy}>{busy?'Inviting…':'Create staff invitation'}</button></div></form></div>}
  </div>;
}
