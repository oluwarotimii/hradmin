import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, ArrowRight, Check, CheckCircle2, Clock3, Download, FileText, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import {
  addOffboardingQuestion, archiveOffboardingQuestion, completeOffboarding, downloadResignationLetter,
  getOffboardingQuestions, getOffboardingRequests, OffboardingQuestion, ResignationRequest, reviewResignation,
} from '../services/offboardingService';

type QueuePreset = 'all' | 'needs_review' | 'active_offboarding' | 'ready_complete' | 'closed';
type QueueStage = 'all' | ResignationRequest['status'];
type ConfirmAction = { request: ResignationRequest; kind: 'review' | 'approve' | 'reject' | 'complete' } | null;

const statusMeta: Record<string, { label: string; className: string }> = {
  submitted: { label: 'Submitted', className: 'ob-badge-primary' },
  under_review: { label: 'Under review', className: 'ob-badge-info' },
  approved: { label: 'Approved', className: 'ob-badge-success' },
  offboarding: { label: 'Offboarding', className: 'ob-badge-warning' },
  completed: { label: 'Completed', className: 'ob-badge-success' },
  rejected: { label: 'Rejected', className: 'ob-badge-danger' },
  withdrawn: { label: 'Withdrawn', className: 'ob-badge-neutral' },
};

const dateLabel = (value?: string) => {
  if (!value) return 'Not set';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};
const initials = (name?: string) => (name || 'Staff').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'ST';
const fullName = (request: ResignationRequest) => request.full_name || 'Staff member';

export default function OffboardingView() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('offboarding:manage');
  const canManageQuestions = hasPermission('offboarding:questions:manage');
  const [requests, setRequests] = useState<ResignationRequest[]>([]);
  const [questions, setQuestions] = useState<OffboardingQuestion[]>([]);
  const [questionsLoaded, setQuestionsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [tab, setTab] = useState<'queue' | 'questions'>(canManage ? 'queue' : 'questions');
  const [preset, setPreset] = useState<QueuePreset>('all');
  const [stage, setStage] = useState<QueueStage>('all');
  const [branch, setBranch] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hrNotes, setHrNotes] = useState<Record<number, string>>({});
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [questionText, setQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<OffboardingQuestion['response_type']>('long_text');
  const [questionOptions, setQuestionOptions] = useState<string[]>(['', '']);
  const [questionRequired, setQuestionRequired] = useState(true);

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');
    const [questionResult, requestResult] = await Promise.all([
      getOffboardingQuestions(),
      canManage ? getOffboardingRequests() : Promise.resolve(null),
    ]);
    if (questionResult.success) { setQuestions(questionResult.data?.questions || []); setQuestionsLoaded(true); }
    else { setQuestionsLoaded(false); if (canManageQuestions || canManage) setError(questionResult.message || 'Could not load exit questions'); }
    if (requestResult) {
      if (requestResult.success) setRequests(requestResult.data?.requests || []);
      else setError(requestResult.message || 'Could not load HR offboarding cases');
    }
    if (showLoading) setLoading(false);
  }, [canManage, canManageQuestions]);

  useEffect(() => { void load(); }, [load]);

  const selected = requests.find(request => request.id === selectedId) || null;
  const getGates = (request: ResignationRequest) => {
    const required = questions.filter(question => Boolean(question.is_required));
    const savedAnswers = request.offboarding_answers || [];
    const answeredCount = required.filter(question => savedAnswers.some(answer => {
      if (answer.question_id != null ? answer.question_id !== question.id : answer.question_text !== question.question_text) return false;
      const value = String(answer.answer_text || '').trim();
      if (!value || (question.response_type === 'acknowledgement' && value !== 'true')) return false;
      if (question.response_type === 'multiple_choice') { try { return Array.isArray(JSON.parse(value)) && JSON.parse(value).length > 0; } catch { return false; } }
      return true;
    })).length;
    const lastDayPassed = new Date(`${String(request.proposed_last_working_date).slice(0, 10)}T00:00:00`).getTime() <= new Date(new Date().toDateString()).getTime();
    return { requiredCount: required.length, answeredCount, lastDayPassed, ready: questionsLoaded && request.status === 'offboarding' && lastDayPassed && answeredCount === required.length };
  };

  const branchOptions = useMemo(() => [...new Set(requests.map(request => request.branch_name || (request.branch_id ? `Branch ${request.branch_id}` : '')).filter(Boolean))].sort(), [requests]);
  const needsReviewCount = requests.filter(request => ['submitted', 'under_review'].includes(request.status)).length;
  const activeCount = requests.filter(request => request.status === 'offboarding').length;
  const readyCount = requests.filter(request => getGates(request).ready).length;
  const closedCount = requests.filter(request => ['completed', 'rejected'].includes(request.status)).length;
  const visibleRequests = requests.filter(request => {
    const gates = getGates(request);
    const matchesPreset = preset === 'all'
      || (preset === 'needs_review' && ['submitted', 'under_review'].includes(request.status))
      || (preset === 'active_offboarding' && request.status === 'offboarding')
      || (preset === 'ready_complete' && gates.ready)
      || (preset === 'closed' && ['completed', 'rejected'].includes(request.status));
    const requestBranch = request.branch_name || (request.branch_id ? `Branch ${request.branch_id}` : '');
    const haystack = [fullName(request), request.employee_id, request.designation, request.department, requestBranch, request.email].join(' ').toLowerCase();
    return matchesPreset && (stage === 'all' || request.status === stage) && (branch === 'all' || requestBranch === branch) && (!search.trim() || haystack.includes(search.trim().toLowerCase()));
  });

  const updateReview = async (request: ResignationRequest, decision: 'review' | 'approve' | 'reject') => {
    setSaving(true); setError('');
    const response = await reviewResignation(request.id, decision, hrNotes[request.id] ?? request.hr_notes ?? '');
    setSaving(false); setConfirmAction(null);
    if (!response.success) setError(response.message || 'Could not update this request');
    else { setNotice(response.message || 'Request updated.'); await load(false); }
  };

  const finishOffboarding = async (request: ResignationRequest) => {
    setSaving(true); setError('');
    const response = await completeOffboarding(request.id);
    setSaving(false); setConfirmAction(null);
    if (!response.success) setError(response.message || 'Could not complete offboarding');
    else { setNotice(response.message || 'Offboarding completed.'); await load(false); }
  };

  const handleAddQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError('');
    const response = await addOffboardingQuestion({ question_text: questionText.trim(), response_type: questionType, options: ['dropdown','single_choice','multiple_choice'].includes(questionType) ? questionOptions.map(option => option.trim()).filter(Boolean) : undefined, is_required: questionRequired, sort_order: questions.length });
    setSaving(false);
    if (!response.success) setError(response.message || 'Could not add question');
    else { setQuestionText(''); setQuestionOptions(['', '']); setQuestionType('long_text'); setNotice('Exit question added.'); await load(false); }
  };

  const archiveQuestion = async (question: OffboardingQuestion) => {
    setSaving(true); setError('');
    const response = await archiveOffboardingQuestion(question.id);
    setSaving(false);
    if (!response.success) setError(response.message || 'Could not archive question');
    else { setNotice('Exit question archived.'); await load(false); }
  };

  const downloadLetter = async (request: ResignationRequest) => {
    try {
      const blob = await downloadResignationLetter(request.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = request.letter_file_name || 'resignation-letter'; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause: any) { setError(cause?.response?.data?.message || 'Could not download the signed letter'); }
  };

  const status = (value: string) => statusMeta[value] || { label: value, className: 'ob-badge-neutral' };
  const questionTypeLabel = (value: string) => ({ short_text: 'Short text', long_text: 'Long text', yes_no: 'Yes / No', date: 'Date', dropdown: 'Dropdown', single_choice: 'Single choice', multiple_choice: 'Multiple choice', rating: 'Rating (1–5)', acknowledgement: 'Acknowledgement', number: 'Number' }[value] || value);
  const stagePills: { id: QueueStage; label: string }[] = [
    { id: 'all', label: 'All' }, { id: 'submitted', label: 'Submitted' }, { id: 'under_review', label: 'Under review' },
    { id: 'offboarding', label: 'Offboarding' }, { id: 'completed', label: 'Completed' }, { id: 'rejected', label: 'Rejected' },
  ];

  return <main className="ob-shell">
    <style>{`
      .ob-shell{max-width:1380px;margin:0 auto;padding:22px 20px 64px;color:#0f172a;font:13.5px/1.45 Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .ob-shell *{box-sizing:border-box}.ob-top{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px}
      .ob-eyebrow{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:#1e40af;margin-bottom:4px}.ob-title{margin:0;font-size:1.35rem;font-weight:700;letter-spacing:-.02em}.ob-sub{margin:3px 0 0;font-size:.83rem;color:#64748b}
      .ob-tabs{display:inline-flex;align-items:center;gap:4px;background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:3px}.ob-tab{display:inline-flex;align-items:center;gap:7px;border:0;background:transparent;color:#475569;font:inherit;font-size:.8rem;font-weight:600;padding:6px 12px;border-radius:5px;cursor:pointer}.ob-tab:hover{color:#0f172a;background:#f8fafc}.ob-tab.active{background:#eff6ff;color:#1e40af}.ob-perm{font:600 .67rem ui-monospace,SFMono-Regular,Menlo,monospace;padding:1px 6px;border-radius:4px;background:#fff;border:1px solid #e2e8f0;color:#64748b}.ob-tab.active .ob-perm{border-color:#bfdbfe;color:#1e40af}
      .ob-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:18px}.ob-kpi{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer;font:inherit;transition:border-color .12s,background .12s}.ob-kpi:hover{border-color:#cbd5e1;background:#f8fafc}.ob-kpi.active{border-color:#1e40af;background:#eff6ff}.ob-kpi-label{font-size:.74rem;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:.03em}.ob-kpi-value{margin-top:2px;font-size:1.35rem;font-weight:700;letter-spacing:-.02em}.ob-kpi-meta{font-size:.73rem;color:#64748b;text-align:right;max-width:155px}
      .ob-panel{background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}.ob-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px}.ob-stage-pills{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.ob-filter{border:1px solid #e2e8f0;background:#fff;color:#475569;border-radius:999px;padding:4px 11px;font:inherit;font-size:.74rem;font-weight:600;cursor:pointer}.ob-filter:hover{border-color:#cbd5e1;color:#0f172a}.ob-filter.active{background:#0f172a;border-color:#0f172a;color:#fff}.ob-toolbar-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ob-input,.ob-select,.ob-textarea{border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:#0f172a;font:inherit;font-size:.78rem;padding:7px 10px;outline:none}.ob-input:focus,.ob-select:focus,.ob-textarea:focus{border-color:#1e40af;box-shadow:0 0 0 3px rgba(30,64,175,.08)}.ob-input{height:32px;width:210px}.ob-select{height:32px;padding:0 8px;min-width:150px}.ob-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 13px;border:1px solid #e2e8f0;border-radius:6px;background:#fff;color:#475569;font:inherit;font-size:.8rem;font-weight:600;cursor:pointer;white-space:nowrap}.ob-btn:hover:not(:disabled){background:#f8fafc;border-color:#cbd5e1;color:#0f172a}.ob-btn:disabled{opacity:.45;cursor:not-allowed}.ob-btn-sm{height:29px;padding:0 10px;font-size:.75rem}.ob-btn-primary{background:#1e40af;border-color:#1e40af;color:#fff}.ob-btn-primary:hover:not(:disabled){background:#1d4ed8;color:#fff}.ob-btn-success{background:#047857;border-color:#047857;color:#fff}.ob-btn-danger{color:#b91c1c;border-color:#fecaca}.ob-btn-danger:hover:not(:disabled){background:#fef2f2;border-color:#b91c1c;color:#b91c1c}
      .ob-table-wrap{overflow-x:auto} .ob-table{width:100%;border-collapse:collapse;min-width:850px}.ob-table th{text-align:left;padding:10px 14px;font-size:.71rem;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#64748b;background:#f8fafc;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0}.ob-table td{padding:11px 14px;border-bottom:1px solid #e2e8f0;vertical-align:middle;font-size:.81rem}.ob-table tbody tr{transition:background .1s;cursor:pointer}.ob-table tbody tr:hover{background:#f8fafc}.ob-staff{display:flex;align-items:center;gap:10px;min-width:230px}.ob-avatar{width:36px;height:36px;border-radius:7px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;display:grid;place-items:center;font-size:.76rem;font-weight:700;flex:none}.ob-staff-name{font-size:.84rem;font-weight:650;color:#0f172a}.ob-staff-sub{font-size:.72rem;color:#64748b;max-width:290px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ob-badge{display:inline-flex;align-items:center;padding:2px 8px;border:1px solid transparent;border-radius:999px;white-space:nowrap;font-size:.7rem;font-weight:600}.ob-badge-primary{background:#eff6ff;color:#1e40af;border-color:#bfdbfe}.ob-badge-info{background:#f0f9ff;color:#0369a1;border-color:#bae6fd}.ob-badge-success{background:#ecfdf5;color:#047857;border-color:#a7f3d0}.ob-badge-warning{background:#fffbeb;color:#b45309;border-color:#fde68a}.ob-badge-danger{background:#fef2f2;color:#b91c1c;border-color:#fecaca}.ob-badge-neutral{background:#f8fafc;color:#475569;border-color:#e2e8f0}.ob-empty{padding:48px 20px;text-align:center;color:#64748b;font-size:.82rem}
      .ob-question-layout{display:grid;grid-template-columns:minmax(280px,.85fr) minmax(0,1.35fr);gap:14px}.ob-question-card{padding:18px}.ob-question-card h2{margin:0;font-size:.95rem}.ob-question-card p{margin:4px 0 14px;color:#64748b;font-size:.78rem}.ob-label{display:block;margin-bottom:5px;color:#64748b;font-size:.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em}.ob-textarea{display:block;width:100%;resize:vertical;min-height:76px}.ob-q-list{display:grid;gap:8px}.ob-q-item{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;border:1px solid #e2e8f0;border-radius:8px;padding:12px 13px;background:#fff}.ob-q-item strong{font-size:.84rem}.ob-q-item-meta{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:5px}.ob-alert{padding:10px 13px;border-radius:8px;margin-bottom:12px;font-size:.8rem}.ob-alert-error{color:#991b1b;background:#fef2f2;border:1px solid #fecaca}.ob-alert-success{color:#047857;background:#ecfdf5;border:1px solid #a7f3d0}
      .ob-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.42);z-index:80;display:flex;justify-content:flex-end}.ob-drawer{width:min(700px,100%);height:100%;background:#fff;border-left:1px solid #e2e8f0;display:flex;flex-direction:column;overflow:hidden;box-shadow:-12px 0 30px rgba(15,23,42,.08)}.ob-drawer-head{padding:16px 20px;border-bottom:1px solid #e2e8f0;display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.ob-drawer-scroll{flex:1;overflow-y:auto;padding:18px 20px;display:grid;align-content:start;gap:15px}.ob-drawer-foot{padding:12px 20px;border-top:1px solid #e2e8f0;background:#f8fafc;display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap}.ob-stepper{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.ob-step{padding:9px 10px;border:1px solid #e2e8f0;border-radius:7px;background:#f8fafc}.ob-step.done{background:#ecfdf5;border-color:#a7f3d0}.ob-step.current{background:#eff6ff;border-color:#bfdbfe}.ob-step.rejected{background:#fef2f2;border-color:#fecaca}.ob-step small{display:block;color:#64748b;font-size:.66rem}.ob-step strong{display:block;margin-top:3px;font-size:.76rem}.ob-box{border:1px solid #e2e8f0;border-radius:8px;padding:13px;background:#f8fafc}.ob-box-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;font-weight:700;font-size:.82rem}.ob-gate-list{display:grid;gap:8px;margin-bottom:12px}.ob-gate{display:flex;align-items:center;justify-content:space-between;gap:10px;border:1px solid #e2e8f0;border-radius:7px;padding:10px 11px;background:#fff}.ob-answer{border-top:1px solid #e2e8f0;padding:9px 0}.ob-answer:first-child{border-top:0}.ob-confirm-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:95;display:grid;place-items:center;padding:16px}.ob-confirm{width:min(450px,100%);background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 20px 45px rgba(15,23,42,.2)}.ob-confirm-head,.ob-confirm-body,.ob-confirm-foot{padding:14px 18px}.ob-confirm-head{border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:center}.ob-confirm-body{font-size:.83rem;color:#475569}.ob-confirm-foot{display:flex;justify-content:flex-end;gap:8px;background:#f8fafc;border-top:1px solid #e2e8f0}
      @media(max-width:980px){.ob-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.ob-question-layout{grid-template-columns:1fr}}
      @media(max-width:640px){.ob-shell{padding:16px 12px 44px}.ob-kpis{grid-template-columns:1fr}.ob-kpi-meta{text-align:left}.ob-toolbar{align-items:stretch}.ob-toolbar-right{width:100%}.ob-input{width:100%;flex:1}.ob-select{flex:1}.ob-stepper{grid-template-columns:repeat(2,1fr)}.ob-drawer-head,.ob-drawer-scroll,.ob-drawer-foot{padding-left:14px;padding-right:14px}}
    `}</style>

    <header className="ob-top">
      <div><div className="ob-eyebrow">People · Exit Management</div><h1 className="ob-title">Resignation &amp; Offboarding</h1><p className="ob-sub">Triage resignation requests, track offboarding readiness gates, and manage exit questionnaire prompts.</p></div>
      <nav className="ob-tabs" role="tablist" aria-label="Offboarding sections">
        {canManage && <button type="button" role="tab" aria-selected={tab === 'queue'} className={`ob-tab${tab === 'queue' ? ' active' : ''}`} onClick={() => setTab('queue')}><span>Resignation Queue</span><code className="ob-perm">offboarding:manage</code></button>}
        {canManageQuestions && <button type="button" role="tab" aria-selected={tab === 'questions'} className={`ob-tab${tab === 'questions' ? ' active' : ''}`} onClick={() => setTab('questions')}><span>Exit Questionnaire Setup</span><code className="ob-perm">offboarding:questions:manage</code></button>}
      </nav>
    </header>

    {error && <div role="alert" className="ob-alert ob-alert-error">{error}<button type="button" aria-label="Dismiss" onClick={() => setError('')} style={{ float: 'right', border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit' }}><X size={14}/></button></div>}
    {notice && <div role="status" className="ob-alert ob-alert-success">{notice}<button type="button" aria-label="Dismiss" onClick={() => setNotice('')} style={{ float: 'right', border: 0, background: 'transparent', cursor: 'pointer', color: 'inherit' }}><X size={14}/></button></div>}

    {!canManage && !canManageQuestions ? <section className="ob-panel ob-empty"><ShieldCheck size={24}/><p>You don’t have permission to manage resignation cases or exit questions.</p></section> : loading ? <section className="ob-panel ob-empty"><RefreshCw size={18} className="animate-spin"/> Loading offboarding workspace…</section> : <>
      {tab === 'queue' && canManage && <>
        <section className="ob-kpis" aria-label="Offboarding queue summary">
          {([
            { id: 'needs_review' as const, label: 'Needs Review', count: needsReviewCount, meta: 'Submitted & under review', color: '#0f172a' },
            { id: 'active_offboarding' as const, label: 'Active Offboarding', count: activeCount, meta: 'In exit transition', color: '#0f172a' },
            { id: 'ready_complete' as const, label: 'Ready to Complete', count: readyCount, meta: 'Last day passed & answers complete', color: '#047857' },
            { id: 'closed' as const, label: 'Completed / Closed', count: closedCount, meta: 'Completed or rejected', color: '#0f172a' },
          ]).map(item => <button type="button" key={item.id} className={`ob-kpi${preset === item.id ? ' active' : ''}`} onClick={() => setPreset(current => current === item.id ? 'all' : item.id)}>
            <span><span className="ob-kpi-label">{item.label}</span><span className="ob-kpi-value" style={{ display: 'block', color: item.color }}>{item.count}</span></span><span className="ob-kpi-meta">{item.meta}</span>
          </button>)}
        </section>
        <section className="ob-panel">
          <div className="ob-toolbar">
            <div className="ob-stage-pills" role="group" aria-label="Filter by case status">{stagePills.map(item => <button type="button" key={item.id} className={`ob-filter${stage === item.id ? ' active' : ''}`} onClick={() => { setStage(item.id); setPreset('all'); }}>{item.label}</button>)}</div>
            <div className="ob-toolbar-right">
              <label style={{ position: 'relative', display: 'block' }}><Search size={14} style={{ position: 'absolute', left: 9, top: 9, color: '#64748b' }}/><input className="ob-input" style={{ paddingLeft: 29 }} type="search" aria-label="Search resignation cases" placeholder="Search staff, role, branch…" value={search} onChange={event => setSearch(event.target.value)}/></label>
              <select className="ob-select" aria-label="Filter by branch" value={branch} onChange={event => setBranch(event.target.value)}><option value="all">All branches</option>{branchOptions.map(value => <option key={value} value={value}>{value}</option>)}</select>
              <button type="button" className="ob-btn ob-btn-sm" disabled={loading} onClick={() => void load()}><RefreshCw size={13}/> Refresh Queue</button>
            </div>
          </div>
          {visibleRequests.length === 0 ? <div className="ob-empty">{requests.length ? 'No resignation or offboarding cases match the active filters.' : 'No resignation requests have been submitted yet.'}</div> : <div className="ob-table-wrap"><table className="ob-table"><thead><tr><th>Staff Member</th><th>Submitted</th><th>Proposed Last Day</th><th>Exit Questionnaire</th><th>Status</th><th>Action</th></tr></thead><tbody>
            {visibleRequests.map(request => {
              const gates = getGates(request); const meta = status(request.status);
              const countdown = request.status === 'completed' ? 'Closed' : gates.lastDayPassed ? 'Last day reached' : `In ${Math.max(0, Math.ceil((new Date(`${String(request.proposed_last_working_date).slice(0, 10)}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000))} days`;
              const action = ['submitted', 'under_review'].includes(request.status) ? 'Review case' : request.status === 'offboarding' ? 'Manage offboarding' : 'View record';
              return <tr key={request.id} onClick={() => setSelectedId(request.id)}>
                <td><div className="ob-staff"><span className="ob-avatar">{initials(fullName(request))}</span><span style={{ minWidth: 0 }}><span className="ob-staff-name" style={{ display: 'block' }}>{fullName(request)}</span><span className="ob-staff-sub">{request.designation || 'No designation'} · {request.department || 'Unassigned'} · {request.branch_name || (request.branch_id ? `Branch ${request.branch_id}` : 'No branch')}</span></span></div></td>
                <td style={{ whiteSpace: 'nowrap', color: '#475569' }}>{dateLabel(request.employee_submitted_at)}</td>
                <td><strong style={{ display: 'block', fontVariantNumeric: 'tabular-nums' }}>{dateLabel(request.proposed_last_working_date)}</strong><span className={`ob-badge ${gates.lastDayPassed ? 'ob-badge-success' : 'ob-badge-warning'}`} style={{ marginTop: 4 }}>{countdown}</span></td>
                <td>{['submitted', 'under_review'].includes(request.status) ? <span className="ob-badge ob-badge-neutral">Unlocks on approval</span> : <span className={`ob-badge ${gates.answeredCount === gates.requiredCount ? 'ob-badge-success' : 'ob-badge-warning'}`}>{gates.answeredCount}/{gates.requiredCount} required answered</span>}</td>
                <td><span className={`ob-badge ${meta.className}`}>{meta.label}</span></td>
                <td><button type="button" className={`ob-btn ob-btn-sm${gates.ready ? ' ob-btn-success' : ''}`} onClick={event => { event.stopPropagation(); setSelectedId(request.id); }}>{action}<ArrowRight size={13}/></button></td>
              </tr>;
            })}
          </tbody></table></div>}
        </section>
      </>}

      {tab === 'questions' && canManageQuestions && <section className="ob-question-layout">
        <form className="ob-panel ob-question-card" onSubmit={handleAddQuestion}>
          <h2>Add Exit Question</h2><p>Questions appear for employees after HR approves their resignation into Offboarding.</p>
          <label className="ob-label" htmlFor="ob-question-prompt">Question prompt *</label><textarea id="ob-question-prompt" className="ob-textarea" rows={3} maxLength={1000} value={questionText} onChange={event => setQuestionText(event.target.value)} placeholder="e.g. Confirm all company devices and branch keys have been returned." required/>
          <label className="ob-label" htmlFor="ob-question-type" style={{ marginTop: 12 }}>Answer type</label><select id="ob-question-type" className="ob-select" style={{ width: '100%' }} value={questionType} onChange={event => setQuestionType(event.target.value as OffboardingQuestion['response_type'])}><option value="short_text">Short text</option><option value="long_text">Long text</option><option value="yes_no">Yes / No</option><option value="date">Date</option><option value="dropdown">Dropdown (select menu)</option><option value="single_choice">Single choice (radio options)</option><option value="multiple_choice">Multiple choice (checkbox options)</option><option value="rating">Rating (1–5)</option><option value="acknowledgement">Acknowledgement</option><option value="number">Number</option></select>
          {['dropdown','single_choice','multiple_choice'].includes(questionType) && <fieldset style={{ border: 0, padding: 0, margin: '12px 0 0' }}><legend className="ob-label">Answer options * <span style={{ textTransform: 'none', fontWeight: 400 }}>(add 2–30 choices)</span></legend><div style={{ display: 'grid', gap: 7 }}>{questionOptions.map((option, index) => <div key={index} style={{ display: 'flex', gap: 6 }}><input className="ob-input" style={{ width: '100%' }} aria-label={`Option ${index + 1}`} maxLength={200} placeholder={`Option ${index + 1}`} value={option} onChange={event => setQuestionOptions(current => current.map((item, itemIndex) => itemIndex === index ? event.target.value : item))}/><button type="button" className="ob-btn ob-btn-sm" aria-label={`Remove option ${index + 1}`} disabled={questionOptions.length <= 2} onClick={() => setQuestionOptions(current => current.filter((_, itemIndex) => itemIndex !== index))}><X size={13}/></button></div>)}</div><button type="button" className="ob-btn ob-btn-sm" style={{ marginTop: 7 }} disabled={questionOptions.length >= 30} onClick={() => setQuestionOptions(current => [...current, ''])}><Plus size={13}/> Add option</button></fieldset>}
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '14px 0 16px', fontSize: '.8rem', fontWeight: 600, cursor: 'pointer' }}><input type="checkbox" checked={questionRequired} onChange={event => setQuestionRequired(event.target.checked)}/> Required to complete offboarding</label>
          <button type="submit" className="ob-btn ob-btn-primary" style={{ width: '100%' }} disabled={saving || !questionText.trim()}>{saving ? <RefreshCw size={14} className="animate-spin"/> : <Plus size={14}/>} Add Question</button>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', fontSize: '.74rem', color: '#64748b' }}>Existing questions can’t be edited in place. Archive a question and create a revised prompt.</div>
        </form>
        <section className="ob-panel ob-question-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}><div><h2>Active Exit Questions ({questions.length})</h2><p style={{ marginBottom: 0 }}>Required questions gate offboarding completion.</p></div><button type="button" className="ob-btn ob-btn-sm" disabled={loading} onClick={() => void load(false)}><RefreshCw size={13}/> Refresh</button></div>
          {questions.length === 0 ? <div className="ob-empty">No active exit questions configured.</div> : <div className="ob-q-list">{questions.map((question, index) => <article key={question.id} className="ob-q-item"><div><div className="ob-q-item-meta"><span className="ob-badge ob-badge-neutral">#{index + 1}</span><span className="ob-badge ob-badge-info">{questionTypeLabel(question.response_type)}</span><span className={`ob-badge ${Boolean(question.is_required) ? 'ob-badge-warning' : 'ob-badge-neutral'}`}>{Boolean(question.is_required) ? 'Required' : 'Optional'}</span></div><strong>{question.question_text}</strong>{['dropdown','single_choice','multiple_choice'].includes(question.response_type) && <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 8 }}>{(question.options || []).map(option => <span key={option} className="ob-badge ob-badge-neutral">{option}</span>)}</div>}</div><button type="button" className="ob-btn ob-btn-sm ob-btn-danger" disabled={saving} title="Archive question" onClick={() => void archiveQuestion(question)}><Archive size={13}/> Archive</button></article>)}</div>}
        </section>
      </section>}
    </>}

    {selected && <div className="ob-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedId(null); }}><section className="ob-drawer" role="dialog" aria-modal="true" aria-labelledby="ob-case-title">
      <header className="ob-drawer-head"><div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}><span className="ob-avatar" style={{ width: 42, height: 42, fontSize: '.88rem' }}>{initials(fullName(selected))}</span><div style={{ minWidth: 0 }}><div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}><h2 id="ob-case-title" style={{ margin: 0, fontSize: '1.05rem' }}>{fullName(selected)}</h2><span className={`ob-badge ${status(selected.status).className}`}>{status(selected.status).label}</span></div><div style={{ marginTop: 3, color: '#475569', fontSize: '.77rem' }}>{selected.employee_id || 'No employee ID'} · {selected.designation || 'No designation'} · {selected.department || 'Unassigned'}</div><div style={{ color: '#64748b', fontSize: '.74rem' }}>{selected.email}</div></div></div><button type="button" className="ob-btn" aria-label="Close case" onClick={() => setSelectedId(null)}><X size={15}/></button></header>
      <div className="ob-drawer-scroll">
        <div className="ob-stepper">{(['submitted', 'under_review', 'offboarding', 'completed'] as const).map((step, index) => { const flow = ['submitted', 'under_review', 'offboarding', 'completed']; const currentIndex = flow.indexOf(selected.status); const isDone = currentIndex > index || selected.status === 'completed'; const current = currentIndex === index; return <div key={step} className={`ob-step${isDone ? ' done' : current ? ' current' : ''}`}><small>{isDone ? 'Complete' : `Step ${index + 1}`}</small><strong>{status(step).label}</strong></div>; })}{selected.status === 'rejected' && <div className="ob-step rejected"><small>Closed</small><strong>Rejected</strong></div>}</div>
        <section className="ob-box"><div className="ob-box-title"><span>Resignation details</span><span className={`ob-badge ${getGates(selected).lastDayPassed ? 'ob-badge-success' : 'ob-badge-warning'}`}>Last day {getGates(selected).lastDayPassed ? 'reached' : `in ${Math.max(0, Math.ceil((new Date(`${String(selected.proposed_last_working_date).slice(0, 10)}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86400000))} days`}</span></div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', color: '#475569', fontSize: '.77rem', marginBottom: 10 }}><span>Submitted <b>{dateLabel(selected.employee_submitted_at)}</b></span><span>Proposed last day <b>{dateLabel(selected.proposed_last_working_date)}</b></span></div>
          {selected.reason_for_leaving && <p style={{ margin: '0 0 10px', color: '#475569', fontSize: '.78rem' }}><b>Reason:</b> {selected.reason_for_leaving}</p>}
          <div className="ob-label">Resignation letter text</div><div style={{ whiteSpace: 'pre-wrap', padding: 12, border: '1px solid #e2e8f0', borderRadius: 7, background: '#fff', color: '#475569', fontSize: '.79rem' }}>{selected.letter_text || 'No letter text provided.'}</div>
          {selected.letter_file_name && <button type="button" className="ob-btn ob-btn-sm" style={{ marginTop: 10 }} onClick={() => void downloadLetter(selected)}><Download size={13}/> Download signed letter</button>}
        </section>

        {['submitted', 'under_review'].includes(selected.status) && <section className="ob-box"><div className="ob-box-title">HR review notes</div><textarea className="ob-textarea" rows={3} value={hrNotes[selected.id] ?? selected.hr_notes ?? ''} onChange={event => setHrNotes(current => ({ ...current, [selected.id]: event.target.value }))} placeholder="Record review comments, handover instructions, or rejection reason…"/><p style={{ margin: '6px 0 0', color: '#64748b', fontSize: '.72rem' }}>Notes are saved when you start review, approve, or reject this request.</p></section>}
        {selected.hr_notes && !['submitted', 'under_review'].includes(selected.status) && <section className="ob-box"><div className="ob-box-title">HR note</div><div style={{ whiteSpace: 'pre-wrap', color: '#475569', fontSize: '.79rem' }}>{selected.hr_notes}</div></section>}

        {['offboarding', 'completed'].includes(selected.status) && <section className="ob-box">
          <div className="ob-box-title"><span>Offboarding Readiness &amp; Completion Gates</span><span className={`ob-badge ${selected.status === 'completed' || getGates(selected).ready ? 'ob-badge-success' : 'ob-badge-warning'}`}>{selected.status === 'completed' ? 'Completed' : getGates(selected).ready ? 'Eligible to complete' : 'Gates pending'}</span></div>
          <div className="ob-gate-list"><div className="ob-gate"><div><b style={{ display: 'block', fontSize: '.79rem' }}>Gate 1: Proposed last working date passed</b><span style={{ color: '#64748b', fontSize: '.73rem' }}>Target date: {dateLabel(selected.proposed_last_working_date)}</span></div><span className={`ob-badge ${getGates(selected).lastDayPassed ? 'ob-badge-success' : 'ob-badge-warning'}`}>{getGates(selected).lastDayPassed ? 'Passed' : 'Pending'}</span></div>
            <div className="ob-gate"><div><b style={{ display: 'block', fontSize: '.79rem' }}>Gate 2: Required exit questionnaire answers</b><span style={{ color: '#64748b', fontSize: '.73rem' }}>{getGates(selected).answeredCount} of {getGates(selected).requiredCount} required answers saved</span></div><span className={`ob-badge ${getGates(selected).answeredCount === getGates(selected).requiredCount ? 'ob-badge-success' : 'ob-badge-warning'}`}>{getGates(selected).answeredCount === getGates(selected).requiredCount ? 'Complete' : `${getGates(selected).requiredCount - getGates(selected).answeredCount} missing`}</span></div></div>
          <div style={{ border: '1px solid #e2e8f0', borderRadius: 7, padding: '10px 12px', background: '#fff' }}><div className="ob-label">Saved Exit Questionnaire Responses</div>{questions.length === 0 ? <span style={{ color: '#64748b', fontSize: '.76rem' }}>No active questions are configured.</span> : questions.map(question => { const answer = selected.offboarding_answers?.find(item => item.question_id != null ? item.question_id === question.id : item.question_text === question.question_text); let displayAnswer = answer?.answer_text || ''; if (question.response_type === 'multiple_choice' && displayAnswer) { try { displayAnswer = JSON.parse(displayAnswer).join(', '); } catch { /* retain original answer for review */ } } if (question.response_type === 'acknowledgement') displayAnswer = displayAnswer === 'true' ? 'Acknowledged' : displayAnswer === 'false' ? 'Not acknowledged' : ''; return <div className="ob-answer" key={question.id}><b style={{ fontSize: '.77rem' }}>{question.question_text}{Boolean(question.is_required) && <span style={{ color: '#b91c1c' }}> *Required</span>}</b><div style={{ marginTop: 3, color: displayAnswer ? '#475569' : '#b45309', fontSize: '.78rem', whiteSpace: 'pre-wrap' }}>{displayAnswer || 'Awaiting employee response'}</div></div>; })}</div>
          {selected.status === 'offboarding' && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: '.74rem', color: '#64748b' }}>{getGates(selected).ready ? 'Both completion gates are satisfied.' : 'Completion is locked until the last day passes and required answers are saved.'}</span><button type="button" className="ob-btn ob-btn-success ob-btn-sm" disabled={!getGates(selected).ready || saving} onClick={() => setConfirmAction({ request: selected, kind: 'complete' })}><CheckCircle2 size={14}/> Complete offboarding &amp; deactivate account</button></div>}
          {selected.status === 'completed' && <div style={{ color: '#047857', fontWeight: 600, fontSize: '.78rem' }}>Offboarding was finalized and staff access was deactivated.</div>}
        </section>}
      </div>
      {['submitted', 'under_review'].includes(selected.status) && <footer className="ob-drawer-foot">{selected.status === 'submitted' && <button type="button" className="ob-btn ob-btn-sm" disabled={saving} onClick={() => setConfirmAction({ request: selected, kind: 'review' })}>Start Review</button>}<button type="button" className="ob-btn ob-btn-primary ob-btn-sm" disabled={saving} onClick={() => setConfirmAction({ request: selected, kind: 'approve' })}>Approve &amp; Start Offboarding</button><button type="button" className="ob-btn ob-btn-danger ob-btn-sm" disabled={saving} onClick={() => setConfirmAction({ request: selected, kind: 'reject' })}>Reject Request</button></footer>}
    </section></div>}

    {confirmAction && <div className="ob-confirm-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setConfirmAction(null); }}><section className="ob-confirm" role="dialog" aria-modal="true" aria-labelledby="ob-confirm-title"><header className="ob-confirm-head"><h2 id="ob-confirm-title" style={{ margin: 0, fontSize: '.95rem' }}>{confirmAction.kind === 'complete' ? 'Complete offboarding?' : confirmAction.kind === 'approve' ? 'Approve resignation?' : confirmAction.kind === 'reject' ? 'Reject resignation?' : 'Start case review?'}</h2><button className="ob-btn" type="button" disabled={saving} aria-label="Close" onClick={() => setConfirmAction(null)}><X size={14}/></button></header><div className="ob-confirm-body">{confirmAction.kind === 'complete' ? <>This will finalize <b>{fullName(confirmAction.request)}</b>’s offboarding and deactivate the staff and user accounts.</> : confirmAction.kind === 'approve' ? <>Approving <b>{fullName(confirmAction.request)}</b> moves the case to Offboarding and opens the exit questionnaire.</> : confirmAction.kind === 'reject' ? <>Reject the resignation request from <b>{fullName(confirmAction.request)}</b>? The HR note will be recorded with the decision.</> : <>Move <b>{fullName(confirmAction.request)}</b>’s resignation request into review.</>}</div><footer className="ob-confirm-foot"><button className="ob-btn ob-btn-sm" type="button" disabled={saving} onClick={() => setConfirmAction(null)}>Cancel</button><button className={`ob-btn ob-btn-sm ${confirmAction.kind === 'reject' ? 'ob-btn-danger' : 'ob-btn-primary'}`} type="button" disabled={saving} onClick={() => confirmAction.kind === 'complete' ? void finishOffboarding(confirmAction.request) : void updateReview(confirmAction.request, confirmAction.kind)}>{saving ? <RefreshCw size={13} className="animate-spin"/> : null}{confirmAction.kind === 'review' ? 'Start review' : confirmAction.kind === 'approve' ? 'Approve & continue' : confirmAction.kind === 'reject' ? 'Reject request' : 'Complete offboarding'}</button></footer></section></div>}
  </main>;
}
