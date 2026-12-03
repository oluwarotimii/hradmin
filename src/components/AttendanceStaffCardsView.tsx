import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Download, FileSpreadsheet, RefreshCw, Search, X } from 'lucide-react';
import { getAllAttendanceRecords, AttendanceRecord, updateAttendanceRecord, createManualAttendance } from '../services/attendanceService';
import { getAllStaff } from '../services/staffManagementService';
import { getAllBranches, Branch } from '../services/branchManagementService';
import { useAuth } from '../AuthContext';

type Staff = { id: number; userId: number; name: string; department?: string; branchId?: number; employeeId?: string };
type SelectedDay = { staff: Staff; date: string; record?: AttendanceRecord };
type DateRange = { start: string; end: string };

const statusNames: Record<string, string> = {
  present: 'Present', late: 'Late', absent: 'Absent', leave: 'On leave', half_day: 'Half day',
  off: 'Off day', weekend: 'Weekend', holiday: 'Holiday', holiday_working: 'Worked holiday',
  excused: 'Excused duty', early_departure: 'Early departure', none: 'No record',
};
const statusCodes: Record<string, string> = {
  present: 'Present', late: 'Late', absent: 'Absent', leave: 'Leave', half_day: 'Half day',
  off: 'Off', weekend: 'Weekend', holiday: 'Holiday', holiday_working: 'Worked',
  excused: 'Excused', early_departure: 'Early', none: '—',
};
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const normalizeDate = (value: string) => String(value).slice(0, 10);
const normalizeStatus = (value: unknown) => String(value || 'none').toLowerCase().replaceAll('-', '_').replaceAll(' ', '_');
const formatDate = (value: string, options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) =>
  new Date(`${value}T12:00:00`).toLocaleDateString(undefined, options);
const monthRange = (offset: number): DateRange => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { start: localDateKey(start), end: localDateKey(end) };
};
const csvValue = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`;

export default function AttendanceStaffCardsView({ onOpenDetailed }: { onOpenDetailed?: () => void }) {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission('attendance:manage');
  const [staff, setStaff] = useState<Staff[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [branch, setBranch] = useState('all');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<SelectedDay | null>(null);
  const [editingDay, setEditingDay] = useState<SelectedDay | null>(null);
  const [editStatus, setEditStatus] = useState('present');
  const [overrideReason, setOverrideReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRange, setExportRange] = useState<DateRange>(() => monthRange(0));
  const [exporting, setExporting] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDate, setBulkDate] = useState<string>(() => localDateKey(new Date()));
  const [bulkStaffIds, setBulkStaffIds] = useState<number[]>([]);
  const [bulkStatus, setBulkStatus] = useState('present');
  const [bulkCheckIn, setBulkCheckIn] = useState('');
  const [bulkCheckOut, setBulkCheckOut] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [bulkOverrideReason, setBulkOverrideReason] = useState('');
  const [bulkRecords, setBulkRecords] = useState<AttendanceRecord[]>([]);
  const [bulkPreviewed, setBulkPreviewed] = useState(false);
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + monthOffset + 1, 0);
  const monthStartKey = localDateKey(monthStart);
  const monthEndKey = localDateKey(monthEnd);
  const todayKey = localDateKey(today);
  const fetchCurrentMonth = monthStart <= today;
  const recentStart = new Date(today);
  recentStart.setDate(today.getDate() - 4);
  const recentRange = { start: localDateKey(recentStart), end: localDateKey(today) };

  const loadRecordsForRange = useCallback(async (range: DateRange) => {
    const first = await getAllAttendanceRecords(1, 1000, undefined, range.start, range.end);
    if (!first.success) throw new Error(first.message || 'Could not load attendance records');
    const result = [...(first.records || [])];
    const pagination = first.pagination as any;
    const pages = Number(pagination?.total_pages ?? pagination?.totalPages ?? 1);
    for (let page = 2; page <= pages; page += 1) {
      const next = await getAllAttendanceRecords(page, 1000, undefined, range.start, range.end);
      if (!next.success) throw new Error(next.message || 'Could not load attendance records');
      result.push(...(next.records || []));
    }
    return result;
  }, []);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const [staffResponse, branchResponse] = await Promise.all([getAllStaff(1, 1000, { status: 'active' }), getAllBranches()]);
      if (!staffResponse.success || !staffResponse.staff) throw new Error(staffResponse.message || 'Could not load staff');
      const staffRows = [...staffResponse.staff];
      const totalStaffPages = Number(staffResponse.pagination?.totalPages || 1);
      for (let page = 2; page <= totalStaffPages; page += 1) {
        const next = await getAllStaff(page, 1000, { status: 'active' });
        if (!next.success) throw new Error(next.message || 'Could not load active staff');
        staffRows.push(...(next.staff || []));
      }
      const activeStaff = staffRows.filter((person: any) => {
        const status = String(person.status || 'active').toLowerCase();
        const userStatus = String(person.user_status || person.userStatus || 'active').toLowerCase();
        return status === 'active' && userStatus === 'active';
      }).map((person: any): Staff => {
        const first = person.firstName || person.first_name || '';
        const last = person.lastName || person.last_name || '';
        const middle = person.middleName || person.middle_name || '';
        return {
          id: Number(person.id),
          userId: Number(person.user_id || person.userId || person.id),
          name: person.full_name || [first, middle, last].filter(Boolean).join(' ') || person.name || 'Unknown',
          department: person.department,
          branchId: Number(person.branch_id || person.branchId) || undefined,
          employeeId: person.employee_id || person.employeeId,
        };
      });
      setStaff(activeStaff);
      setBranches(branchResponse.branches || []);

      const ranges = fetchCurrentMonth
        ? [{ start: monthStartKey, end: monthEndKey < todayKey ? monthEndKey : todayKey }, recentRange]
        : [recentRange];
      const rangeResults = await Promise.all(ranges.map(loadRecordsForRange));
      const unique = new Map<string, AttendanceRecord>();
      rangeResults.flat().forEach(record => unique.set(`${record.user_id}:${normalizeDate(record.date)}`, record));
      setRecords([...unique.values()]);
    } catch (cause: any) {
      setError(cause?.message || 'Could not load attendance');
    } finally {
      setBusy(false);
    }
  }, [fetchCurrentMonth, monthStartKey, monthEndKey, todayKey, recentRange.start, recentRange.end, loadRecordsForRange]);

  useEffect(() => { void load(); }, [load]);

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    records.forEach(record => map.set(`${record.user_id}:${normalizeDate(record.date)}`, record));
    return map;
  }, [records]);
  const filtered = staff.filter(person =>
    (branch === 'all' || String(person.branchId) === branch) &&
    (!query || `${person.name} ${person.department || ''} ${person.employeeId || ''}`.toLowerCase().includes(query.toLowerCase()))
  );
  const recentDates = Array.from({ length: 5 }, (_, index) => {
    const date = new Date(today);
    date.setDate(date.getDate() - 4 + index);
    return date;
  });
  const monthDates = Array.from({ length: monthEnd.getDate() }, (_, index) => new Date(monthStart.getFullYear(), monthStart.getMonth(), index + 1));
  const statusFor = (person: Staff, date: Date) => normalizeStatus(recordMap.get(`${person.userId}:${localDateKey(date)}`)?.status);
  const openDay = (person: Staff, date: Date) => {
    setSelectedDay({ staff: person, date: localDateKey(date), record: recordMap.get(`${person.userId}:${localDateKey(date)}`) });
  };

  const beginEdit = (day: SelectedDay) => {
    setEditStatus(day.record ? normalizeStatus(day.record.status) : 'present');
    setOverrideReason('');
    setEditingDay(day);
    setSelectedDay(null);
  };

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit || !editingDay) return;
    const form = new FormData(event.currentTarget);
    const checkIn = String(form.get('checkIn') || '');
    const checkOut = String(form.get('checkOut') || '');
    const notes = String(form.get('notes') || '');
    setSaving(true);
    setError('');
    try {
      const response = editingDay.record
        ? await updateAttendanceRecord(editingDay.record.id, {
          status: editStatus,
          check_in_time: checkIn ? `${checkIn}:00` : undefined,
          check_out_time: checkOut ? `${checkOut}:00` : undefined,
          notes,
          override_non_working_day: Boolean(overrideReason.trim()),
          override_reason: overrideReason.trim() || undefined,
        })
        : await createManualAttendance({
          user_id: editingDay.staff.userId,
          date: editingDay.date,
          check_in_time: checkIn ? `${checkIn}:00` : undefined,
          check_out_time: checkOut ? `${checkOut}:00` : undefined,
          status: editStatus,
          location_coordinates: undefined,
          location_address: 'Manual attendance entry',
          notes,
          override_non_working_day: Boolean(overrideReason.trim()),
          override_reason: overrideReason.trim() || undefined,
        });
      if (!response.success) {
        setError(response.message || 'Could not save attendance');
        return;
      }
      setEditingDay(null);
      setNotice('Attendance record saved');
      await load();
    } catch (cause: any) {
      setError(cause?.message || 'Could not save attendance');
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = async (range: DateRange) => {
    if (!range.start || !range.end || range.start > range.end) {
      setError('Choose a valid export date range.');
      return;
    }
    setExporting(true);
    setError('');
    try {
      const exportRecords = await loadRecordsForRange(range);
      const staffByUser = new Map(staff.map(person => [person.userId, person]));
      const branchName = (id?: number) => branches.find(item => Number(item.id) === id)?.name || '';
      const selectedUsers = new Set(filtered.map(person => person.userId));
      const headings = ['Staff', 'Employee ID', 'Department', 'Branch', 'Date', 'Status', 'Clock in', 'Clock out', 'Notes'];
      const rows = exportRecords.filter(record => selectedUsers.has(record.user_id)).map(record => {
        const person = staffByUser.get(record.user_id);
        return [person?.name, person?.employeeId, person?.department, branchName(person?.branchId), normalizeDate(record.date), statusNames[normalizeStatus(record.status)] || record.status, record.check_in_time, record.check_out_time, record.notes]
          .map(csvValue).join(',');
      });
      const blobUrl = URL.createObjectURL(new Blob([[headings.map(csvValue).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `attendance_${range.start}_to_${range.end}.csv`;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
      setExportOpen(false);
      setNotice(`Exported ${rows.length} attendance records`);
    } catch (cause: any) {
      setError(cause?.message || 'Could not export attendance');
    } finally {
      setExporting(false);
    }
  };

  const openBulkEditor = () => {
    setBulkDate(localDateKey(new Date()));
    setBulkStaffIds(filtered.map(person => person.userId));
    setBulkStatus('present');
    setBulkCheckIn('');
    setBulkCheckOut('');
    setBulkNotes('');
    setBulkOverrideReason('');
    setBulkRecords([]);
    setBulkPreviewed(false);
    setBulkOpen(true);
  };

  const previewBulkEdit = async () => {
    if (!bulkDate || bulkDate > localDateKey(new Date())) {
      setError('Choose a valid date that is today or earlier.');
      return;
    }
    if (!bulkStaffIds.length) {
      setError('Select at least one staff member for the bulk edit.');
      return;
    }
    setBulkPreviewLoading(true);
    setError('');
    try {
      const rows = await loadRecordsForRange({ start: bulkDate, end: bulkDate });
      const selected = new Set(bulkStaffIds);
      setBulkRecords(rows.filter(record => selected.has(Number(record.user_id))));
      setBulkPreviewed(true);
    } catch (cause: any) {
      setError(cause?.message || 'Could not preview attendance records');
      setBulkPreviewed(false);
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  const applyBulkEdit = async () => {
    if (!canEdit || !bulkPreviewed || !bulkRecords.length) return;
    setBulkSaving(true);
    setError('');
    let updated = 0;
    let failed = 0;
    const failures: string[] = [];
    try {
      for (let index = 0; index < bulkRecords.length; index += 5) {
        const batch = bulkRecords.slice(index, index + 5);
        const results = await Promise.all(batch.map(record => updateAttendanceRecord(record.id, {
          status: bulkStatus,
          ...(bulkCheckIn ? { check_in_time: `${bulkCheckIn}:00` } : {}),
          ...(bulkCheckOut ? { check_out_time: `${bulkCheckOut}:00` } : {}),
          ...(bulkNotes.trim() ? { notes: bulkNotes.trim() } : {}),
          override_non_working_day: Boolean(bulkOverrideReason.trim()),
          override_reason: bulkOverrideReason.trim() || undefined,
        })));
        results.forEach((result, resultIndex) => {
          if (result.success) updated += 1;
          else {
            failed += 1;
            if (failures.length < 3) failures.push(`${batch[resultIndex].date.slice(0, 10)}: ${result.message || 'update failed'}`);
          }
        });
      }
      setBulkOpen(false);
      setNotice(failed
        ? `Updated ${updated} of ${bulkRecords.length} records. ${failed} could not be updated: ${failures.join(' · ')}`
        : `Updated ${updated} attendance records.`);
      await load();
    } finally {
      setBulkSaving(false);
    }
  };

  const monthLabel = monthStart.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const calendarCells = [...Array(monthStart.getDay()).fill(null), ...monthDates];

  return <div className="attendance-cards">
    <style>{`
      .attendance-cards{--ink:#0f172a;--muted:#64748b;--line:#e2e8f0;--blue:#1e40af;background:#f8fafc;color:var(--ink);min-height:100%;padding:28px}
      .ac-top{display:flex;justify-content:space-between;align-items:end;gap:18px;flex-wrap:wrap;margin-bottom:18px}.ac-top h1{font-size:25px;margin:4px 0}.ac-top p{margin:0;color:var(--muted);font-size:13px}.ac-controls{display:flex;gap:8px;flex-wrap:wrap}.ac-controls input,.ac-controls select,.ac-btn{height:38px;border:1px solid var(--line);border-radius:8px;background:#fff;padding:0 11px;color:var(--ink);font:inherit;font-size:13px}.ac-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;font-weight:650}.ac-btn:disabled{opacity:.55;cursor:not-allowed}.ac-btn.primary{background:#1e40af;border-color:#1e40af;color:#fff}.ac-summary{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:11px 14px;background:#fff;border:1px solid var(--line);border-radius:10px;margin-bottom:16px;color:var(--muted);font-size:12px}
      .ac-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:15px}.ac-card{padding:17px;background:#fff;border:1px solid var(--line);border-radius:14px;cursor:pointer;transition:border-color .15s,box-shadow .15s}.ac-card:hover{border-color:#94a3b8;box-shadow:0 6px 18px #0f172a12}.ac-card.expanded{grid-column:1/-1;border-color:#60a5fa;cursor:default}.ac-head{display:flex;align-items:center;gap:11px}.ac-avatar{width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:#dbeafe;color:#1e3a8a;font-weight:800}.ac-person{flex:1;min-width:0}.ac-name{font-size:14px;font-weight:700;overflow-wrap:anywhere}.ac-meta{margin-top:3px;font-size:11px;color:var(--muted)}.ac-score{text-align:right;font-weight:800;font-variant-numeric:tabular-nums}.ac-score small{display:block;font-weight:500;color:var(--muted)}
      .ac-strip{display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin-top:14px;padding-top:13px;border-top:1px solid #e2e8f0}.ac-dcell{text-align:center;min-width:0}.ac-dlabel{display:block;margin-bottom:5px;color:#475569;font-size:10px;font-weight:650}.ac-pill{width:100%;min-height:45px;padding:4px 2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;border:1px solid transparent;border-radius:8px;font-size:10px;font-weight:800;cursor:pointer}.ac-pill-status{line-height:1.1}.ac-checkin{display:block;font-size:9px;font-weight:700;line-height:1.1;white-space:nowrap;font-variant-numeric:tabular-nums}.ac-status-present,.ac-status-holiday_working,.ac-status-early_departure{background:#059669;color:#fff;border-color:#047857}.ac-status-late{background:#d97706;color:#fff;border-color:#b45309}.ac-status-absent{background:#dc2626;color:#fff;border-color:#b91c1c}.ac-status-leave{background:#0284c7;color:#fff;border-color:#0369a1}.ac-status-half_day{background:#ea580c;color:#fff;border-color:#c2410c}.ac-status-off,.ac-status-weekend,.ac-status-holiday,.ac-status-excused{background:#475569;color:#fff;border-color:#334155}.ac-status-weekend{background:#334155;border-color:#1e293b}.ac-status-off{background:#6d28d9;border-color:#5b21b6}.ac-status-none{background:#e2e8f0;color:#334155;border:1px dashed #94a3b8}.ac-foot{display:flex;justify-content:space-between;margin-top:12px;padding-top:10px;border-top:1px solid #e2e8f0;color:var(--muted);font-size:11px}.ac-month{margin-top:15px;padding-top:15px;border-top:1px solid var(--line)}.ac-monthnav{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}.ac-monthnav strong{font-size:15px}.ac-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.ac-week{padding:5px;text-align:center;color:#475569;font-size:10px;font-weight:700}.ac-blank,.ac-day{height:48px}.ac-day{display:flex;flex-direction:column;justify-content:space-between;text-align:left;padding:4px 6px;border:1px solid transparent;border-radius:7px;cursor:pointer;font-size:11px}.ac-day:disabled{cursor:default;opacity:.6}.ac-tag{font-size:9px;font-weight:750}.ac-stats{display:flex;gap:15px;flex-wrap:wrap;margin-top:12px;padding:11px;background:#f1f5f9;border-radius:9px;color:#334155;font-size:11px}.ac-loading{padding:15px;text-align:center;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;color:#1e3a8a;font-size:13px;font-weight:600}.ac-overlay{position:fixed;inset:0;z-index:120;background:#0f172a99;display:grid;place-items:center;padding:16px;backdrop-filter:blur(3px)}.ac-modal{width:min(470px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:16px;box-shadow:0 24px 70px #0f172a40;border:1px solid #dbe3ef}.ac-modal-head{padding:18px 20px;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.ac-modal-head h2{margin:0;font-size:17px}.ac-modal-head p{margin:4px 0 0;color:#64748b;font-size:12px}.ac-modal-body{padding:20px}.ac-detail-row{display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:13px}.ac-detail-row span{color:#64748b}.ac-modal label{display:block;margin:12px 0 5px;font-size:12px;font-weight:700;color:#475569}.ac-modal input,.ac-modal select,.ac-modal textarea{width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;font-size:13px}.ac-modal input:focus,.ac-modal select:focus,.ac-modal textarea:focus{outline:3px solid #dbeafe;border-color:#2563eb}.ac-time-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ac-modal-foot{padding:14px 20px;border-top:1px solid #e2e8f0;display:flex;justify-content:flex-end;gap:8px}.ac-export-presets{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.ac-toast{padding:10px 12px;background:#ecfdf5;border:1px solid #86efac;color:#166534;border-radius:8px;margin-bottom:12px;font-size:13px}
      .ac-day.ac-status-present,.ac-day.ac-status-holiday_working,.ac-day.ac-status-early_departure{background:#a7f3d0;color:#065f46;border-color:#6ee7b7}.ac-day.ac-status-late{background:#fde68a;color:#92400e;border-color:#fcd34d}.ac-day.ac-status-absent{background:#fecaca;color:#991b1b;border-color:#fca5a5}.ac-day.ac-status-leave{background:#bae6fd;color:#075985;border-color:#7dd3fc}.ac-day.ac-status-half_day{background:#fed7aa;color:#9a3412;border-color:#fdba74}.ac-day.ac-status-weekend{background:#e2e8f0;color:#334155;border-color:#cbd5e1}.ac-day.ac-status-off{background:#ddd6fe;color:#5b21b6;border-color:#c4b5fd}.ac-day.ac-status-holiday,.ac-day.ac-status-excused{background:#cbd5e1;color:#334155;border-color:#94a3b8}.ac-day.ac-status-none{background:#f8fafc;color:#64748b;border-color:#e2e8f0}
      .ac-modal.wide{width:min(700px,100%)}.ac-modal input[type=checkbox]{width:auto}.ac-bulk-section{border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-top:13px;background:#fff}.ac-bulk-section h3{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#475569;margin:0 0 9px}.ac-bulk-staff{max-height:160px;overflow:auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:3px;border:1px solid #e2e8f0;border-radius:8px;padding:7px}.ac-bulk-staff label{display:flex!important;align-items:center;gap:8px;margin:0!important;padding:7px;border-radius:6px;font-size:12px!important;font-weight:550!important}.ac-bulk-staff label:hover{background:#f8fafc}.ac-bulk-hint{font-size:11px;color:#64748b;margin:5px 0 0}
      @media(max-width:640px){.attendance-cards{padding:16px}.ac-grid{grid-template-columns:1fr}.ac-day{height:38px;align-items:center;justify-content:center}.ac-tag{font-size:8px}}
    `}</style>
    <header className="ac-top"><div><div style={{ fontSize: 10, color: '#1e40af', fontWeight: 800, letterSpacing: '.08em' }}>PEOPLE · ATTENDANCE</div><h1>Staff attendance</h1><p>Recent attendance for active staff. Open a card to review the full month.</p></div>
      <div className="ac-controls"><label style={{ position: 'relative' }}><Search size={14} style={{ position: 'absolute', left: 9, top: 11, color: '#64748b' }} /><input style={{ paddingLeft: 29, width: 205 }} placeholder="Search staff" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <select aria-label="Filter by branch" value={branch} onChange={event => setBranch(event.target.value)}><option value="all">All branches</option>{branches.map(item => <option key={item.id} value={String(item.id)}>{item.name}</option>)}</select>
        {canEdit && <button type="button" className="ac-btn" onClick={openBulkEditor}>Bulk edit</button>}
        <button type="button" className="ac-btn" onClick={() => { setExportRange(monthRange(0)); setExportOpen(true); }}><Download size={14} />Export</button>
        {onOpenDetailed && <button type="button" className="ac-btn" onClick={onOpenDetailed}><FileSpreadsheet size={14} />Detailed tools</button>}
        <button type="button" className="ac-btn" onClick={() => void load()} disabled={busy}><RefreshCw size={14} />Refresh</button>
      </div>
    </header>
    <div className="ac-summary"><span>Showing <b>{filtered.length}</b> active staff · as of {today.toLocaleDateString()}</span><span>Present · Late · Absent · Leave · Half day · Off · — No record</span></div>
    {error && <div role="alert" style={{ padding: 11, marginBottom: 12, background: '#fef2f2', color: '#991b1b', borderRadius: 8 }}>{error}</div>}
    {notice && <div role="status" className="ac-toast">{notice}</div>}
    {busy && staff.length === 0 ? <div className="ac-loading">Loading active staff and attendance…</div> : filtered.length === 0 ? <div className="ac-loading">No active staff match your search.</div> :
      <section className="ac-grid">{filtered.map(person => {
        const isExpanded = expanded === person.userId;
        const dates = isExpanded ? monthDates : recentDates;
        const daily = dates.map(date => ({ date, status: statusFor(person, date), record: recordMap.get(`${person.userId}:${localDateKey(date)}`) }));
        const totals = daily.reduce((result, item) => { result[item.status] = (result[item.status] || 0) + 1; return result; }, {} as Record<string, number>);
        const initials = person.name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
        return <article className={`ac-card ${isExpanded ? 'expanded' : ''}`} key={person.userId} onClick={() => { if (!isExpanded) { setExpanded(person.userId); setMonthOffset(0); } }}>
          <div className="ac-head"><div className="ac-avatar">{initials}</div><div className="ac-person"><div className="ac-name">{person.name}</div><div className="ac-meta">{person.department || 'Unassigned'} · {branches.find(item => Number(item.id) === person.branchId)?.name || 'Branch not set'}</div></div>
            <div className="ac-score">{(totals.present || 0) + (totals.late || 0)}/{dates.length}<small>{isExpanded ? 'days attended' : 'days active'}</small></div>
            {isExpanded && <button type="button" className="ac-btn" onClick={event => { event.stopPropagation(); setExpanded(null); }}>Close <X size={14} /></button>}
          </div>
          {!isExpanded ? <><div className="ac-strip">{daily.map(({ date, status, record }) => <div className="ac-dcell" key={localDateKey(date)}><span className="ac-dlabel">{date.toLocaleDateString(undefined, { weekday: 'short' })} {date.getDate()}</span><button type="button" className={`ac-pill ac-status-${status}`} disabled={date > today} title={`${statusNames[status] || 'No record'} · Check-in ${record?.check_in_time?.slice(0, 5) || '—'}`} onClick={event => { event.stopPropagation(); openDay(person, date); }}><span className="ac-pill-status">{statusCodes[status] || '—'}</span><span className="ac-checkin">{record?.check_in_time ? record.check_in_time.slice(0, 5) : '—'}</span></button></div>)}</div><div className="ac-foot"><span>Time shown is the recorded clock-in time</span><span style={{ color: '#1e40af', fontWeight: 700 }}>Open month calendar →</span></div></> :
            <div className="ac-month"><div className="ac-monthnav"><button type="button" className="ac-btn" onClick={event => { event.stopPropagation(); setMonthOffset(offset => offset - 1); }}><ChevronLeft size={14} />Previous</button><strong>{monthLabel}</strong><button type="button" className="ac-btn" onClick={event => { event.stopPropagation(); setMonthOffset(offset => offset + 1); }} disabled={monthOffset >= 0}>Next<ChevronRight size={14} /></button></div>
              {busy && staff.length > 0 ? <div className="ac-loading"><RefreshCw size={15} style={{ verticalAlign: 'middle', marginRight: 7 }} />Loading attendance for {monthLabel}…</div> : <><div className="ac-cal">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <div className="ac-week" key={day}>{day}</div>)}{calendarCells.map((date, index) => {
                if (date === null) return <div className="ac-blank" key={`blank-${index}`} />;
                const status = statusFor(person, date);
                const record = recordMap.get(`${person.userId}:${localDateKey(date)}`);
                return <button type="button" key={localDateKey(date)} className={`ac-day ac-status-${status}`} disabled={date > today} title={`${statusNames[status] || 'No record'} · Check-in ${record?.check_in_time?.slice(0, 5) || '—'}`} onClick={event => { event.stopPropagation(); openDay(person, date); }}><span>{date.getDate()}</span><span className="ac-tag">{statusCodes[status] || '—'}</span><span className="ac-checkin">{record?.check_in_time ? record.check_in_time.slice(0, 5) : '—'}</span></button>;
              })}</div>
                <div className="ac-stats">{[['Present', 'present'], ['Late', 'late'], ['Absent', 'absent'], ['Leave', 'leave'], ['Half day', 'half_day'], ['Off', 'off'], ['Weekend', 'weekend']].map(([name, key]) => <span key={key}>{name}: <b>{totals[key] || 0}</b></span>)}</div></>}
            </div>}
        </article>;
      })}</section>}

    {selectedDay && <div className="ac-overlay" onClick={() => setSelectedDay(null)}><section className="ac-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-day-title" onClick={event => event.stopPropagation()}>
      <header className="ac-modal-head"><div><h2 id="attendance-day-title">{selectedDay.staff.name}</h2><p>{formatDate(selectedDay.date)} · {selectedDay.staff.department || 'Unassigned'}</p></div><button type="button" className="ac-btn" aria-label="Close" onClick={() => setSelectedDay(null)}><X size={16} /></button></header>
      <div className="ac-modal-body"><div className="ac-detail-row"><span>Status</span><b>{selectedDay.record ? statusNames[normalizeStatus(selectedDay.record.status)] || selectedDay.record.status : 'No record'}</b></div>
        <div className="ac-detail-row"><span>Clock in</span><b>{selectedDay.record?.check_in_time?.slice(0, 5) || '—'}</b></div><div className="ac-detail-row"><span>Clock out</span><b>{selectedDay.record?.check_out_time?.slice(0, 5) || '—'}</b></div>
        {selectedDay.record?.location_address && <div className="ac-detail-row"><span>Location</span><b>{selectedDay.record.location_address}</b></div>}{selectedDay.record?.notes && <div className="ac-detail-row"><span>Note</span><b>{selectedDay.record.notes}</b></div>}
        {!selectedDay.record && <p style={{ color: '#64748b', fontSize: 13, margin: '14px 0 0' }}>There is no attendance record stored for this date.</p>}
      </div><footer className="ac-modal-foot"><button type="button" className="ac-btn" onClick={() => setSelectedDay(null)}>Close</button>{canEdit && selectedDay.date <= localDateKey(today) && <button type="button" className="ac-btn primary" onClick={() => beginEdit(selectedDay)}>{selectedDay.record ? 'Edit attendance' : 'Add attendance record'}</button>}</footer>
    </section></div>}

    {editingDay && <div className="ac-overlay" onClick={() => !saving && setEditingDay(null)}><form className="ac-modal" onSubmit={submitEdit} onClick={event => event.stopPropagation()}>
      <header className="ac-modal-head"><div><h2>{editingDay.record ? 'Edit attendance' : 'Add attendance record'}</h2><p>{editingDay.staff.name} · {formatDate(editingDay.date)}</p></div><button type="button" className="ac-btn" aria-label="Close" onClick={() => setEditingDay(null)}><X size={16} /></button></header>
      <div className="ac-modal-body"><label htmlFor="attendance-status">Status</label><select id="attendance-status" value={editStatus} onChange={event => setEditStatus(event.target.value)}>{[['present','Present'],['late','Late'],['absent','Absent'],['leave','On leave'],['half_day','Half day'],['off','Off day'],['weekend','Weekend'],['excused','Excused duty']].map(([value, name]) => <option value={value} key={value}>{name}</option>)}</select>
        {!['absent', 'leave', 'off', 'excused'].includes(editStatus) && <div className="ac-time-row"><div><label htmlFor="attendance-check-in">Clock in</label><input id="attendance-check-in" name="checkIn" type="time" defaultValue={editingDay.record?.check_in_time?.slice(0, 5) || ''} /></div><div><label htmlFor="attendance-check-out">Clock out</label><input id="attendance-check-out" name="checkOut" type="time" defaultValue={editingDay.record?.check_out_time?.slice(0, 5) || ''} /></div></div>}
        <label htmlFor="attendance-override-reason">Reason for overriding a closed day, holiday, or approved leave (if applicable)</label><textarea id="attendance-override-reason" rows={2} value={overrideReason} onChange={event => setOverrideReason(event.target.value)} placeholder="Required only when the schedule says this person was not due to work" />
        <label htmlFor="attendance-notes">Note</label><textarea id="attendance-notes" name="notes" rows={3} defaultValue={editingDay.record?.notes || ''} placeholder="Add a reason or note" />
      </div><footer className="ac-modal-foot"><button type="button" className="ac-btn" disabled={saving} onClick={() => setEditingDay(null)}>Cancel</button><button type="submit" className="ac-btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save attendance'}</button></footer>
    </form></div>}

    {exportOpen && <div className="ac-overlay" onClick={() => !exporting && setExportOpen(false)}><section className="ac-modal" role="dialog" aria-modal="true" aria-labelledby="attendance-export-title" onClick={event => event.stopPropagation()}>
      <header className="ac-modal-head"><div><h2 id="attendance-export-title">Export attendance</h2><p>Export live attendance records for the selected staff filters and date range.</p></div><button type="button" className="ac-btn" aria-label="Close" onClick={() => setExportOpen(false)}><X size={16} /></button></header>
      <div className="ac-modal-body"><div className="ac-time-row"><div><label htmlFor="export-start">From</label><input id="export-start" type="date" value={exportRange.start} onChange={event => setExportRange(current => ({ ...current, start: event.target.value }))} /></div><div><label htmlFor="export-end">To</label><input id="export-end" type="date" value={exportRange.end} onChange={event => setExportRange(current => ({ ...current, end: event.target.value }))} /></div></div>
        <div className="ac-export-presets"><button type="button" className="ac-btn" onClick={() => setExportRange(monthRange(0))}>This month · {monthRange(0).start.slice(0, 7)}</button><button type="button" className="ac-btn" onClick={() => setExportRange(monthRange(-1))}>Previous month · {monthRange(-1).start.slice(0, 7)}</button></div>
        <p style={{ color: '#64748b', fontSize: 12, margin: 0 }}>Quick month exports include the entire calendar month. Custom dates can cover any available historical range.</p>
      </div><footer className="ac-modal-foot"><button type="button" className="ac-btn" disabled={exporting} onClick={() => setExportOpen(false)}>Cancel</button><button type="button" className="ac-btn primary" disabled={exporting} onClick={() => void exportCsv(exportRange)}>{exporting ? 'Preparing CSV…' : 'Download CSV'}</button></footer>
    </section></div>}

    {bulkOpen && <div className="ac-overlay" onClick={() => !bulkSaving && !bulkPreviewLoading && setBulkOpen(false)}><section className="ac-modal wide" role="dialog" aria-modal="true" aria-labelledby="attendance-bulk-title" onClick={event => event.stopPropagation()}>
      <header className="ac-modal-head"><div><h2 id="attendance-bulk-title">Bulk edit attendance</h2><p>Apply one attendance update to multiple staff on a single day.</p></div><button type="button" className="ac-btn" aria-label="Close" disabled={bulkSaving || bulkPreviewLoading} onClick={() => setBulkOpen(false)}><X size={16} /></button></header>
      <div className="ac-modal-body">
        <section className="ac-bulk-section" style={{ marginTop: 0 }}><h3>1 · Choose a day</h3><label htmlFor="bulk-date" style={{ marginTop: 0 }}>Attendance date</label><input id="bulk-date" type="date" max={todayKey} value={bulkDate} onChange={event => { setBulkDate(event.target.value); setBulkPreviewed(false); }} /><p className="ac-bulk-hint">Bulk editing is limited to one day per update.</p></section>
        <section className="ac-bulk-section"><h3>2 · Select staff ({bulkStaffIds.length} selected)</h3><div id="bulk-staff-list" className="ac-bulk-staff">
          {staff.map(person => <label key={person.userId}><input type="checkbox" checked={bulkStaffIds.includes(person.userId)} onChange={event => { setBulkStaffIds(current => event.target.checked ? [...new Set([...current, person.userId])] : current.filter(id => id !== person.userId)); setBulkPreviewed(false); }} />{person.name}<span style={{ color: '#64748b', fontWeight: 400 }}>{person.department ? `· ${person.department}` : ''}</span></label>)}
          {!staff.length && <span style={{ padding: 8, color: '#64748b', fontSize: 12 }}>No active staff are available.</span>}
        </div><p className="ac-bulk-hint">Choose from active staff. Only selected people with an existing attendance record on this date will be changed.</p></section>
        <section className="ac-bulk-section"><h3>3 · Choose the changes</h3><div className="ac-time-row"><div><label htmlFor="bulk-status" style={{ marginTop: 0 }}>Set status</label><select id="bulk-status" value={bulkStatus} onChange={event => setBulkStatus(event.target.value)}>{[['present','Present'],['late','Late'],['absent','Absent'],['leave','On leave'],['half_day','Half day'],['off','Off day'],['weekend','Weekend'],['excused','Excused duty']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div><div><label htmlFor="bulk-notes" style={{ marginTop: 0 }}>Shared note (optional)</label><input id="bulk-notes" value={bulkNotes} onChange={event => setBulkNotes(event.target.value)} placeholder="Leave blank to keep existing notes" /></div></div>
          <div className="ac-time-row" style={{ marginTop: 10 }}><div><label htmlFor="bulk-check-in" style={{ marginTop: 0 }}>Set clock-in (optional)</label><input id="bulk-check-in" type="time" value={bulkCheckIn} onChange={event => setBulkCheckIn(event.target.value)} /></div><div><label htmlFor="bulk-check-out" style={{ marginTop: 0 }}>Set clock-out (optional)</label><input id="bulk-check-out" type="time" value={bulkCheckOut} onChange={event => setBulkCheckOut(event.target.value)} /></div></div><p className="ac-bulk-hint">Blank time fields preserve each selected record’s current time.</p>
          <label htmlFor="bulk-override-reason">Closed day / holiday / leave override reason (if required)</label><textarea id="bulk-override-reason" rows={2} value={bulkOverrideReason} onChange={event => setBulkOverrideReason(event.target.value)} placeholder="The server requires a reason when the schedule blocks an update" />
        </section>
        <button type="button" className="ac-btn" style={{ marginTop: 12 }} disabled={bulkPreviewLoading || !bulkStaffIds.length || !bulkDate || bulkDate > todayKey} onClick={() => void previewBulkEdit()}>{bulkPreviewLoading ? <><RefreshCw size={14} />Loading preview…</> : 'Preview this day'}</button>
        {bulkPreviewed && <div style={{ marginTop: 14, border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: 9, padding: 12 }}><b style={{ fontSize: 13 }}>{bulkRecords.length} record{bulkRecords.length === 1 ? '' : 's'} found for {formatDate(bulkDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</b><p style={{ margin: '4px 0 0', color: '#475569', fontSize: 12 }}>Will set status to {statusNames[bulkStatus] || bulkStatus}{bulkCheckIn ? ` · clock-in ${bulkCheckIn}` : ''}{bulkCheckOut ? ` · clock-out ${bulkCheckOut}` : ''}{bulkNotes.trim() ? ' · shared note included' : ''}. No other dates are affected.</p>{bulkRecords.length > 0 && <div style={{ maxHeight: 145, overflowY: 'auto', marginTop: 8, background: '#fff', border: '1px solid #dbeafe', borderRadius: 7, padding: '4px 10px' }}>{bulkRecords.map(record => { const person = staff.find(item => item.userId === Number(record.user_id)); return <div key={record.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '5px 0', borderBottom: '1px solid #f1f5f9', fontSize: 11 }}><span>{person?.name || `Staff #${record.user_id}`}</span><span>{statusNames[normalizeStatus(record.status)] || record.status} · in {record.check_in_time?.slice(0, 5) || '—'} · out {record.check_out_time?.slice(0, 5) || '—'}</span></div>; })}</div>}</div>}
      </div>
      <footer className="ac-modal-foot"><button type="button" className="ac-btn" disabled={bulkSaving || bulkPreviewLoading} onClick={() => setBulkOpen(false)}>Cancel</button><button type="button" className="ac-btn primary" disabled={bulkSaving || bulkPreviewLoading || !bulkPreviewed || !bulkRecords.length} onClick={() => void applyBulkEdit()}>{bulkSaving ? 'Updating records…' : `Apply to ${bulkRecords.length} records`}</button></footer>
    </section></div>}
  </div>;
}
