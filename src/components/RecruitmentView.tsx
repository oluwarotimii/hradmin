import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AlertCircle, BriefcaseBusiness, Building2, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, LockKeyhole, MapPin, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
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
    if (result.success && result.result) setOpeningPage(result.result);
    else setError(result.message || 'Could not load job openings');
    setLoading(false);
  }, [canRead, page, search, statusFilter]);

  useEffect(() => { void loadOpenings(); }, [loadOpenings]);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', color: T.text }}>
      <section style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '1.15rem 1.25rem', border: `1px solid ${T.border}`, borderRadius: 14, background: T.surface }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.8rem' }}>
          <span style={{ display: 'grid', placeItems: 'center', width: 42, height: 42, borderRadius: 12, background: T.primaryPale, color: T.primary }}><BriefcaseBusiness size={20} /></span>
          <div>
            <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 750 }}>Internal job openings</h2>
            <p style={{ margin: '.25rem 0 0', color: T.textMuted, fontSize: '.8rem' }}>Manage the roles you are hiring for. Openings stay private until you create a public posting.</p>
          </div>
        </div>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => { setError(''); setShowCreate(true); }}>
            <Plus size={16} /> New internal opening
          </button>
        )}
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

      <section style={{ overflow: 'hidden', border: `1px solid ${T.border}`, borderRadius: 14, background: T.surface }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.8rem', padding: '1rem 1.1rem', borderBottom: `1px solid ${T.border}` }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '.9rem', fontWeight: 750 }}>Openings</h3>
            <p style={{ margin: '.2rem 0 0', color: T.textMuted, fontSize: '.74rem' }}>{pagination?.totalItems ?? 0} internal {pagination?.totalItems === 1 ? 'role' : 'roles'}</p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.55rem' }}>
            <label style={{ position: 'relative', display: 'block' }}>
              <Search size={15} style={{ position: 'absolute', left: '.65rem', top: '50%', transform: 'translateY(-50%)', color: T.textMuted }} />
              <input value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="Search openings" style={{ width: 220, maxWidth: '60vw', padding: '.55rem .7rem .55rem 2rem', border: `1px solid ${T.borderStrong}`, borderRadius: 8, font: 'inherit', fontSize: '.78rem' }} />
            </label>
            <select value={statusFilter} onChange={event => { setPage(1); setStatusFilter(event.target.value); }} aria-label="Filter by opening status" style={{ padding: '.55rem .65rem', border: `1px solid ${T.borderStrong}`, borderRadius: 8, background: T.surface, color: T.textSub, font: 'inherit', fontSize: '.78rem' }}>
              <option value="">All statuses</option>
              {Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <button className="btn btn-outline btn-sm" onClick={() => void loadOpenings()} aria-label="Refresh openings"><RefreshCw size={14} /></button>
          </div>
        </div>

        {loading ? (
          <div style={{ minHeight: 180, display: 'grid', placeItems: 'center', color: T.textMuted, fontSize: '.82rem' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: '.5rem' }}><RefreshCw size={15} className="animate-spin" /> Loading openings…</span></div>
        ) : openings.length === 0 ? (
          <div style={{ minHeight: 230, display: 'grid', placeItems: 'center', padding: '2rem', textAlign: 'center' }}>
            <div>
              <span style={{ display: 'grid', placeItems: 'center', width: 48, height: 48, margin: '0 auto .75rem', borderRadius: 14, background: T.surfaceAlt, color: T.textMuted }}><BriefcaseBusiness size={22} /></span>
              <p style={{ margin: '0 0 .3rem', fontWeight: 700, fontSize: '.88rem' }}>No job openings found</p>
              <p style={{ margin: '0 0 .9rem', color: T.textMuted, fontSize: '.78rem' }}>{search || statusFilter ? 'Try changing your search or status filter.' : 'Create a private opening first. You can publish a separate public job ad later.'}</p>
              {!search && !statusFilter && canCreate && <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(true)}><Plus size={14} /> New internal opening</button>}
            </div>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ minWidth: 900 }}>
              <thead><tr>
                <th className="table-header-cell">Job opening</th>
                <th className="table-header-cell">Department</th>
                <th className="table-header-cell">Location</th>
                <th className="table-header-cell">Headcount</th>
                <th className="table-header-cell">Public ads</th>
                <th className="table-header-cell">Status</th>
                <th className="table-header-cell">Actions</th>
              </tr></thead>
              <tbody>{openings.map(opening => {
                const tone = statusTone[opening.status];
                return <tr key={opening.id} className="table-row">
                  <td className="table-cell">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '.55rem' }}>
                      <BriefcaseBusiness size={15} color={T.primary} />
                      <div><div style={{ fontWeight: 700, color: T.text }}>{opening.title}</div><div style={{ marginTop: '.18rem', color: T.textMuted, fontSize: '.7rem' }}>Created {opening.created_at ? new Date(opening.created_at).toLocaleDateString() : '—'}</div></div>
                    </div>
                  </td>
                  <td className="table-cell">{opening.department_name || 'Unassigned'}</td>
                  <td className="table-cell"><span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}><MapPin size={13} color={T.textMuted} />{opening.location || opening.branch_name || 'Not set'}</span></td>
                  <td className="table-cell"><span style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}><Users size={14} color={T.textMuted} />{opening.headcount}</span></td>
                  <td className="table-cell">
                    {Number(opening.active_postings_count) > 0 ? <span style={{ color: T.primary, fontWeight: 650 }}>{opening.active_postings_count} active</span> : <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.28rem', color: T.textMuted }}><LockKeyhole size={13} /> Private</span>}
                  </td>
                  <td className="table-cell"><span style={{ padding: '.25rem .5rem', borderRadius: 99, background: tone.background, color: tone.color, fontSize: '.7rem', fontWeight: 700 }}>{statusLabel[opening.status]}</span></td>
                  <td className="table-cell"><div style={{display:'flex',gap:'.35rem',alignItems:'center'}}>
                    {canReadApplications && <button className="btn btn-outline btn-sm" onClick={()=>setPipelineOpening(opening)} title="Open candidate pipeline"><Users size={14}/> Pipeline</button>}
                    {opening.latest_active_posting_id && <button className="btn btn-outline btn-sm" onClick={()=>window.open(getPublicJobUrl(opening.latest_active_posting_id!), '_blank', 'noopener,noreferrer')} title="Open public job page">Public link</button>}
                    {opening.latest_active_posting_id && canManagePosting && <button className="btn btn-outline btn-sm" onClick={()=>void closePosting(opening)} title="Close public job ad">Close ad</button>}
                    {canUpdateOpening && opening.status==='open' && <button className="btn btn-outline btn-sm" onClick={()=>void changeOpeningStatus(opening,'on_hold')}>Put on hold</button>}
                    {canUpdateOpening && opening.status==='on_hold' && <button className="btn btn-outline btn-sm" onClick={()=>void changeOpeningStatus(opening,'open')}>Resume</button>}
                    {canPublish && opening.status==='open' && <button className="btn btn-outline btn-sm" onClick={()=>{setPostingOpening(opening);setPostingForm({description:'',closing_date:'',application_deadline:'',show_salary_range:false})}} title="Create public job advertisement"><Plus size={14}/> Publish</button>}
                  </div></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '.7rem 1rem', borderTop: `1px solid ${T.border}`, color: T.textMuted, fontSize: '.75rem' }}>
            <span>Page {pagination.currentPage} of {pagination.totalPages}</span>
            <div style={{ display: 'flex', gap: '.4rem' }}>
              <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(current => Math.max(1, current - 1))} aria-label="Previous page"><ChevronLeft size={15} /></button>
              <button className="btn btn-outline btn-sm" disabled={page >= pagination.totalPages} onClick={() => setPage(current => current + 1)} aria-label="Next page"><ChevronRight size={15} /></button>
            </div>
          </div>
        )}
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

      {pipelineOpening && <RecruitmentPipeline openingId={pipelineOpening.id} openingTitle={pipelineOpening.title} canManage={canManageApplications} canManageStages={canUpdateOpening} canCreateCandidate={canCreateCandidate} canAddNote={canAddInterviewNote} canEmail={canEmailCandidate} canHire={canHireCandidate} onClose={()=>setPipelineOpening(null)}/>}
    </div>
  );
};

export default RecruitmentView;
