import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, BriefcaseBusiness, Building2, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Copy, ExternalLink, LockKeyhole, MapPin, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { getAllDepartments, Department } from '../services/departmentManagementService';
import { CreateJobOpeningInput, getJobOpenings, JobOpening, JobOpeningPage, createJobOpening } from '../services/recruitmentService';
import { T } from '../theme';
import RecruitmentPipeline from './RecruitmentPipeline';
import { closePublicPosting, createPublicPosting, getPublicJobUrl, updateJobOpeningStatus } from '../services/recruitmentService';

const statusLabel: Record<JobOpening['status'], string> = {
  draft: 'Draft',
  pending_approval: 'Pending approval',
  open: 'Open',
  on_hold: 'On hold',
  filled: 'Filled',
  cancelled: 'Cancelled',
  archived: 'Archived',
};

const statusTone: Record<JobOpening['status'], { color: string; background: string }> = {
  draft: { color: '#475569', background: '#f1f5f9' },
  pending_approval: { color: '#92400e', background: '#fef3c7' },
  open: { color: '#047857', background: '#d1fae5' },
  on_hold: { color: '#92400e', background: '#fef3c7' },
  filled: { color: '#1d4ed8', background: '#dbeafe' },
  cancelled: { color: '#b91c1c', background: '#fee2e2' },
  archived: { color: '#475569', background: '#e2e8f0' },
};

const emptyForm: CreateJobOpeningInput = {
  title: '',
  description: '',
  department_id: null,
  location: '',
  employment_type: 'full_time',
  experience_level: undefined,
  headcount: 1,
  target_start_date: '',
  status: 'open',
};

const RecruitmentView = () => {
  const { hasPermission } = useAuth();
  const canRead = hasPermission('job_opening:read');
  const canCreate = hasPermission('job_opening:create');
  const canReadApplications = hasPermission('job_application:read');
  const canManageApplications = hasPermission('job_application:update');
  const canUpdateOpening = hasPermission('job_opening:update');
  const canCreateCandidate = hasPermission('job_application:create');
  const canAddInterviewNote = hasPermission('job_application:comment');
  const canEmailCandidate = hasPermission('job_application:email');
  const canHireCandidate = hasPermission('staff:create') && hasPermission('job_application:update');
  const canPublish = hasPermission('job_posting:create');
  const canManagePosting = hasPermission('job_posting:update');
  const [openingPage, setOpeningPage] = useState<JobOpeningPage | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<CreateJobOpeningInput>(emptyForm);
  const [pipelineOpening, setPipelineOpening] = useState<JobOpening | null>(null);
  const [pipelineStats, setPipelineStats] = useState({ applicants: 0, lateStage: 0, hired: 0 });
  const [postingOpening, setPostingOpening] = useState<JobOpening | null>(null);
  const [postingForm, setPostingForm] = useState({ description: '', closing_date: '', application_deadline: '', show_salary_range: false });

  const loadOpenings = useCallback(async () => {
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const result = await getJobOpenings({ page, limit: 20, status: statusFilter || undefined, search: search || undefined });
    if (result.success && result.result) {
      setOpeningPage(result.result);
      setPipelineOpening(current => current && result.result!.openings.some(opening => opening.id === current.id)
        ? result.result!.openings.find(opening => opening.id === current.id) || current
        : result.result!.openings[0] || null);
    }
    else setError(result.message || 'Could not load job openings');
    setLoading(false);
  }, [canRead, page, search, statusFilter]);

  useEffect(() => { void loadOpenings(); }, [loadOpenings]);

  useEffect(() => {
    setPipelineStats({ applicants: 0, lateStage: 0, hired: 0 });
  }, [pipelineOpening?.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 400);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!canCreate) return;
    void getAllDepartments().then(result => {
      if (result.success && result.departments) setDepartments(result.departments);
    });
  }, [canCreate]);

  const saveOpening = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    const result = await createJobOpening({
      ...form,
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location?.trim() || undefined,
      department_id: form.department_id || null,
      target_start_date: form.target_start_date || null,
      headcount: Number(form.headcount),
    });
    if (!result.success) {
      setError(result.message || 'Could not save this opening');
      setSaving(false);
      return;
    }
    setNotice(`Internal opening “${result.opening?.title || form.title}” created. No public job posting was created.`);
    setForm(emptyForm);
    setShowCreate(false);
    setPage(1);
    await loadOpenings();
    setSaving(false);
  };

  const savePublicPosting = async (event: FormEvent) => {
    event.preventDefault();
    if (!postingOpening) return;
    setSaving(true); setError('');
    const result = await createPublicPosting({
      job_opening_id: postingOpening.id,
      title: postingOpening.title,
      description: postingForm.description.trim(),
      department_id: postingOpening.department_id,
      location: postingOpening.location,
      salary_range_min: postingOpening.salary_range_min,
      salary_range_max: postingOpening.salary_range_max,
      employment_type: postingOpening.employment_type,
      experience_level: postingOpening.experience_level,
      closing_date: postingForm.closing_date,
      application_deadline: postingForm.application_deadline,
      show_salary_range: postingForm.show_salary_range,
      start_date: postingOpening.target_start_date,
    });
    const posting: any = result.data?.jobPosting;
    if (!result.success || !posting?.id) {
      setError(result.message || 'Could not publish this job ad');
    } else {
      const url = getPublicJobUrl(posting.id);
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      setNotice(`Public job link created: ${url}`);
      setPostingOpening(null);
      setPostingForm({ description:'',closing_date:'',application_deadline:'',show_salary_range:false });
      await loadOpenings();
    }
    setSaving(false);
  };

  const closePosting = async (opening: JobOpening) => {
    if (!opening.latest_active_posting_id || !window.confirm(`Close the public ad for “${opening.title}”? Existing applications will remain in the pipeline.`)) return;
    const result = await closePublicPosting(opening.latest_active_posting_id);
    if (!result.success) setError(result.message || 'Could not close the public ad');
    else { setNotice(`Public ad for “${opening.title}” closed. Existing applications remain available.`); await loadOpenings(); }
  };

  const changeOpeningStatus = async (opening: JobOpening, status: JobOpening['status']) => {
    const result = await updateJobOpeningStatus(opening.id,status);
    if (!result.success) setError(result.message || 'Could not update opening status');
    else { setNotice(`Opening “${opening.title}” is now ${statusLabel[status].toLowerCase()}.`); await loadOpenings(); }
  };

  if (!canRead) {
    return (
      <div style={{ padding: '2rem', border: `1px solid ${T.border}`, borderRadius: 14, background: T.surface, textAlign: 'center' }}>
        <LockKeyhole size={28} color={T.textMuted} />
        <h2 style={{ margin: '.75rem 0 .35rem', color: T.text, fontSize: '1rem' }}>Recruitment access required</h2>
        <p style={{ margin: 0, color: T.textMuted, fontSize: '.85rem' }}>Ask an administrator to grant you the job opening read permission.</p>
      </div>
    );
  }

  const openings = openingPage?.openings || [];
  const pagination = openingPage?.pagination;

  const visibleOpenings = openings;
  const activeOpeningsCount = openings.filter(opening => opening.status === 'open').length;
  const publicAdsCount = openings.reduce((sum, opening) => sum + (Number(opening.active_postings_count) || 0), 0);

  return (
    <div className="recruitment-shell" style={{ display: 'flex', flexDirection: 'column', gap: '1rem', color: T.text }}>
      <style>{`
        .recruitment-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
        .recruitment-workspace{display:grid;grid-template-columns:minmax(255px,310px) minmax(0,1fr);gap:14px;align-items:start}
        .recruitment-opening-list{display:flex;flex-direction:column;gap:8px;padding:10px;max-height:680px;overflow:auto}
        .recruitment-opening-card{width:100%;text-align:left;cursor:pointer;transition:border-color .12s,background .12s}
        .recruitment-opening-card:hover{border-color:${T.borderStrong}!important;background:${T.surfaceAlt}!important}
        .recruitment-opening-card.selected{border-color:${T.primary}!important;background:${T.primaryPale}!important;box-shadow:inset 3px 0 0 ${T.primary}}
        .recruitment-right{display:flex;flex-direction:column;gap:12px;min-width:0}
        @media(max-width:1000px){.recruitment-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.recruitment-workspace{grid-template-columns:1fr}.recruitment-opening-list{max-height:340px}}
        @media(max-width:520px){.recruitment-kpis{grid-template-columns:1fr}.recruitment-shell{gap:.75rem!important}}
      `}</style>
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 2 }}>
        <div><div style={{ color: T.primary, fontSize: '.68rem', fontWeight: 750, letterSpacing: '.08em', textTransform: 'uppercase', marginBottom: 4 }}>People · Recruitment</div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-.02em', color: T.text }}>Recruitment &amp; Hiring Pipeline</h1>
          <p style={{ margin: '4px 0 0', color: T.textMuted, fontSize: '.82rem' }}>Manage job openings, review applicant pipelines, record stage decisions, and log interview notes.</p>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={async () => {
            const careersUrl = `${window.location.origin}/careers`;
            try { await navigator.clipboard.writeText(careersUrl); setNotice('Public careers portal link copied.'); }
            catch { setNotice(`Public careers portal: ${careersUrl}`); }
          }}><Copy size={14}/> Copy Public Careers Link</button>
          {canCreate && <button className="btn btn-primary" onClick={() => { setError(''); setShowCreate(true); }}><Plus size={15} /> New Opening</button>}
        </div>
      </header>

      <section className="recruitment-kpis" aria-label="Recruitment overview">
        {[
          { label: 'Active openings', value: activeOpeningsCount, detail: 'In current results', icon: BriefcaseBusiness, tone: T.primary },
          { label: 'Public job ads', value: publicAdsCount, detail: 'In current results', icon: ExternalLink, tone: '#0369a1' },
          { label: 'Applicants · selected role', value: pipelineStats.applicants, detail: pipelineOpening?.title || 'Select an opening', icon: Users, tone: T.primary },
          { label: 'Hired · selected role', value: pipelineStats.hired, detail: `${pipelineStats.lateStage} in interview or offer`, icon: CheckCircle2, tone: T.success },
        ].map(item => { const Icon = item.icon; return <article key={item.label} style={{ display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,padding:'12px 15px',background:T.surface,border:`1px solid ${T.border}`,borderRadius:9,minWidth:0 }}>
          <div style={{minWidth:0}}><div style={{fontSize:'.68rem',fontWeight:650,color:T.textMuted,textTransform:'uppercase',letterSpacing:'.035em'}}>{item.label}</div><div style={{fontSize:'1.3rem',fontWeight:750,color:item.tone,fontVariantNumeric:'tabular-nums',lineHeight:1.35}}>{item.value}</div><div title={item.detail} style={{fontSize:'.69rem',color:T.textMuted,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{item.detail}</div></div>
          <span style={{width:34,height:34,display:'grid',placeItems:'center',borderRadius:9,background:T.surfaceAlt,color:item.tone,flex:'none'}}><Icon size={17}/></span>
        </article>; })}
      </section>

      {notice && (
        <div role="status" style={{ display: 'flex', alignItems: 'center', gap: '.55rem', padding: '.75rem .9rem', border: `1px solid ${T.successBorder}`, borderRadius: 10, color: '#065f46', background: T.successPale, fontSize: '.82rem' }}>
          <CheckCircle2 size={16} /> <span style={{ flex: 1 }}>{notice}</span>
          <button onClick={() => setNotice('')} aria-label="Dismiss notification" style={{ border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer' }}><X size={15} /></button>
        </div>
      )}

      {error && (
        <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '.55rem', padding: '.75rem .9rem', border: `1px solid ${T.dangerBorder}`, borderRadius: 10, color: '#991b1b', background: T.dangerPale, fontSize: '.82rem' }}>
          <AlertCircle size={16} /> <span style={{ flex: 1 }}>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss error" style={{ border: 0, background: 'transparent', color: 'inherit', cursor: 'pointer' }}><X size={15} /></button>
        </div>
      )}

      <section className="recruitment-workspace">
        <aside style={{ overflow:'hidden',border:`1px solid ${T.border}`,borderRadius:10,background:T.surface }}>
          <div style={{padding:'13px 14px',borderBottom:`1px solid ${T.border}`,display:'grid',gap:9}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}><h2 style={{margin:0,fontSize:'.88rem',fontWeight:700}}>Job openings</h2><span style={{padding:'2px 8px',borderRadius:99,background:T.surfaceAlt,border:`1px solid ${T.border}`,fontSize:'.7rem',fontVariantNumeric:'tabular-nums'}}>{visibleOpenings.length}</span></div>
            <label style={{position:'relative'}}><Search size={14} style={{position:'absolute',left:10,top:'50%',transform:'translateY(-50%)',color:T.textMuted}}/><input value={searchInput} onChange={event=>setSearchInput(event.target.value)} placeholder="Search role or department…" aria-label="Search job openings" style={{width:'100%',height:35,padding:'0 10px 0 30px',border:`1px solid ${T.borderStrong}`,borderRadius:7,font:'inherit',fontSize:'.76rem'}}/></label>
            <select value={statusFilter} onChange={event=>{setPage(1);setStatusFilter(event.target.value)}} aria-label="Filter by opening status" style={{height:34,padding:'0 8px',border:`1px solid ${T.borderStrong}`,borderRadius:7,background:T.surface,color:T.textSub,font:'inherit',fontSize:'.74rem'}}><option value="">All opening statuses</option>{Object.entries(statusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
          </div>
          {loading ? <div style={{padding:32,textAlign:'center',color:T.textMuted,fontSize:'.78rem'}}><RefreshCw size={15} className="animate-spin"/> Loading openings…</div> : visibleOpenings.length===0 ? <div style={{padding:'34px 16px',textAlign:'center',color:T.textMuted,fontSize:'.76rem'}}>{openings.length?'No openings match these filters.':'No openings yet. Create one to start hiring.'}{!openings.length&&canCreate&&<div style={{marginTop:12}}><button className="btn btn-primary btn-sm" onClick={()=>setShowCreate(true)}><Plus size={14}/> New opening</button></div>}</div> : <div className="recruitment-opening-list">
            {visibleOpenings.map(opening=>{const tone=statusTone[opening.status];const selected=pipelineOpening?.id===opening.id;return <button type="button" key={opening.id} onClick={()=>{setPipelineOpening(opening);setPipelineStats({applicants:0,lateStage:0,hired:0})}} className={`recruitment-opening-card${selected?' selected':''}`} style={{padding:'11px 12px',border:`1px solid ${T.border}`,borderRadius:8,background:T.surface,color:T.text}}>
              <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:7}}><strong style={{fontSize:'.8rem',lineHeight:1.35}}>{opening.title}</strong><span style={{flex:'none',padding:'2px 7px',borderRadius:99,background:tone.background,color:tone.color,fontSize:'.64rem',fontWeight:700}}>{statusLabel[opening.status]}</span></div>
              <div style={{marginTop:4,color:T.textMuted,fontSize:'.7rem'}}>{opening.department_name||'Unassigned department'} · {opening.location||opening.branch_name||'Location not set'}</div>
              <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:9,paddingTop:8,borderTop:`1px solid ${T.border}`,fontSize:'.68rem',color:T.textSub}}><span style={{display:'inline-flex',alignItems:'center',gap:4}}>{Number(opening.active_postings_count)>0?<ExternalLink size={12}/>:<LockKeyhole size={12}/>} {Number(opening.active_postings_count)>0?'Active public ad':'No active public ad'}</span><span>{opening.headcount} position{opening.headcount===1?'':'s'}</span></div>
            </button>})}
          </div>}
          {pagination&&pagination.totalPages>1&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 11px',borderTop:`1px solid ${T.border}`,color:T.textMuted,fontSize:'.7rem'}}><span>Page {pagination.currentPage} of {pagination.totalPages}</span><div style={{display:'flex',gap:5}}><button className="btn btn-outline btn-sm" disabled={page<=1} onClick={()=>setPage(current=>Math.max(1,current-1))} aria-label="Previous page"><ChevronLeft size={14}/></button><button className="btn btn-outline btn-sm" disabled={page>=pagination.totalPages} onClick={()=>setPage(current=>current+1)} aria-label="Next page"><ChevronRight size={14}/></button></div></div>}
        </aside>

        <main className="recruitment-right">
          {!pipelineOpening ? <section style={{minHeight:300,display:'grid',placeItems:'center',padding:24,textAlign:'center',background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,color:T.textMuted}}>{loading?<span><RefreshCw size={16} className="animate-spin"/> Loading recruitment workspace…</span>:<span>Select or create an opening to view its candidate pipeline.</span>}</section> : <>
            <section style={{padding:'15px 17px',background:T.surface,border:`1px solid ${T.border}`,borderRadius:10}}>
              <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:14,flexWrap:'wrap'}}><div style={{minWidth:0}}><div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap'}}><h2 style={{margin:0,fontSize:'1.05rem',fontWeight:700,letterSpacing:'-.015em'}}>{pipelineOpening.title}</h2><span style={{padding:'3px 8px',borderRadius:99,background:statusTone[pipelineOpening.status].background,color:statusTone[pipelineOpening.status].color,fontSize:'.68rem',fontWeight:700}}>{statusLabel[pipelineOpening.status]}</span></div><div style={{display:'flex',gap:'7px 12px',flexWrap:'wrap',marginTop:8,fontSize:'.73rem',color:T.textSub}}><span><Building2 size={13} style={{verticalAlign:'-2px',marginRight:4}}/>{pipelineOpening.department_name||'Unassigned'}</span><span><MapPin size={13} style={{verticalAlign:'-2px',marginRight:4}}/>{pipelineOpening.location||pipelineOpening.branch_name||'Location not set'}</span><span>{pipelineOpening.employment_type.replace('_',' ')}</span><span>{pipelineOpening.headcount} opening position{pipelineOpening.headcount===1?'':'s'}</span>{pipelineOpening.target_start_date&&<span><CalendarDays size={13} style={{verticalAlign:'-2px',marginRight:4}}/>Target {new Date(pipelineOpening.target_start_date).toLocaleDateString()}</span>}</div></div>
                <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}}>
                  {canUpdateOpening&&<select aria-label="Opening status" value={pipelineOpening.status} onChange={event=>void changeOpeningStatus(pipelineOpening,event.target.value as JobOpening['status'])} style={{height:32,padding:'0 8px',border:`1px solid ${T.border}`,borderRadius:6,background:T.surface,font:'inherit',fontSize:'.72rem'}}>{Object.entries(statusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>}
                  {pipelineOpening.latest_active_posting_id&&<button className="btn btn-outline btn-sm" onClick={()=>window.open(getPublicJobUrl(pipelineOpening.latest_active_posting_id!), '_blank','noopener,noreferrer')}><ExternalLink size={13}/> View public ad</button>}
                  {pipelineOpening.latest_active_posting_id&&canManagePosting&&<button className="btn btn-outline btn-sm" onClick={()=>void closePosting(pipelineOpening)}>Close ad</button>}
                  {!pipelineOpening.latest_active_posting_id&&canPublish&&pipelineOpening.status==='open'&&<button className="btn btn-outline btn-sm" onClick={()=>{setPostingOpening(pipelineOpening);setPostingForm({description:'',closing_date:'',application_deadline:'',show_salary_range:false})}}><Plus size={13}/> Publish ad</button>}
                </div>
              </div>
              {pipelineOpening.description&&<p style={{margin:'11px 0 0',paddingTop:10,borderTop:`1px solid ${T.border}`,fontSize:'.78rem',lineHeight:1.5,color:T.textSub,whiteSpace:'pre-line'}}>{pipelineOpening.description}</p>}
              {pipelineOpening.latest_active_posting_id&&<div style={{marginTop:10,padding:'8px 10px',display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',background:T.surfaceAlt,border:`1px solid ${T.border}`,borderRadius:7,fontSize:'.72rem'}}><span style={{color:T.primary,wordBreak:'break-all'}}>{getPublicJobUrl(pipelineOpening.latest_active_posting_id)}</span><button type="button" className="btn btn-outline btn-sm" onClick={()=>void navigator.clipboard?.writeText(getPublicJobUrl(pipelineOpening.latest_active_posting_id!)).catch(()=>setNotice('Copy the public URL directly from this row.'))}>Copy link</button></div>}
            </section>
            {canReadApplications ? <RecruitmentPipeline key={pipelineOpening.id} embedded openingId={pipelineOpening.id} openingTitle={pipelineOpening.title} canManage={canManageApplications} canManageStages={canUpdateOpening} canCreateCandidate={canCreateCandidate} canAddNote={canAddInterviewNote} canEmail={canEmailCandidate} canHire={canHireCandidate} onClose={()=>setPipelineOpening(null)} onStats={setPipelineStats}/> : <section style={{padding:22,textAlign:'center',background:T.surface,border:`1px solid ${T.border}`,borderRadius:10,color:T.textMuted,fontSize:'.8rem'}}>You can view openings, but do not have permission to view applicant records.</section>}
          </>}
        </main>
      </section>

      {showCreate && (
        <div className="modal-overlay" onClick={() => !saving && setShowCreate(false)}>
          <div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="create-internal-opening-title" onClick={event => event.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '.7rem' }}>
                <span style={{ display: 'grid', placeItems: 'center', width: 38, height: 38, borderRadius: 10, background: T.primaryPale, color: T.primary }}><BriefcaseBusiness size={18} /></span>
                <div><h3 id="create-internal-opening-title" className="modal-title">Create internal job opening</h3><p className="text-sm text-muted">This creates a private hiring role, not a public job ad.</p></div>
              </div>
              <button className="btn btn-ghost btn-icon" disabled={saving} onClick={() => setShowCreate(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <form onSubmit={saveOpening}>
              <div className="modal-content" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '.85rem' }}>
                <label className="form-group" style={{ gridColumn: '1 / -1' }}><span className="form-label">Job title *</span><input className="form-input" required maxLength={255} value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} placeholder="e.g. Customer Support Officer" /></label>
                <label className="form-group"><span className="form-label">Department</span><span style={{ position: 'relative', display: 'block' }}><Building2 size={14} style={{ position: 'absolute', left: '.65rem', top: '50%', transform: 'translateY(-50%)', color: T.textMuted }} /><select className="form-input" style={{ paddingLeft: '2rem' }} value={form.department_id || ''} onChange={event => setForm(current => ({ ...current, department_id: event.target.value ? Number(event.target.value) : null }))}><option value="">Select department</option>{departments.map(department => <option key={department.id} value={department.id}>{department.name}</option>)}</select></span></label>
                <label className="form-group"><span className="form-label">Work location</span><span style={{ position: 'relative', display: 'block' }}><MapPin size={14} style={{ position: 'absolute', left: '.65rem', top: '50%', transform: 'translateY(-50%)', color: T.textMuted }} /><input className="form-input" style={{ paddingLeft: '2rem' }} value={form.location || ''} onChange={event => setForm(current => ({ ...current, location: event.target.value }))} placeholder="Branch or remote" /></span></label>
                <label className="form-group"><span className="form-label">Employment type</span><select className="form-input" value={form.employment_type} onChange={event => setForm(current => ({ ...current, employment_type: event.target.value as CreateJobOpeningInput['employment_type'] }))}><option value="full_time">Full time</option><option value="part_time">Part time</option><option value="contract">Contract</option><option value="internship">Internship</option><option value="temporary">Temporary</option></select></label>
                <label className="form-group"><span className="form-label">People to hire</span><input className="form-input" type="number" min={1} max={1000} required value={form.headcount} onChange={event => setForm(current => ({ ...current, headcount: Number(event.target.value) }))} /></label>
                <label className="form-group"><span className="form-label">Target start date</span><span style={{ position: 'relative', display: 'block' }}><CalendarDays size={14} style={{ position: 'absolute', left: '.65rem', top: '50%', transform: 'translateY(-50%)', color: T.textMuted }} /><input className="form-input" style={{ paddingLeft: '2rem' }} type="date" value={form.target_start_date || ''} onChange={event => setForm(current => ({ ...current, target_start_date: event.target.value }))} /></span></label>
                <label className="form-group"><span className="form-label">Internal status</span><select className="form-input" value={form.status} onChange={event => setForm(current => ({ ...current, status: event.target.value as CreateJobOpeningInput['status'] }))}><option value="open">Open for recruiting</option><option value="draft">Draft</option></select></label>
                <label className="form-group" style={{ gridColumn: '1 / -1' }}><span className="form-label">Internal role details *</span><textarea className="form-input" required rows={5} maxLength={10000} value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} placeholder="Describe the role, responsibilities, requirements, and any internal context." style={{ resize: 'vertical' }} /></label>
                <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'flex-start', gap: '.5rem', padding: '.65rem .75rem', border: `1px solid ${T.primaryBorder}`, borderRadius: 9, background: T.primaryPale, color: T.primary, fontSize: '.75rem' }}><LockKeyhole size={15} style={{ flex: 'none', marginTop: 1 }} /><span>This opening is internal and private. Creating it does not publish a public link or accept public applications.</span></div>
              </div>
              <div className="modal-footer"><button type="button" className="btn btn-outline" disabled={saving} onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving ? <><RefreshCw size={15} className="animate-spin" /> Saving…</> : <><Plus size={15} /> Create private opening</>}</button></div>
            </form>
          </div>
        </div>
      )}

      {postingOpening && <div className="modal-overlay" onClick={()=>!saving&&setPostingOpening(null)}><div className="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="posting-title" onClick={event=>event.stopPropagation()}>
        <div className="modal-header"><div><h3 id="posting-title" className="modal-title">Create public job ad</h3><p className="text-sm text-muted">Write a candidate-facing description. Internal notes are not copied into the public ad.</p></div><button className="btn btn-ghost btn-icon" disabled={saving} onClick={()=>setPostingOpening(null)} aria-label="Close"><X size={18}/></button></div>
        <form onSubmit={savePublicPosting}><div className="modal-content" style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'.8rem'}}>
          <label className="form-group" style={{gridColumn:'1 / -1'}}><span className="form-label">Candidate-facing role description *</span><textarea className="form-input" required rows={7} maxLength={20000} value={postingForm.description} onChange={e=>setPostingForm({...postingForm,description:e.target.value})}/></label>
          <label className="form-group"><span className="form-label">Application deadline *</span><input className="form-input" type="date" required min={new Date().toISOString().slice(0,10)} value={postingForm.application_deadline} onChange={e=>setPostingForm({...postingForm,application_deadline:e.target.value,closing_date:postingForm.closing_date||e.target.value})}/></label>
          <label className="form-group"><span className="form-label">Close posting on *</span><input className="form-input" type="date" required min={postingForm.application_deadline||new Date().toISOString().slice(0,10)} value={postingForm.closing_date} onChange={e=>setPostingForm({...postingForm,closing_date:e.target.value})}/></label>
          <label className="form-group" style={{gridColumn:'1 / -1',display:'flex',alignItems:'center',gap:'.5rem'}}><input type="checkbox" checked={postingForm.show_salary_range} onChange={e=>setPostingForm({...postingForm,show_salary_range:e.target.checked})}/><span className="form-label" style={{margin:0}}>Show the opening’s salary range on the public job page</span></label>
          <div style={{gridColumn:'1 / -1',padding:'.65rem',borderRadius:8,background:T.primaryPale,color:T.primary,fontSize:'.76rem'}}>The link is public and will appear as <b>{window.location.origin}/careers/[posting ID]</b>. Candidate applications are added to this opening’s pipeline. Salary stays private unless you check the box above.</div>
        </div><div className="modal-footer"><button type="button" className="btn btn-outline" disabled={saving} onClick={()=>setPostingOpening(null)}>Cancel</button><button type="submit" className="btn btn-primary" disabled={saving}>{saving?'Publishing…':'Publish job ad and copy link'}</button></div></form>
      </div></div>}

    </div>
  );
};

export default RecruitmentView;
