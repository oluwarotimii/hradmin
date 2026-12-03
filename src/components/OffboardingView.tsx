import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, Download, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAuth } from '../AuthContext';
import {
  addOffboardingQuestion, archiveOffboardingQuestion, completeOffboarding, downloadResignationLetter,
  getOffboardingQuestions, getOffboardingRequests, OffboardingQuestion,
  ResignationRequest, reviewResignation,
} from '../services/offboardingService';

const statusLabel: Record<string, string> = {
  submitted: 'Submitted to HR', under_review: 'Under review', rejected: 'Not approved', withdrawn: 'Withdrawn',
  offboarding: 'Offboarding in progress', completed: 'Completed',
};
const displayDate = (value?: string) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not set';

export default function OffboardingView() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('offboarding:manage');
  const canManageQuestions = hasPermission('offboarding:questions:manage');
  const [requests, setRequests] = useState<ResignationRequest[]>([]);
  const [questions, setQuestions] = useState<OffboardingQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hrNotes, setHrNotes] = useState<Record<number, string>>({});
  const [questionText, setQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<OffboardingQuestion['response_type']>('long_text');
  const [questionRequired, setQuestionRequired] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const allQuestions = canManageQuestions ? await getOffboardingQuestions() : null;
    if (allQuestions?.success) setQuestions(allQuestions.data?.questions || []);
    if (canManage) {
      const hr = await getOffboardingRequests();
      if (hr.success) setRequests(hr.data?.requests || []);
      else setError(hr.message || 'Could not load HR offboarding cases');
    }
    setLoading(false);
  }, [canManage, canManageQuestions]);

  useEffect(() => { void load(); }, [load]);

  const handleReview = async (request: ResignationRequest, decision: 'review' | 'approve' | 'reject') => {
    setSaving(true); setError('');
    const response = await reviewResignation(request.id, decision, hrNotes[request.id] || '');
    setSaving(false);
    if (!response.success) setError(response.message || 'Could not update request');
    else { setNotice(response.message || 'Request updated.'); await load(); }
  };

  const handleComplete = async (request: ResignationRequest) => {
    setSaving(true); setError('');
    const response = await completeOffboarding(request.id);
    setSaving(false);
    if (!response.success) setError(response.message || 'Could not complete offboarding');
    else { setNotice(response.message || 'Offboarding completed.'); await load(); }
  };

  const handleAddQuestion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true); setError('');
    const response = await addOffboardingQuestion({ question_text: questionText, response_type: questionType, is_required: questionRequired, sort_order: questions.length });
    setSaving(false);
    if (!response.success) setError(response.message || 'Could not add question');
    else { setQuestionText(''); setNotice('Offboarding question added.'); await load(); }
  };

  const archiveQuestion = async (question: OffboardingQuestion) => {
    setSaving(true); const response = await archiveOffboardingQuestion(question.id); setSaving(false);
    if (!response.success) setError(response.message || 'Could not archive question');
    else { setNotice('Question archived.'); await load(); }
  };

  const handleLetterDownload = async (request: ResignationRequest) => {
    try {
      const blob = await downloadResignationLetter(request.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = request.letter_file_name || 'resignation-letter'; anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause: any) { setError(cause?.response?.data?.message || 'Could not download resignation letter'); }
  };

  return <div style={{ padding: '1.5rem', display: 'grid', gap: '1.25rem' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', flexWrap: 'wrap' }}>
      <div><div style={{ fontSize: 11, letterSpacing: '.08em', fontWeight: 750, color: '#1e40af' }}>PEOPLE · STAFF EXIT</div><h1 style={{ margin: '.25rem 0', fontSize: 25 }}>Resignation &amp; offboarding</h1><p style={{ margin: 0, color: '#64748b', fontSize: 13 }}>Review employee submissions, manage exit questions, and complete offboarding.</p></div>
      <button type="button" className="btn btn-outline" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className="mr-2" />Refresh</button>
    </header>
    {error && <div role="alert" className="p-3 rounded-lg" style={{ background: '#fef2f2', color: '#991b1b' }}>{error}</div>}
    {notice && <div role="status" className="p-3 rounded-lg" style={{ background: '#ecfdf5', color: '#166534' }}>{notice}</div>}
    {!canManage && !canManageQuestions && <section className="card p-6 text-muted">You do not have permission to review resignation cases or manage offboarding questions.</section>}
    {loading ? <div className="card p-6 text-muted">Loading HR offboarding queue…</div> : <>
      {canManage && <section className="card p-5" style={{ display: 'grid', gap: 13 }}>
        <div><h2 style={{ margin: 0, fontSize: 17 }}>HR resignation queue</h2><p style={{ margin: '3px 0 0', color: '#64748b', fontSize: 12 }}>Review requests, track employee answers, and complete offboarding after the last working day.</p></div>
        {requests.length === 0 ? <p style={{ color: '#64748b', margin: 0 }}>No resignation requests yet.</p> : requests.map(request => <article key={request.id} style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 15, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><div><strong>{request.full_name}</strong><div style={{ color: '#64748b', fontSize: 12 }}>{request.employee_id || 'No employee ID'} · {request.department || 'Unassigned'} · {request.designation || 'No designation'}</div></div><span style={{ fontSize: 12, fontWeight: 700, color: '#1e40af' }}>{statusLabel[request.status] || request.status}</span></div>
          <div style={{ fontSize: 12, color: '#475569' }}>Submitted {displayDate(request.employee_submitted_at)} · Proposed last day {displayDate(request.proposed_last_working_date)}</div>
          <details><summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 650 }}>Read resignation letter</summary><p style={{ whiteSpace: 'pre-wrap', color: '#475569', fontSize: 13 }}>{request.letter_text}</p></details>
          {request.letter_file_name && <button type="button" className="btn btn-outline" style={{ justifySelf: 'start' }} onClick={() => void handleLetterDownload(request)}><Download size={14} className="mr-2" />Download attached letter</button>}
          {request.hr_notes && <div style={{ fontSize: 12, color: '#475569' }}><b>HR note:</b> {request.hr_notes}</div>}
          {!!request.offboarding_answers?.length && <details><summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 650 }}>Employee offboarding answers ({request.offboarding_answers.length})</summary><div style={{ display: 'grid', gap: 8, marginTop: 9 }}>{request.offboarding_answers.map((answer, index) => <div key={`${request.id}-answer-${index}`} style={{ background: '#f8fafc', borderRadius: 8, padding: 10, fontSize: 13 }}><b>{answer.question_text}</b><div style={{ marginTop: 4, whiteSpace: 'pre-wrap', color: '#475569' }}>{answer.answer_text || '—'}</div></div>)}</div></details>}
          {['submitted', 'under_review'].includes(request.status) && <><textarea className="input w-full" rows={2} value={hrNotes[request.id] ?? request.hr_notes ?? ''} onChange={event => setHrNotes(current => ({ ...current, [request.id]: event.target.value }))} placeholder="HR note to record with your decision" /><div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {request.status === 'submitted' && <button type="button" className="btn btn-outline" disabled={saving} onClick={() => void handleReview(request, 'review')}>Start review</button>}
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleReview(request, 'approve')}>Approve &amp; start offboarding</button><button type="button" className="btn btn-outline" style={{ color: '#b91c1c' }} disabled={saving} onClick={() => void handleReview(request, 'reject')}>Reject</button>
          </div></>}
          {request.status === 'offboarding' && <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} disabled={saving} onClick={() => void handleComplete(request)}><Check size={15} className="mr-2" />Complete offboarding</button>}
        </article>)}
      </section>}

      {canManageQuestions && <section className="card p-5" style={{ display: 'grid', gap: 13 }}>
        <div><h2 style={{ margin: 0, fontSize: 17 }}>Exit questionnaire setup</h2><p style={{ margin: '3px 0 0', color: '#64748b', fontSize: 12 }}>Add the questions employees should answer after a resignation is approved.</p></div>
        <form onSubmit={handleAddQuestion} style={{ display: 'grid', gap: 10 }}><input required className="input w-full" value={questionText} onChange={event => setQuestionText(event.target.value)} placeholder="Question text" /><div style={{ display: 'flex', gap: 9, flexWrap: 'wrap', alignItems: 'center' }}><select className="input" value={questionType} onChange={event => setQuestionType(event.target.value as OffboardingQuestion['response_type'])}><option value="long_text">Long answer</option><option value="short_text">Short answer</option><option value="yes_no">Yes / No</option><option value="date">Date</option></select><label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={questionRequired} onChange={event => setQuestionRequired(event.target.checked)} />Required</label><button type="submit" className="btn btn-primary" disabled={saving}><Plus size={14} className="mr-2" />Add question</button></div></form>
        {questions.length === 0 ? <div style={{ color: '#64748b', fontSize: 13 }}>No questions configured yet. Add them when the final exit questions are ready.</div> : questions.map(question => <div key={question.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderTop: '1px solid #e2e8f0', paddingTop: 9, fontSize: 13 }}><span>{question.question_text} <small style={{ color: '#64748b' }}>({question.response_type}{Boolean(question.is_required) ? ', required' : ''})</small></span><button type="button" className="btn btn-outline btn-sm" disabled={saving} title="Archive question" onClick={() => void archiveQuestion(question)}><Trash2 size={14} /></button></div>)}
      </section>}
    </>}
  </div>;
}
