// src/components/ShiftSchedulingView.tsx
// Enhanced Shift Scheduling — Restyled with refined industrial-precision aesthetic

import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { API_ENDPOINT } from '../config/config';
import { Pagination } from './Pagination';
import {
  shiftSchedulingService,
  ShiftTemplate,
  EmployeeShiftAssignment,
  CreateShiftTemplateRequest,
  AssignShiftToEmployeeRequest,
  ShiftException,
  CreateShiftExceptionRequest
} from '../services/shiftSchedulingService';
import type { ShiftTiming } from '../services/attendanceService';
import { getAllStaff } from '../services/staffManagementService';
import { getAllBranches, Branch } from '../services/branchManagementService';
import { exceptionTypeService, ExceptionType } from '../services/exceptionTypeService';
import {
  Calendar, Clock, Settings, Plus, Edit3, Trash2, Users, Building,
  RotateCcw, CheckCircle, AlertCircle, TrendingUp, Copy, Zap, Sun,
  Moon, Coffee, Timer, ChevronRight, X, Save, Sparkles
} from 'lucide-react';

// ─── Modal Components (defined outside to prevent re-renders) ─────────────
const Modal = ({ children, onClose, width = '34rem' }: { children: React.ReactNode; onClose: () => void; width?: string }) => (
  <>
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', zIndex: 40, backdropFilter: 'blur(2px)' }} />
    <div style={{ position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: `min(${width}, calc(100vw - 2rem))`, maxHeight: '90vh', display: 'flex', flexDirection: 'column', background: '#ffffff', borderRadius: '16px', boxShadow: '0 20px 60px rgba(15,23,42,0.2), 0 4px 16px rgba(15,23,42,0.1)', zIndex: 50, overflow: 'hidden' }}>
      {children}
    </div>
  </>
);

const ModalHeader = ({ title, sub, accentColor, icon: Icon, onClose }: any) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.25rem 1.5rem', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '10px', background: accentColor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={16} color="#fff" />
      </div>
      <div>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>{title}</h3>
        <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', marginTop: '0.1rem' }}>{sub}</p>
      </div>
    </div>
    <button onClick={onClose} style={{ width: '2rem', height: '2rem', borderRadius: '6px', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }} onMouseEnter={e => (e.currentTarget.style.background = '#f1f5f9')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
      <X size={18} />
    </button>
  </div>
);

const ModalBody = ({ children }: { children: React.ReactNode }) => (
  <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>
    {children}
  </div>
);

const ModalFooter = ({ children }: { children: React.ReactNode }) => (
  <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', padding: '1rem 1.5rem', borderTop: '1px solid #e2e8f0', background: '#f8fafc', flexShrink: 0 }}>
    {children}
  </div>
);

const FormField = ({ label, required, children, hint }: any) => (
  <div>
    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.4rem' }}>{label}{required && <span style={{ color: '#dc2626', marginLeft: 3 }}>*</span>}</label>
    {children}
    {hint && <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.3rem' }}>{hint}</p>}
  </div>
);

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
    <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</span>
    <span style={{ fontSize: '0.88rem', fontWeight: 500, color: '#0f172a' }}>{value}</span>
  </div>
);

const DayPill = ({ day, active, onClick }: { day: string; active: boolean; onClick: () => void }) => {
  const labelMap: Record<string, string> = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' };
  const label = labelMap[day];
  const baseStyle: React.CSSProperties = { padding: '0.35rem 0.65rem', background: active ? '#3b82f6' : '#f1f5f9', color: active ? '#fff' : '#475569', border: 'none', borderRadius: '99px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' };
  return (
    <button type="button" onClick={onClick} style={baseStyle} onMouseEnter={e => (e.currentTarget.style.background = active ? '#2563eb' : '#e2e8f0')} onMouseLeave={e => (e.currentTarget.style.background = active ? '#3b82f6' : '#f1f5f9')}>{label}</button>
  );
};

interface StaffMember {
  id: number;
  name: string;
  email: string;
  department?: string;
  branch_id?: number;
}

interface TemplateWithStats extends ShiftTemplate {
  assignmentCount?: number;
  hoursPerDay?: number;
}

// ─── Design tokens ────────────────────────────────────────────────────────────
const colors = {
  // Primary slate-blue palette
  primary:        '#1e40af',
  primaryLight:   '#3b82f6',
  primaryPale:    '#eff6ff',
  primaryBorder:  '#bfdbfe',
  // Accent — warm amber
  accent:         '#d97706',
  accentLight:    '#fbbf24',
  accentPale:     '#fffbeb',
  // Surface
  surface:        '#ffffff',
  surfaceAlt:     '#f8fafc',
  surfaceMuted:   '#f1f5f9',
  // Borders
  border:         '#e2e8f0',
  borderStrong:   '#cbd5e1',
  // Text
  textPrimary:    '#0f172a',
  textSecondary:  '#475569',
  textMuted:      '#94a3b8',
  // Semantic
  success:        '#059669',
  successPale:    '#ecfdf5',
  successBorder:  '#a7f3d0',
  warning:        '#d97706',
  warningPale:    '#fffbeb',
  warningBorder:  '#fde68a',
  danger:         '#dc2626',
  dangerPale:     '#fef2f2',
  dangerBorder:   '#fecaca',
  purple:         '#7c3aed',
  purplePale:     '#f5f3ff',
  purpleBorder:   '#ddd6fe',
};

// Shared inline style helpers
const card: React.CSSProperties = {
  background: colors.surface,
  border: `1px solid ${colors.border}`,
  borderRadius: '12px',
  boxShadow: '0 1px 3px rgba(15,23,42,0.06), 0 1px 2px rgba(15,23,42,0.04)',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.875rem',
  border: `1.5px solid ${colors.border}`,
  borderRadius: '8px',
  fontSize: '0.875rem',
  color: colors.textPrimary,
  background: colors.surface,
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
  fontFamily: 'inherit',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: colors.textSecondary,
  marginBottom: '0.4rem',
  letterSpacing: '0.02em',
  textTransform: 'uppercase',
};

const btnPrimary: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.45rem',
  padding: '0.55rem 1.1rem',
  background: colors.primary,
  color: '#fff',
  border: 'none',
  borderRadius: '8px',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'background 0.15s, transform 0.1s, box-shadow 0.15s',
  boxShadow: `0 1px 3px rgba(30,64,175,0.3)`,
  fontFamily: 'inherit',
};

const btnOutline: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.45rem',
  padding: '0.55rem 1.1rem',
  background: colors.surface,
  color: colors.textSecondary,
  border: `1.5px solid ${colors.border}`,
  borderRadius: '8px',
  fontSize: '0.875rem',
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'background 0.15s, border-color 0.15s',
  fontFamily: 'inherit',
};

const btnGhost: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0.4rem',
  background: 'transparent',
  color: colors.textMuted,
  border: 'none',
  borderRadius: '6px',
  cursor: 'pointer',
  transition: 'background 0.12s, color 0.12s',
  fontFamily: 'inherit',
};

const badge = (bg: string, text: string): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.3rem',
  padding: '0.2rem 0.65rem',
  borderRadius: '100px',
  fontSize: '0.72rem',
  fontWeight: 600,
  background: bg,
  color: text,
  letterSpacing: '0.01em',
  whiteSpace: 'nowrap',
});

const statCard = (accentColor: string, paleBg: string): React.CSSProperties => ({
  ...card,
  padding: '1.1rem 1.25rem',
  borderTop: `3px solid ${accentColor}`,
  background: paleBg,
  cursor: 'default',
  transition: 'box-shadow 0.15s, transform 0.15s',
});

// ─── Component ────────────────────────────────────────────────────────────────

const ShiftSchedulingView = () => {
  const [activeTab, setActiveTab] = useState<'templates' | 'assignments' | 'exceptions' | 'types'>('exceptions');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [templates, setTemplates] = useState<TemplateWithStats[]>([]);
  const [assignments, setAssignments] = useState<EmployeeShiftAssignment[]>([]);
  const [shiftTimings, setShiftTimings] = useState<ShiftTiming[]>([]);
  const [exceptions, setExceptions] = useState<ShiftException[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exceptionTypes, setExceptionTypes] = useState<ExceptionType[]>([]);

  const [exceptionFilter, setExceptionFilter] = useState<'all' | 'active' | 'pending'>('all');
  const [exceptionPage, setExceptionPage] = useState(1);
  const exceptionPageSize = 10;

  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ShiftTemplate | null>(null);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    branch_id: null as number | null,
    start_time: '08:00:00',
    end_time: '17:00:00',
    break_duration_minutes: 60,
    effective_from: new Date().toISOString().split('T')[0],
    recurrence_pattern: 'weekly',
    recurrence_days: '["monday","tuesday","wednesday","thursday","friday"]',
  });

  const [showAssignmentModal, setShowAssignmentModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<EmployeeShiftAssignment | null>(null);

  // View details modal state
  const [viewingItem, setViewingItem] = useState<{ type: 'assignment' | 'shiftTiming'; data: any } | null>(null);
  const [assignmentForm, setAssignmentForm] = useState({
    user_id: 0,
    shift_template_id: 0,
    effective_from: new Date().toISOString().split('T')[0],
    effective_to: '',
    assignment_type: 'permanent' as 'permanent' | 'temporary' | 'rotating',
    recurrence_pattern: 'none' as 'none' | 'daily' | 'weekly' | 'monthly',
    recurrence_days: '' as string | undefined,
    recurrence_day_of_week: '',
    recurrence_end_date: '',
  });
  
  const [isMultiShift, setIsMultiShift] = useState(false);
  const [multiShiftDays, setMultiShiftDays] = useState<string[]>(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);

  // Assignment filters state
  const [assignmentFilters, setAssignmentFilters] = useState({
    employee: '',
    department: '',
    branch: '',
    status: 'all',
  });

  const [showExceptionModal, setShowExceptionModal] = useState(false);
  const [editingException, setEditingException] = useState<ShiftException | null>(null);
  const [exceptionForm, setExceptionForm] = useState<CreateShiftExceptionRequest & { exception_type_id?: number }>({
    user_id: 0,
    exception_date: new Date().toISOString().split('T')[0],
    exception_type: 'special_schedule',
    exception_type_id: undefined,
    new_start_time: '09:00:00',
    new_end_time: '17:00:00',
    new_break_duration_minutes: 60,
    reason: '',
    destination_branch_id: undefined,
    status: 'active',
  });

  const [isRecurringException, setIsRecurringException] = useState(false);
  const [bulkExceptionDates, setBulkExceptionDates] = useState<Date[]>([]);
  const [bulkExceptionConfig, setBulkExceptionConfig] = useState({
    recurrence_pattern: 'weekly',
    recurrence_days: [],
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  });

  // Bulk Assign Shift states
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [bulkAssignSelectedUsers, setBulkAssignSelectedUsers] = useState<number[]>([]);
  const [bulkAssignTemplate, setBulkAssignTemplate] = useState<number | null>(null);
  const [bulkAssignFromDate, setBulkAssignFromDate] = useState(new Date().toISOString().split('T')[0]);
  const [bulkAssignAssignmentType, setBulkAssignAssignmentType] = useState<'permanent' | 'temporary' | 'rotating'>('permanent');
  const [bulkAssignSearchQuery, setBulkAssignSearchQuery] = useState('');

  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const dayLabels = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun' };

  const toggleDay = (day: string) => {
    const current = JSON.parse(templateForm.recurrence_days);
    const updated = current.includes(day) ? current.filter((d: string) => d !== day) : [...current, day];
    setTemplateForm({ ...templateForm, recurrence_days: JSON.stringify(updated) });
  };
  const hasDay = (day: string) => JSON.parse(templateForm.recurrence_days).includes(day);

  useEffect(() => { loadData(); }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [staffRes, branchesRes, typesRes] = await Promise.all([
        getAllStaff(1, 1000),
        getAllBranches(),
        exceptionTypeService.getExceptionTypes(true)
      ]);
      
      const staffList = staffRes.staff || staffRes.data?.staff;
      
      if (staffRes.success && staffList) {
        setStaffMembers(staffList.map((s: any) => ({
          id: s.user_id || s.id, // Use user_id as the primary identifier for shift operations
          staff_id: s.id,
          name: s.full_name || [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(' ') || s.email,
          email: s.work_email || s.email,
          department: s.department,
          branch_id: s.branch_id
        })));
      }
      if (branchesRes.success && branchesRes.branches) setBranches(branchesRes.branches);
      if (typesRes.success && typesRes.data) {
        setExceptionTypes(typesRes.data.exceptionTypes || []);
        if (typesRes.data.exceptionTypes?.length > 0 && !exceptionForm.exception_type_id) {
          setExceptionForm(prev => ({ ...prev, exception_type_id: typesRes.data.exceptionTypes[0].id }));
        }
      }
      
      if (activeTab === 'templates') {
        const res = await shiftSchedulingService.getShiftTemplates();
        if (res.success && res.data) {
          setTemplates((res.data.shiftTemplates || []).map((t: ShiftTemplate) => ({
            ...t,
            assignmentCount: assignments.filter(a => a.shift_template_id === t.id).length,
            hoursPerDay: calculateHours(t.start_time, t.end_time, t.break_duration_minutes)
          })));
        }
      } else if (activeTab === 'assignments') {
        console.log('[ShiftSchedulingView] Loading all assignments (fetching all pages)...');
        const res = await shiftSchedulingService.getEmployeeShiftAssignments(1, 1000);
        if (res.success && res.data) {
          const allAssignments = res.data.employeeShiftAssignments || [];
          console.log('[ShiftSchedulingView] Loaded', allAssignments.length, 'assignments');
          setAssignments(allAssignments);
        }
        try {
          const timingsRes = await shiftSchedulingService.getShiftTimings();
          if (timingsRes.success && timingsRes.data) {
            const allTimings = timingsRes.data.shiftTimings || [];
            console.log('[ShiftSchedulingView] Loaded', allTimings.length, 'shift timings (multi-shift)');
            setShiftTimings(allTimings);
          }
        } catch (err) {
          console.error('[ShiftSchedulingView] Failed to load shift timings:', err);
        }
      } else if (activeTab === 'exceptions') {
        const res = await shiftSchedulingService.getAllShiftExceptions();
        if (res.success && res.data) setExceptions(res.data.exceptions || []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const calculateHours = (start: string, end: string, breakMin: number) => {
    const s = new Date(`2000-01-01T${start}`);
    let e = new Date(`2000-01-01T${end}`);
    if (e < s) e = new Date(`2000-01-02T${end}`);
    return Math.max(0, parseFloat(((e.getTime() - s.getTime() - breakMin * 60000) / 3600000).toFixed(2)));
  };

  const getShiftType = (start: string, end: string) => {
    const h = parseInt(start.split(':')[0]);
    if (h >= 5 && h < 12) return { type: 'Morning', color: '#b45309', bg: '#fef3c7', icon: Sun };
    if (h >= 12 && h < 17) return { type: 'Afternoon', color: '#0369a1', bg: '#e0f2fe', icon: Coffee };
    return { type: 'Night', color: '#4338ca', bg: '#eef2ff', icon: Moon };
  };

  const detectConflict = (userId: number, startDate: string, endDate: string, excludeId?: number, newRecurrenceDays?: string, newRecurrencePattern?: string) => {
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : null;
    
    // Helper to get days from assignment
    const getDaysFromAssignment = (pattern: string, daysStr: string | null): string[] => {
      if (!pattern || pattern === 'none' || pattern === 'daily') {
        return ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      }
      if (pattern === 'weekly' && daysStr) {
        try {
          const parsed = JSON.parse(daysStr);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
      return [];
    };
    
    // Get days for the new assignment
    const newDays = getDaysFromAssignment(newRecurrencePattern || 'weekly', newRecurrenceDays || null);
    
    return assignments.find(a => {
      if (a.id === excludeId || a.user_id !== userId || a.status !== 'active') return false;
      
      const aStart = new Date(a.effective_from);
      const aEnd = a.effective_to ? new Date(a.effective_to) : null;
      
      // Check if date ranges overlap
      let dateOverlap = false;
      if (end && aEnd) dateOverlap = start <= aEnd && end >= aStart;
      else dateOverlap = start >= aStart && (!aEnd || start <= aEnd);
      
      if (!dateOverlap) return false;
      
      // Get days for existing assignment
      const template = templates.find(t => t.id === a.shift_template_id);
      const existingPattern = a.recurrence_pattern || template?.recurrence_pattern || 'none';
      const existingDays = getDaysFromAssignment(existingPattern, a.recurrence_days || template?.recurrence_days || null);
      
      // If either assignment covers all days (none/daily pattern), there's a conflict
      if (newDays.length === 7 || existingDays.length === 7) {
        return true;
      }
      
      // Check for day overlap
      if (newDays.length > 0 && existingDays.length > 0) {
        const hasDayOverlap = newDays.some(day => existingDays.includes(day));
        return hasDayOverlap;
      }
      
      // Fallback to old logic if no recurrence days are specified
      const et = templates.find(t => t.id === a.shift_template_id);
      const nt = templates.find(t => t.id === assignmentForm.shift_template_id);
      if (et && nt && et.recurrence_days && nt.recurrence_days) {
        try {
          const ed = JSON.parse(et.recurrence_days), nd = JSON.parse(nt.recurrence_days);
          if (ed.filter((d: string) => nd.includes(d)).length === 0) return false;
        } catch {}
      }
      return true;
    });
  };

  // ─── Template handlers ───────────────────────────────────────────────────
  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      // Ensure time format is HH:mm:ss (browser time input returns HH:mm)
      const formatTime = (time: string) => {
        if (!time) return '00:00:00';
        // If already in HH:mm:ss format, return as is
        if (time.split(':').length === 3) return time;
        // If in HH:mm format, add seconds
        return `${time}:00`;
      };
      
      const res = await shiftSchedulingService.createShiftTemplate({
        name: templateForm.name,
        start_time: formatTime(templateForm.start_time),
        end_time: formatTime(templateForm.end_time),
        break_duration_minutes: templateForm.break_duration_minutes,
        effective_from: templateForm.effective_from,
        recurrence_pattern: templateForm.recurrence_pattern,
        recurrence_days: templateForm.recurrence_days,
      });
      if (res.success) { setSuccessMessage('Shift template created successfully'); setShowTemplateModal(false); resetTemplateForm(); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed to create template');
    } catch (err: any) { setError(err.message || 'Failed to create template'); } finally { setLoading(false); }
  };

  const handleUpdateTemplate = async (e: React.FormEvent) => {
    e.preventDefault(); if (!editingTemplate) return; setLoading(true);
    try {
      // Ensure time format is HH:mm:ss (browser time input returns HH:mm)
      const formatTime = (time: string) => {
        if (!time) return '00:00:00';
        // If already in HH:mm:ss format, return as is
        if (time.split(':').length === 3) return time;
        // If in HH:mm format, add seconds
        return `${time}:00`;
      };
      
      const res = await shiftSchedulingService.updateShiftTemplate(editingTemplate.id, {
        ...templateForm,
        start_time: formatTime(templateForm.start_time),
        end_time: formatTime(templateForm.end_time),
      });
      if (res.success) { setSuccessMessage('Shift template updated'); setShowTemplateModal(false); setEditingTemplate(null); resetTemplateForm(); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed to update template');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleDeleteTemplate = async (id: number) => {
    if (!window.confirm('Delete this shift template?')) return; setLoading(true);
    try {
      const res = await shiftSchedulingService.deleteShiftTemplate(id);
      if (res.success) { setSuccessMessage('Template deleted'); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const resetTemplateForm = () => {
    setTemplateForm({ 
      name: '', 
      branch_id: null,
      start_time: '08:00:00', 
      end_time: '17:00:00', 
      break_duration_minutes: 60, 
      effective_from: new Date().toISOString().split('T')[0], 
      recurrence_pattern: 'weekly', 
      recurrence_days: '["monday","tuesday","wednesday","thursday","friday"]' 
    });
    setEditingTemplate(null);
  };

  const openEditTemplate = (t: ShiftTemplate) => {
    setEditingTemplate(t);
    setTemplateForm({ 
      name: t.name, 
      branch_id: t.branch_id || null,
      start_time: t.start_time, 
      end_time: t.end_time, 
      break_duration_minutes: t.break_duration_minutes, 
      recurrence_pattern: t.recurrence_pattern || 'weekly', 
      recurrence_days: t.recurrence_days || '["monday","tuesday","wednesday","thursday","friday"]' 
    });
    setShowTemplateModal(true);
  };

  // ─── Assignment handlers ─────────────────────────────────────────────────
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();

    // Get the selected template to extract its recurrence days
    const selectedTemplate = templates.find(t => t.id === assignmentForm.shift_template_id);

    // Build recurrence_days from assignmentForm OR from multiShiftDays (for multi-shift mode)
    let recurrenceDays: string | undefined;
    if (assignmentForm.recurrence_pattern === 'weekly') {
      if (isMultiShift && multiShiftDays.length > 0) {
        // Multi-shift mode: use the explicitly selected days from the checkbox UI
        recurrenceDays = JSON.stringify(multiShiftDays);
      } else if (assignmentForm.recurrence_days) {
        // Normal mode: use assignmentForm's recurrence_days
        recurrenceDays = typeof assignmentForm.recurrence_days === 'string'
          ? assignmentForm.recurrence_days
          : JSON.stringify(assignmentForm.recurrence_days);
      } else if (selectedTemplate?.recurrence_days) {
        // Fall back to template's recurrence_days
        recurrenceDays = selectedTemplate.recurrence_days;
      } else {
        // Default to Mon-Fri if nothing is specified
        recurrenceDays = JSON.stringify(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
      }
    }

    const conflict = detectConflict(
      assignmentForm.user_id,
      assignmentForm.effective_from,
      assignmentForm.effective_to || '',
      undefined,
      recurrenceDays,
      assignmentForm.recurrence_pattern
    );
    if (conflict) {
      setError('This employee already has an active shift assignment during this period. Please check the dates or use a different employee.');
      return;
    }
    setLoading(true);
    try {
      if (isMultiShift) {
        const template = templates.find(t => t.id === assignmentForm.shift_template_id);
        const daysStr = multiShiftDays.join(',');
        const res = await shiftSchedulingService.createShiftTiming({
          user_id: assignmentForm.user_id,
          shift_name: `${template?.name || 'Shift'} [${daysStr}]`,
          start_time: template?.start_time || '08:00:00',
          end_time: template?.end_time || '17:00:00',
          effective_from: assignmentForm.effective_from,
          effective_to: assignmentForm.effective_to || null,
          recurrence_pattern: 'weekly',
          recurrence_days: recurrenceDays ? JSON.parse(recurrenceDays) : undefined
        });
        if (res.success) {
          setSuccessMessage('Secondary shift assigned successfully');
          setShowAssignmentModal(false);
          resetAssignmentForm();
          loadData();
          setTimeout(() => setSuccessMessage(null), 3000);
        } else {
          setError(res.message || 'Failed to create secondary shift');
        }
        return;
      }

      const res = await shiftSchedulingService.assignShiftToEmployee({
        user_id: assignmentForm.user_id,
        shift_template_id: assignmentForm.shift_template_id,
        effective_from: assignmentForm.effective_from,
        effective_to: assignmentForm.effective_to || null,
        recurrence_pattern: assignmentForm.recurrence_pattern,
        recurrence_days: recurrenceDays ? JSON.parse(recurrenceDays) : undefined
      });
      if (res.success) {
        setSuccessMessage('Assignment created');
        setShowAssignmentModal(false);
        resetAssignmentForm();
        loadData();
        setTimeout(() => setSuccessMessage(null), 3000);
      }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleUpdateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssignment) return;

    // Get the selected template to extract its recurrence days
    const selectedTemplate = templates.find(t => t.id === assignmentForm.shift_template_id);
    
    // Build recurrence_days from multiShiftDays OR from assignmentForm OR from the selected template
    let recurrenceDays: string | undefined;
    if (assignmentForm.recurrence_pattern === 'weekly') {
      if (isMultiShift && multiShiftDays.length > 0) {
        recurrenceDays = JSON.stringify(multiShiftDays);
      } else if (assignmentForm.recurrence_days) {
        // Use assignmentForm's recurrence_days if set, otherwise use template's
        recurrenceDays = typeof assignmentForm.recurrence_days === 'string' 
          ? assignmentForm.recurrence_days 
          : JSON.stringify(assignmentForm.recurrence_days);
      } else if (selectedTemplate?.recurrence_days) {
        recurrenceDays = selectedTemplate.recurrence_days;
      } else {
        // Default to Mon-Fri if nothing is specified
        recurrenceDays = JSON.stringify(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
      }
    }

    const conflict = detectConflict(
      assignmentForm.user_id,
      assignmentForm.effective_from,
      assignmentForm.effective_to || '',
      editingAssignment.id,
      recurrenceDays,
      assignmentForm.recurrence_pattern
    );
    if (conflict) {
      setError('This employee already has another active shift assignment during this period. Please adjust the dates.');
      return;
    }

    setLoading(true);
    try {
      // Build update payload with only changed fields
      const updateData: any = {};

      // Only include fields that have meaningful values
      if (assignmentForm.shift_template_id && assignmentForm.shift_template_id !== 0) {
        updateData.shift_template_id = assignmentForm.shift_template_id;
      }
      if (assignmentForm.effective_from) {
        updateData.effective_from = assignmentForm.effective_from;
      }
      if (assignmentForm.effective_to !== undefined) {
        updateData.effective_to = assignmentForm.effective_to || null;
      }
      if (assignmentForm.assignment_type) {
        updateData.assignment_type = assignmentForm.assignment_type;
      }
      if (assignmentForm.recurrence_pattern !== undefined) {
        updateData.recurrence_pattern = assignmentForm.recurrence_pattern;
        if (assignmentForm.recurrence_pattern === 'weekly') {
          if (recurrenceDays) updateData.recurrence_days = JSON.parse(recurrenceDays);
        } else {
          updateData.recurrence_days = null;
          updateData.recurrence_day_of_week = null;
        }
      }

      console.log('[ShiftSchedulingView] Updating assignment with data:', updateData);

      const res = await shiftSchedulingService.updateEmployeeShiftAssignment(editingAssignment.id, updateData);
      if (res.success) {
        setSuccessMessage('Assignment updated successfully');
        setShowAssignmentModal(false);
        resetAssignmentForm();
        loadData();
        setTimeout(() => setSuccessMessage(null), 3000);
      }
      else setError(res.message || 'Failed to update');
    } catch (err: any) {
      console.error('[ShiftSchedulingView] Update error:', err);
      setError(err.response?.data?.message || err.message || 'Failed to update assignment');
    } finally { setLoading(false); }
  };

  const handleDeleteAssignment = async (id: number) => {
    if (!window.confirm('Delete this shift assignment?')) return;
    setLoading(true);
    try {
      const res = await shiftSchedulingService.deleteEmployeeShiftAssignment(id);
      if (res.success) {
        setSuccessMessage('Assignment deleted');
        loadData();
        setTimeout(() => setSuccessMessage(null), 3000);
      }
      else setError(res.message || 'Failed to delete');
    } catch (err: any) {
      setError(err.message || 'Failed to delete assignment');
    } finally { setLoading(false); }
  };

  const handleDeleteShiftTiming = async (id: number) => {
    if (!window.confirm('Delete this secondary shift?')) return;
    setLoading(true);
    try {
      const res = await shiftSchedulingService.deleteShiftTiming(id);
      if (res.success) {
        setSuccessMessage('Secondary shift deleted');
        loadData();
        setTimeout(() => setSuccessMessage(null), 3000);
      }
      else setError(res.message || 'Failed to delete');
    } catch (err: any) {
      setError(err.message || 'Failed to delete secondary shift');
    } finally { setLoading(false); }
  };

  // Open the assignment edit modal and populate the form with existing data
  const openEditAssignment = (assignment: EmployeeShiftAssignment) => {
    setEditingAssignment(assignment);

    // Parse recurrence_days if available
    const recurrenceDays = assignment.recurrence_days
      ? (typeof assignment.recurrence_days === 'string' ? assignment.recurrence_days : JSON.stringify(assignment.recurrence_days))
      : '';

    // Detect multi-shift: has recurrence_pattern 'weekly' with specific recurrence_days
    const isMulti = assignment.recurrence_pattern === 'weekly' && recurrenceDays;
    let multiDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    if (isMulti && recurrenceDays) {
      try {
        const parsed = JSON.parse(recurrenceDays);
        if (Array.isArray(parsed) && parsed.length > 0) {
          multiDays = parsed;
        }
      } catch (e) {
        // ignore
      }
    }

    setIsMultiShift(isMulti);
    setMultiShiftDays(multiDays);

    setAssignmentForm({
      user_id: assignment.user_id,
      shift_template_id: assignment.shift_template_id,
      effective_from: assignment.effective_from ? assignment.effective_from.split('T')[0] : new Date().toISOString().split('T')[0],
      effective_to: assignment.effective_to ? assignment.effective_to.split('T')[0] : '',
      assignment_type: assignment.assignment_type || 'permanent',
      recurrence_pattern: assignment.recurrence_pattern || 'none',
      recurrence_days: recurrenceDays || undefined,
      recurrence_day_of_week: assignment.recurrence_day_of_week || '',
      recurrence_end_date: assignment.recurrence_end_date || ''
    });

    setShowAssignmentModal(true);
  };

  // Open the view details modal for a regular assignment
  const openViewAssignment = (assignment: EmployeeShiftAssignment) => {
    setViewingItem({ type: 'assignment', data: assignment });
  };

  // Open the view details modal for a multi-shift (shift timing) entry
  const openViewShiftTiming = (timing: ShiftTiming) => {
    setViewingItem({ type: 'shiftTiming', data: timing });
  };

  const resetAssignmentForm = () => {
    setAssignmentForm({ 
      user_id: 0, 
      shift_template_id: 0, 
      effective_from: new Date().toISOString().split('T')[0], 
      effective_to: '', 
      assignment_type: 'permanent', 
      recurrence_pattern: 'none', 
      recurrence_days: undefined,
      recurrence_day_of_week: '', 
      recurrence_end_date: '' 
    });
    setEditingAssignment(null);
    setIsMultiShift(false);
    setMultiShiftDays(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
  };

  // Bulk Assign handlers
  const resetBulkAssignForm = () => {
    setBulkAssignSelectedUsers([]);
    setBulkAssignTemplate(null);
    setBulkAssignFromDate(new Date().toISOString().split('T')[0]);
    setBulkAssignAssignmentType('permanent');
    setBulkAssignSearchQuery('');
  };

  const handleBulkAssign = async () => {
    if (bulkAssignSelectedUsers.length === 0) {
      setError('Please select at least one staff member');
      return;
    }
    if (!bulkAssignTemplate) {
      setError('Please select a shift template');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Backend expects: { user_ids: number[], shift_template_id, effective_from, effective_to, assignment_type }
      const payload = {
        user_ids: bulkAssignSelectedUsers,
        shift_template_id: bulkAssignTemplate,
        effective_from: bulkAssignFromDate,
        effective_to: null,
        assignment_type: bulkAssignAssignmentType
      };

      console.log('Submitting bulk assignments:', { ...payload, user_ids: bulkAssignSelectedUsers.slice(0, 5), total: bulkAssignSelectedUsers.length });
      
      // Call the bulk assign API with the correct format
      const token = localStorage.getItem('authToken');
      if (!token) {
        throw new Error('Authentication token not found');
      }

      const response = await axios.post(
        `${API_ENDPOINT}/shift-scheduling/employee-shift-assignments/bulk`,
        payload,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          }
        }
      );

      const result = response.data;

      if (result.success) {
        setSuccessMessage(`Successfully assigned shifts to ${bulkAssignSelectedUsers.length} staff members`);
        setShowBulkAssignModal(false);
        resetBulkAssignForm();
        loadData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(result.message || 'Failed to assign shifts');
      }
    } catch (err: any) {
      console.error('Bulk assign error:', err);
      setError(err.response?.data?.message || err.message || 'An error occurred during bulk assignment');
    } finally {
      setLoading(false);
    }
  };

  // ─── Exception handlers ──────────────────────────────────────────────────
  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    if (exceptionForm.exception_type === 'branch_posting' && (!exceptionForm.destination_branch_id || !exceptionForm.new_start_time || !exceptionForm.new_end_time)) { setError('Branch posting requires a destination branch and start/end times.'); return; }
    if (exceptionForm.exception_type === 'site_work' && !exceptionForm.reason.trim()) { setError('Enter the approved site name or address for HR cross-checking.'); return; }
    setLoading(true);
    try {
      const res = await shiftSchedulingService.createShiftException(exceptionForm);
      if (res.success) { setSuccessMessage('Exception created'); setShowExceptionModal(false); resetExceptionForm(); loadData(); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleUpdateException = async (e: React.FormEvent) => {
    e.preventDefault(); if (!editingException) return; setLoading(true);
    try {
      const res = await shiftSchedulingService.updateShiftException(editingException.id, exceptionForm);
      if (res.success) { setSuccessMessage('Exception updated'); setShowExceptionModal(false); resetExceptionForm(); loadData(); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleDeleteException = async (id: number) => {
    if (!confirm('Delete this exception?')) return; setLoading(true);
    try {
      const res = await shiftSchedulingService.deleteShiftException(id);
      if (res.success) { setSuccessMessage('Exception deleted'); loadData(); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const resetExceptionForm = () => {
    setExceptionForm({ user_id: 0, exception_date: new Date().toISOString().split('T')[0], exception_type: 'special_schedule', new_start_time: '09:00:00', new_end_time: '17:00:00', new_break_duration_minutes: 60, reason: '', destination_branch_id: undefined, status: 'active' });
    setEditingException(null); setIsRecurringException(false); setBulkExceptionDates([]);
    setBulkExceptionConfig({ recurrence_pattern: 'weekly', recurrence_days: [], start_date: new Date().toISOString().split('T')[0], end_date: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] });
  };

  // ─── Exception type handlers ─────────────────────────────────────────────
  const [showExceptionTypeModal, setShowExceptionTypeModal] = useState(false);
  const [editingExceptionType, setEditingExceptionType] = useState<ExceptionType | null>(null);
  const [exceptionTypeForm, setExceptionTypeForm] = useState({ name: '', code: '', description: '', icon: 'AlertCircle', color: 'bg-gray-100 text-gray-700', default_start_time: '', default_end_time: '', default_break_duration: 60 });

  const resetExceptionTypeForm = () => { setExceptionTypeForm({ name: '', code: '', description: '', icon: 'AlertCircle', color: 'bg-gray-100 text-gray-700', default_start_time: '', default_end_time: '', default_break_duration: 60 }); setEditingExceptionType(null); };

  const handleCreateExceptionType = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true);
    try {
      const res = await exceptionTypeService.createExceptionType(exceptionTypeForm);
      if (res.success) { setSuccessMessage('Exception type created'); setShowExceptionTypeModal(false); resetExceptionTypeForm(); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleUpdateExceptionType = async (e: React.FormEvent) => {
    e.preventDefault(); if (!editingExceptionType) return; setLoading(true);
    try {
      const res = await exceptionTypeService.updateExceptionType(editingExceptionType.id, exceptionTypeForm);
      if (res.success) { setSuccessMessage('Exception type updated'); setShowExceptionTypeModal(false); resetExceptionTypeForm(); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleDeleteExceptionType = async (id: number) => {
    if (!confirm('Delete this exception type?')) return; setLoading(true);
    try {
      const res = await exceptionTypeService.deleteExceptionType(id);
      if (res.success) { setSuccessMessage('Exception type deleted'); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const handleToggleExceptionType = async (id: number) => {
    setLoading(true);
    try {
      const res = await exceptionTypeService.toggleExceptionTypeActive(id);
      if (res.success) { setSuccessMessage(`Type ${res.data.exceptionType.is_active ? 'activated' : 'deactivated'}`); loadData(); setTimeout(() => setSuccessMessage(null), 3000); }
      else setError(res.message || 'Failed');
    } catch (err: any) { setError(err.message || 'Failed'); } finally { setLoading(false); }
  };

  const openEditExceptionType = (type: ExceptionType) => {
    setEditingExceptionType(type);
    setExceptionTypeForm({ name: type.name, code: type.code, description: type.description || '', icon: type.icon, color: type.color, default_start_time: type.default_start_time || '', default_end_time: type.default_end_time || '', default_break_duration: type.default_break_duration });
    setShowExceptionTypeModal(true);
  };

  const calculateBulkExceptionDates = () => {
    try {
      const dates: Date[] = [];
      const start = new Date(bulkExceptionConfig.start_date);
      const end = new Date(bulkExceptionConfig.end_date);
      const sel = bulkExceptionConfig.recurrence_days;
      let cur = new Date(start);
      
      // Map short day names to full day names
      const dayMap: Record<string, string> = {
        'sun': 'sunday',
        'mon': 'monday',
        'tue': 'tuesday',
        'wed': 'wednesday',
        'thu': 'thursday',
        'fri': 'friday',
        'sat': 'saturday'
      };
      
      while (cur <= end) {
        const shortDay = cur.toLocaleDateString('en-US', { weekday: 'short' }).toLowerCase();
        const fullDay = dayMap[shortDay];
        if (bulkExceptionConfig.recurrence_pattern === 'daily' || sel.includes(fullDay)) {
          dates.push(new Date(cur));
        }
        cur.setDate(cur.getDate() + 1);
      }
      setBulkExceptionDates(dates);
      return dates;
    } catch (error) {
      console.error('[ShiftSchedulingView] Error calculating bulk exception dates:', error);
      setError('Invalid date range selected. Please check your start and end dates.');
      return [];
    }
  };

  const handleCreateBulkExceptions = async () => {
    if (!bulkExceptionDates.length) { setError('No dates selected.'); return; }
    setLoading(true);
    let ok = 0, fail = 0;
    try {
      for (const d of bulkExceptionDates) {
        try {
          const res = await shiftSchedulingService.createShiftException({ user_id: exceptionForm.user_id, exception_date: d.toISOString().split('T')[0], exception_type: exceptionForm.exception_type, new_start_time: exceptionForm.new_start_time, new_end_time: exceptionForm.new_end_time, new_break_duration_minutes: exceptionForm.new_break_duration_minutes, reason: exceptionForm.reason, destination_branch_id: exceptionForm.destination_branch_id, status: exceptionForm.status });
          if (res.success) ok++; else fail++;
        } catch { fail++; }
      }
      setSuccessMessage(`Created ${ok} exception${ok !== 1 ? 's' : ''}${fail ? ` (${fail} failed)` : ''}`);
      setShowExceptionModal(false); resetExceptionForm(); loadData(); setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) { setError(`Failed: ${err.message}`); } finally { setLoading(false); }
  };

  const toggleBulkExceptionDay = (day: string) => setBulkExceptionConfig(prev => ({ ...prev, recurrence_days: prev.recurrence_days.includes(day) ? prev.recurrence_days.filter(d => d !== day) : [...prev.recurrence_days, day] }));
  const hasBulkExceptionDay = (day: string) => bulkExceptionConfig.recurrence_days.includes(day);

  const stats = useMemo(() => {
    const ta = templates.length;
    const aa = templates.filter(t => !t.recurrence_pattern || t.recurrence_pattern === 'weekly').length;
    const tAsg = assignments.length;
    const aAsg = assignments.filter(a => a.status === 'active').length;
    const avg = ta > 0 ? (templates.reduce((s, t) => s + (calculateHours(t.start_time, t.end_time, t.break_duration_minutes) || 0), 0) / ta).toFixed(1) : 0;
    const cov = staffMembers.length > 0 ? Math.round((aAsg / staffMembers.length) * 100) : 0;
    return { totalTemplates: ta, activeTemplates: aa, totalAssignments: tAsg, activeAssignments: aAsg, avgHours: avg, coverageRate: cov };
  }, [templates, assignments, staffMembers]);

  // ─── Avatar helper ───────────────────────────────────────────────────────
  const avatarColors = ['#1e40af','#0369a1','#059669','#7c3aed','#b45309','#be185d'];
  const avatarBg = (name: string) => avatarColors[(name?.charCodeAt(0) || 0) % avatarColors.length];
  const initials = (name: string) => name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || '?';

  // ─── Shared UI primitives ────────────────────────────────────────────────
  const StatCard = ({ icon: Icon, label, value, accent, pale }: any) => (
    <div style={statCard(accent, pale)}
      onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 16px rgba(15,23,42,0.1)'; (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-1px)'; }}
      onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = (card as any).boxShadow; (e.currentTarget as HTMLDivElement).style.transform = 'none'; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '10px', background: `${accent}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={18} color={accent} />
        </div>
        <div>
          <p style={{ fontSize: '0.72rem', fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em', margin: 0 }}>{label}</p>
          <p style={{ fontSize: '1.5rem', fontWeight: 800, color: colors.textPrimary, margin: '0.1rem 0 0', lineHeight: 1 }}>{value}</p>
        </div>
      </div>
    </div>
  );

  const Avatar = ({ name }: { name: string }) => (
    <div style={{ width: '2.25rem', height: '2.25rem', borderRadius: '50%', background: avatarBg(name), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.72rem', fontWeight: 700, flexShrink: 0, letterSpacing: '0.03em' }}>
      {initials(name)}
    </div>
  );

  const DayPill = ({ day, active, onClick }: { day: string; active: boolean; onClick: () => void }) => (
    <button type="button" onClick={onClick} style={{ padding: '0.35rem 0.7rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600, border: active ? 'none' : `1.5px solid ${colors.border}`, background: active ? colors.primary : colors.surface, color: active ? '#fff' : colors.textSecondary, cursor: 'pointer', transition: 'all 0.12s', fontFamily: 'inherit' }}>
      {dayLabels[day as keyof typeof dayLabels]}
    </button>
  );

  const StatusDot = ({ status }: { status: string }) => {
    const map: Record<string, [string, string, string]> = {
      active:   [colors.success, colors.successPale, colors.successBorder],
      pending:  [colors.warning, colors.warningPale, colors.warningBorder],
      inactive: [colors.textMuted, colors.surfaceMuted, colors.border],
      expired:  [colors.danger,  colors.dangerPale,  colors.dangerBorder],
    };
    const [dot, bg, border] = map[status] || map.inactive;
    return (
      <span style={{ ...badge(bg, dot), border: `1px solid ${border}` }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot, display: 'inline-block', flexShrink: 0 }} />
        {status}
      </span>
    );
  };

  // ─── Table wrapper ───────────────────────────────────────────────────────
  const TableWrap = ({ children }: { children: React.ReactNode }) => (
    <div style={{ ...card, overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
          {children}
        </table>
      </div>
    </div>
  );

  const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
    <th style={{ padding: '0.75rem 1rem', textAlign: right ? 'right' : 'left', fontSize: '0.72rem', fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em', background: colors.surfaceAlt, borderBottom: `1px solid ${colors.border}`, whiteSpace: 'nowrap' }}>
      {children}
    </th>
  );

  const Td = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
    <td style={{ padding: '0.85rem 1rem', textAlign: right ? 'right' : 'left', borderBottom: `1px solid ${colors.border}`, verticalAlign: 'middle', color: colors.textPrimary }}>
      {children}
    </td>
  );

  const EmptyState = ({ icon: Icon, title, sub, action }: any) => (
    <tr>
      <td colSpan={20} style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <div style={{ width: '4rem', height: '4rem', borderRadius: '50%', background: colors.primaryPale, border: `1px solid ${colors.primaryBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
          <Icon size={22} color={colors.primary} />
        </div>
        <p style={{ fontWeight: 600, color: colors.textPrimary, margin: '0 0 0.3rem' }}>{title}</p>
        <p style={{ fontSize: '0.8rem', color: colors.textMuted, margin: '0 0 1.25rem' }}>{sub}</p>
        {action}
      </td>
    </tr>
  );

  const LoadingRow = () => (
    <tr>
      <td colSpan={20} style={{ padding: '4rem 1rem', textAlign: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', color: colors.textMuted }}>
          <RotateCcw size={16} style={{ animation: 'spin 1s linear infinite' }} color={colors.primary} />
          <span style={{ fontSize: '0.875rem' }}>Loading…</span>
        </div>
      </td>
    </tr>
  );

  // ─── Tabs ────────────────────────────────────────────────────────────────
  // Templates/Assignments tabs hidden — everyone follows their branch's working
  // hours now (see shift-scheduling.service.ts), not individual shift setups.
  // Not deleted, just excluded from the tab list, so this can be restored.
  const tabs: { key: typeof activeTab; label: string; icon: React.ElementType }[] = [
    // { key: 'templates',   label: 'Templates',       icon: Settings    },
    // { key: 'assignments', label: 'Assignments',      icon: Users       },
    { key: 'exceptions',  label: 'Exceptions',       icon: AlertCircle },
    { key: 'types',       label: 'Exception Types',  icon: Settings    },
  ];

  // ─── Render tabs ─────────────────────────────────────────────────────────

  const renderTemplatesTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Info Box */}
      <div style={{ padding: '1rem', background: colors.primaryPale, border: `1px solid ${colors.primaryBorder}`, borderRadius: '8px' }}>
        <p style={{ margin: 0, fontSize: '0.85rem', color: colors.textPrimary, lineHeight: 1.5 }}>
          <strong>What this does:</strong> Create reusable shift patterns (e.g., "Morning Shift 8am-6:30pm"). 
          Templates save time when assigning the same schedule to multiple staff.
        </p>
      </div>
      
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: colors.textPrimary }}>Shift Templates</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: colors.textMuted }}>Reusable shift patterns for your organisation</p>
        </div>
        <button style={btnPrimary} onClick={() => { resetTemplateForm(); setShowTemplateModal(true); }}
          onMouseEnter={e => (e.currentTarget.style.background = '#1d3a9e')}
          onMouseLeave={e => (e.currentTarget.style.background = colors.primary)}>
          <Plus size={15} /> New Template
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px,1fr))', gap: '0.75rem' }}>
        <StatCard icon={Settings}     label="Total Templates"  value={stats.totalTemplates}  accent={colors.primary}  pale={colors.primaryPale} />
        <StatCard icon={CheckCircle}  label="Active"           value={stats.activeTemplates} accent={colors.success}  pale={colors.successPale} />
        <StatCard icon={Timer}        label="Avg Hours / Day"  value={`${stats.avgHours}h`}  accent={colors.purple}   pale={colors.purplePale}  />
        <StatCard icon={Users}        label="In Use"           value={templates.reduce((s, t) => s + (t.assignmentCount || 0), 0)} accent={colors.accent} pale={colors.accentPale} />
      </div>

      <TableWrap>
        <thead>
          <tr>
            <Th>Template</Th>
            <Th>Branch</Th>
            <Th>Break</Th>
            <Th>Pattern</Th>
            <Th>Days</Th>
            <Th>Usage</Th>
            <Th right>Actions</Th>
          </tr>
        </thead>
        <tbody>
          {loading ? <LoadingRow /> : templates.length === 0 ? (
            <EmptyState icon={Settings} title="No templates yet" sub="Create your first shift template to get started"
              action={<button style={btnPrimary} onClick={() => { resetTemplateForm(); setShowTemplateModal(true); }}><Plus size={14} /> Create Template</button>} />
          ) : templates.map(t => {
            const st = getShiftType(t.start_time, t.end_time);
            const Icon = st.icon;
            const branch = branches.find(b => b.id === t.branch_id);
            return (
              <tr key={t.id} style={{ transition: 'background 0.1s' }}
                onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)}
                onMouseLeave={e => (e.currentTarget.style.background = '')}>
                <Td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '2.25rem', height: '2.25rem', borderRadius: '8px', background: st.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon size={14} color={st.color} />
                    </div>
                    <div>
                      <p style={{ margin: 0, fontWeight: 600, color: colors.textPrimary }}>{t.name}</p>
                      <span style={{ fontSize: '0.72rem', color: colors.textMuted, marginTop: 2, display: 'block' }}>{t.start_time?.substring(0, 5)} – {t.end_time?.substring(0, 5)}</span>
                    </div>
                  </div>
                </Td>
                <Td>
                  {branch ? (
                    <span style={{ fontSize: '0.8rem', color: colors.textSecondary, fontWeight: 500 }}>{branch.name}</span>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: colors.textMuted, fontStyle: 'italic' }}>Global</span>
                  )}
                </Td>
                <Td>
                  <span style={{ fontSize: '0.8rem', color: colors.textSecondary }}>{t.break_duration_minutes} min</span>
                </Td>
                <Td>
                  <span style={badge(colors.purplePale, colors.purple)}>{t.recurrence_pattern || 'None'}</span>
                </Td>
                <Td>
                  {t.recurrence_days ? (
                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                      {(() => { try { const days = JSON.parse(t.recurrence_days); return Array.isArray(days) ? days.map((d: string) => <span key={d} style={{ padding: '0.15rem 0.45rem', background: colors.surfaceMuted, borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600, color: colors.textSecondary, border: `1px solid ${colors.border}` }}>{d.substring(0, 3)}</span>) : <span style={{ color: colors.textMuted, fontSize: '0.8rem' }}>—</span>; } catch { return <span style={{ color: colors.textMuted, fontSize: '0.8rem' }}>—</span>; } })()}
                    </div>
                  ) : <span style={{ color: colors.textMuted, fontSize: '0.8rem' }}>—</span>}
                </Td>
                <Td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <div style={{ width: '80px', height: '5px', background: colors.surfaceMuted, borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${Math.min((t.assignmentCount || 0) * 10, 100)}%`, background: `linear-gradient(90deg, ${colors.primary}, ${colors.primaryLight})`, borderRadius: '99px' }} />
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: colors.textSecondary }}>{t.assignmentCount || 0}</span>
                  </div>
                </Td>
                <Td right>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                    <button style={{ ...btnGhost, color: colors.success, padding: '0.4rem 0.6rem', border: `1px solid ${colors.successBorder}`, borderRadius: '6px', background: colors.successPale }} onClick={() => openEditTemplate(t)}>
                      <Edit3 size={13} />
                    </button>
                    <button style={{ ...btnGhost, color: colors.danger, padding: '0.4rem 0.6rem', border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', background: colors.dangerPale }} onClick={() => handleDeleteTemplate(t.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </TableWrap>
    </div>
  );

  const renderAssignmentsTab = () => {
    // Filter assignments based on selected filters
    const filteredAssignments = assignments.filter(a => {
      const staff = staffMembers.find(s => s.id === a.user_id);
      
      // Employee filter
      if (assignmentFilters.employee && a.user_id.toString() !== assignmentFilters.employee) {
        return false;
      }
      
      // Department filter
      if (assignmentFilters.department && staff?.department !== assignmentFilters.department) {
        return false;
      }
      
      // Branch filter
      if (assignmentFilters.branch) {
        const branch = branches.find(b => b.id === parseInt(assignmentFilters.branch));
        if (staff?.branch_id !== branch?.id) {
          return false;
        }
      }
      
      // Status filter
      if (assignmentFilters.status !== 'all' && a.status !== assignmentFilters.status) {
        return false;
      }
      
      return true;
    });

    // Get unique departments and branches for filter dropdowns
    const departments = [...new Set(staffMembers.map(s => s.department).filter(Boolean))];
    const branchesList = branches;

    return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Info Box */}
      <div style={{ padding: '1rem', background: colors.purplePale, border: `1px solid ${colors.purpleBorder}`, borderRadius: '8px' }}>
        <p style={{ margin: 0, fontSize: '0.85rem', color: colors.textPrimary, lineHeight: 1.5 }}>
          <strong>What this does:</strong> Assign shift templates to staff members.
          Use <strong>Bulk Assign</strong> to assign the same shift to multiple staff at once.
          Assignments determine when staff should clock in/out and are used to calculate late arrivals.
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: colors.textPrimary }}>Employee Assignments</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: colors.textMuted }}>Assign shift templates to your team members</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button style={btnPrimary} onClick={() => { resetAssignmentForm(); setShowAssignmentModal(true); }}
            onMouseEnter={e => (e.currentTarget.style.background = '#1d3a9e')}
            onMouseLeave={e => (e.currentTarget.style.background = colors.primary)}>
            <Plus size={15} /> New Assignment
          </button>
          <button style={btnOutline} onClick={() => { setShowBulkAssignModal(true); }}
            onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)}>
            <Users size={15} /> Bulk Assign
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ ...card, padding: '1rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'flex-end' }}>
        {/* Employee Filter */}
        <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
          <label style={labelStyle}>Employee</label>
          <select
            style={inputStyle}
            value={assignmentFilters.employee}
            onChange={e => setAssignmentFilters({ ...assignmentFilters, employee: e.target.value })}
          >
            <option value="">All Employees</option>
            {staffMembers.map(s => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        {/* Department Filter */}
        <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
          <label style={labelStyle}>Department</label>
          <select
            style={inputStyle}
            value={assignmentFilters.department}
            onChange={e => setAssignmentFilters({ ...assignmentFilters, department: e.target.value })}
          >
            <option value="">All Departments</option>
            {departments.map(dept => (
              <option key={dept} value={dept}>{dept}</option>
            ))}
          </select>
        </div>

        {/* Branch Filter */}
        <div style={{ flex: '1 1 200px', minWidth: '180px' }}>
          <label style={labelStyle}>Branch</label>
          <select
            style={inputStyle}
            value={assignmentFilters.branch}
            onChange={e => setAssignmentFilters({ ...assignmentFilters, branch: e.target.value })}
          >
            <option value="">All Branches</option>
            {branchesList.map(b => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        {/* Status Filter */}
        <div style={{ flex: '1 1 150px', minWidth: '150px' }}>
          <label style={labelStyle}>Status</label>
          <select
            style={inputStyle}
            value={assignmentFilters.status}
            onChange={e => setAssignmentFilters({ ...assignmentFilters, status: e.target.value })}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {/* Clear Filters */}
        <button
          type="button"
          style={{ ...btnOutline, padding: '0.5rem 0.875rem', marginBottom: '0' }}
          onClick={() => setAssignmentFilters({ employee: '', department: '', branch: '', status: 'all' })}
          onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)}
        >
          <X size={14} /> Clear
        </button>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px,1fr))', gap: '0.75rem' }}>
        <StatCard icon={Users} label="Total Assignments" value={filteredAssignments.length} accent={colors.primary} pale={colors.primaryPale} />
        <StatCard icon={Zap} label="Multi-Shift" value={shiftTimings.filter(t => t.user_id).length} accent={colors.purple} pale={colors.purplePale} />
        <StatCard icon={CheckCircle} label="Active" value={filteredAssignments.filter(a => a.status === 'active').length} accent={colors.success} pale={colors.successPale} />
        <StatCard icon={AlertCircle} label="Pending" value={filteredAssignments.filter(a => a.status === 'pending').length} accent={colors.warning} pale={colors.warningPale} />
        <StatCard icon={Timer} label="Coverage" value={`${staffMembers.filter(s => filteredAssignments.some(a => a.user_id === s.id && a.status === 'active')).length}/${staffMembers.length}`} accent={colors.purple} pale={colors.purplePale} />
      </div>

      <TableWrap>
        <thead>
          <tr>
            <Th>Employee</Th>
            <Th>Shift</Th>
            <Th>Period</Th>
            <Th>Type</Th>
            <Th>Status</Th>
            <Th right>Actions</Th>
          </tr>
        </thead>
        <tbody>
          {loading ? <LoadingRow /> : filteredAssignments.length === 0 ? (
            <EmptyState 
              icon={Users} 
              title={assignments.length === 0 ? "No assignments yet" : "No matching assignments"} 
              sub={assignments.length === 0 ? "Assign shifts to employees to get started" : "Try adjusting your filters"} 
              action={assignments.length === 0 ? (
                <button style={btnPrimary} onClick={() => { resetAssignmentForm(); setShowAssignmentModal(true); }}>
                  <Plus size={14} /> Create Assignment
                </button>
              ) : (
                <button 
                  style={btnOutline} 
                  onClick={() => setAssignmentFilters({ employee: '', department: '', branch: '', status: 'all' })}
                >
                  <X size={14} /> Clear Filters
                </button>
              )}
            />
          ) : (
            <>
              {filteredAssignments.map(a => {
                const tmpl = templates.find(t => t.id === a.shift_template_id);
                const staff = staffMembers.find(s => s.id === a.user_id);
                const st = tmpl ? getShiftType(tmpl.start_time, tmpl.end_time) : null;
                const Icon = st?.icon || Clock;
                const typeColors: Record<string, [string, string]> = { permanent: [colors.primaryPale, colors.primary], temporary: [colors.accentPale, colors.accent], rotating: [colors.purplePale, colors.purple] };
                const [tBg, tC] = typeColors[a.assignment_type] || typeColors.permanent;
                return (
                  <tr key={`a-${a.id}`} onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                    <Td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <Avatar name={staff?.name || a.user_name || '?'} />
                        <div>
                          <p style={{ margin: 0, fontWeight: 600, color: colors.textPrimary }}>{staff?.name || a.user_name || `User ${a.user_id}`}</p>
                          <p style={{ margin: 0, fontSize: '0.72rem', color: colors.textMuted }}>{staff?.email || staff?.department || 'Staff Member'}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div style={{ width: '2rem', height: '2rem', borderRadius: '6px', background: st?.bg || colors.surfaceMuted, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Icon size={12} color={st?.color || colors.textMuted} />
                        </div>
                        <div>
                          <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: colors.textPrimary }}>{tmpl?.name || a.template_name || `Template ${a.shift_template_id}`}</p>
                          <p style={{ margin: 0, fontSize: '0.72rem', color: colors.textMuted }}>{tmpl ? `${tmpl.start_time?.substring(0, 5)} – ${tmpl.end_time?.substring(0, 5)}` : ''}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <span style={{ fontSize: '0.78rem', color: colors.textSecondary, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors.success, display: 'inline-block' }} />
                          {new Date(a.effective_from).toLocaleDateString()}
                        </span>
                        {a.effective_to ? (
                          <span style={{ fontSize: '0.78rem', color: colors.textSecondary, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors.danger, display: 'inline-block' }} />
                            {new Date(a.effective_to).toLocaleDateString()}
                          </span>
                        ) : <span style={badge(colors.successPale, colors.success)}>Ongoing</span>}
                      </div>
                    </Td>
                    <Td><span style={badge(tBg, tC)}>{a.assignment_type}</span></Td>
                    <Td><StatusDot status={a.status} /></Td>
                    <Td right>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                        <button style={{ ...btnGhost, color: colors.primary, padding: '0.4rem 0.6rem', border: `1px solid ${colors.primaryBorder}`, borderRadius: '6px', background: colors.primaryPale }} onClick={() => openViewAssignment(a)} title="View Details">
                          <Clock size={13} />
                        </button>
                        <button style={{ ...btnGhost, color: colors.success, padding: '0.4rem 0.6rem', border: `1px solid ${colors.successBorder}`, borderRadius: '6px', background: colors.successPale }} onClick={() => openEditAssignment(a)}>
                          <Edit3 size={13} />
                        </button>
                        <button style={{ ...btnGhost, color: colors.danger, padding: '0.4rem 0.6rem', border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', background: colors.dangerPale }} onClick={() => handleDeleteAssignment(a.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </Td>
                  </tr>
                );
              })}
              {/* Multi-Shift (Shift Timing) Entries */}
              {shiftTimings.filter(t => t.user_id).map(t => {
                const staff = staffMembers.find(s => s.id === t.user_id);
                // Parse the shift_name to extract days if it has [days] pattern
                const dayMatch = t.shift_name.match(/\[(.*?)\]/);
                const daysLabel = dayMatch ? dayMatch[1] : '';
                const baseName = dayMatch ? t.shift_name.replace(/\[.*?\]\s*/, '') : t.shift_name;
                return (
                  <tr key={`st-${t.id}`} style={{ background: colors.purplePale }} onMouseEnter={e => (e.currentTarget.style.background = colors.purpleBorder)} onMouseLeave={e => (e.currentTarget.style.background = colors.purplePale)}>
                    <Td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <Avatar name={staff?.name || '?'} />
                        <div>
                          <p style={{ margin: 0, fontWeight: 600, color: colors.textPrimary }}>{staff?.name || `User ${t.user_id}`}</p>
                          <p style={{ margin: 0, fontSize: '0.72rem', color: colors.textMuted }}>Multi-Shift</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div style={{ width: '2rem', height: '2rem', borderRadius: '6px', background: colors.purplePale, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Zap size={12} color={colors.purple} />
                        </div>
                        <div>
                          <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: colors.textPrimary }}>{baseName}</p>
                          <p style={{ margin: 0, fontSize: '0.72rem', color: colors.purple }}>{t.start_time?.substring(0, 5)} – {t.end_time?.substring(0, 5)}{daysLabel ? ` · ${daysLabel}` : ''}</p>
                        </div>
                      </div>
                    </Td>
                    <Td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <span style={{ fontSize: '0.78rem', color: colors.textSecondary, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors.success, display: 'inline-block' }} />
                          {new Date(t.effective_from).toLocaleDateString()}
                        </span>
                        {t.effective_to ? (
                          <span style={{ fontSize: '0.78rem', color: colors.textSecondary, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: colors.danger, display: 'inline-block' }} />
                            {new Date(t.effective_to).toLocaleDateString()}
                          </span>
                        ) : <span style={badge(colors.purplePale, colors.purple)}>Ongoing</span>}
                      </div>
                    </Td>
                    <Td><span style={badge(colors.purplePale, colors.purple)}>multi-shift</span></Td>
                    <Td><StatusDot status="active" /></Td>
                    <Td right>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                        <button style={{ ...btnGhost, color: colors.primary, padding: '0.4rem 0.6rem', border: `1px solid ${colors.primaryBorder}`, borderRadius: '6px', background: colors.primaryPale }} onClick={() => openViewShiftTiming(t)} title="View Details">
                          <Clock size={13} />
                        </button>
                        <button style={{ ...btnGhost, color: colors.danger, padding: '0.4rem 0.6rem', border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', background: colors.dangerPale }} onClick={() => handleDeleteShiftTiming(t.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </>
          )}
        </tbody>
      </TableWrap>
    </div>
  );
  };

  const renderExceptionsTab = () => {
    const filtered = exceptionFilter === 'all' ? exceptions : exceptions.filter(ex => ex.status === exceptionFilter);
    const exStats = { total: exceptions.length, active: exceptions.filter(e => e.status === 'active').length, pending: exceptions.filter(e => e.status === 'pending').length };
    const exTypeMap: Record<string, [string, string]> = {
      early_release:   [colors.accentPale, colors.accent],
      late_start:      [colors.primaryPale, colors.primary],
      day_off:         [colors.dangerPale, colors.danger],
      special_schedule:[colors.purplePale, colors.purple],
      holiday_work:    [colors.successPale, colors.success],
    };
    const totalPages = Math.ceil(filtered.length / exceptionPageSize);
    const paginated = filtered.slice((exceptionPage - 1) * exceptionPageSize, exceptionPage * exceptionPageSize);
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Info Box */}
        <div style={{ padding: '1rem', background: colors.accentPale, border: `1px solid ${colors.accentBorder}`, borderRadius: '8px' }}>
          <p style={{ margin: 0, fontSize: '0.85rem', color: colors.textPrimary, lineHeight: 1.5 }}>
            <strong>What this does:</strong> Create one-time schedule overrides (e.g., "John leaves early every Monday" or "Sarah works Sunday").
            Use <strong>Bulk Exception Creation</strong> toggle to create recurring exceptions for multiple weeks at once.
          </p>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: colors.textPrimary }}>Shift Exceptions</h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: colors.textMuted }}>One-time schedule overrides for specific dates</p>
          </div>
          <button style={btnPrimary} onClick={() => { resetExceptionForm(); setShowExceptionModal(true); }}
            onMouseEnter={e => (e.currentTarget.style.background = '#1d3a9e')}
            onMouseLeave={e => (e.currentTarget.style.background = colors.primary)}>
            <Plus size={15} /> Add Exception
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px,1fr))', gap: '0.75rem' }}>
          <StatCard icon={Calendar}    label="Total"   value={exStats.total}   accent={colors.primary} pale={colors.primaryPale} />
          <StatCard icon={CheckCircle} label="Active"  value={exStats.active}  accent={colors.success} pale={colors.successPale} />
          <StatCard icon={AlertCircle} label="Pending" value={exStats.pending} accent={colors.warning}  pale={colors.warningPale} />
        </div>

        {/* Filter pills */}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {(['all', 'active', 'pending'] as const).map(f => (
            <button key={f} onClick={() => { setExceptionFilter(f); setExceptionPage(1); }}
              style={{ padding: '0.4rem 1rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: 600, border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'all 0.12s', background: exceptionFilter === f ? colors.primary : colors.surfaceMuted, color: exceptionFilter === f ? '#fff' : colors.textSecondary, boxShadow: exceptionFilter === f ? `0 1px 3px rgba(30,64,175,0.25)` : 'none' }}>
              {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
              <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', opacity: 0.75 }}>
                {f === 'all' ? exStats.total : f === 'active' ? exStats.active : exStats.pending}
              </span>
            </button>
          ))}
        </div>

        <Pagination
          currentPage={exceptionPage}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={exceptionPageSize}
          onPageChange={setExceptionPage}
          itemLabel="exceptions"
        />

        <TableWrap>
          <thead>
            <tr>
              <Th>Employee</Th>
              <Th>Date</Th>
              <Th>Type</Th>
              <Th>New Hours</Th>
              <Th>Reason</Th>
              <Th>Status</Th>
              <Th right>Actions</Th>
            </tr>
          </thead>
          <tbody>
            {loading ? <LoadingRow /> : filtered.length === 0 ? (
              <EmptyState icon={Calendar} title={exceptionFilter === 'all' ? 'No exceptions found' : `No ${exceptionFilter} exceptions`} sub={exceptionFilter === 'all' ? 'Create the first exception to get started' : 'Try switching filter'} />
            ) : paginated.map(ex => {
              const staff = staffMembers.find(s => s.id === ex.user_id);
              const [eBg, eC] = exTypeMap[ex.exception_type] || [colors.surfaceMuted, colors.textSecondary];
              return (
                <tr key={ex.id} onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)} onMouseLeave={e => (e.currentTarget.style.background = '')}>
                  <Td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <Avatar name={staff?.name || ex.user_name || '?'} />
                      <div>
                        <p style={{ margin: 0, fontWeight: 600, color: colors.textPrimary }}>{staff?.name || ex.user_name || `User ${ex.user_id}`}</p>
                        <p style={{ margin: 0, fontSize: '0.72rem', color: colors.textMuted }}>{staff?.department || 'Staff Member'}</p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Calendar size={13} color={colors.textMuted} />
                      <span style={{ fontSize: '0.8rem', fontWeight: 500, color: colors.textPrimary }}>
                        {new Date(ex.exception_date).toLocaleDateString('en-KE', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  </Td>
                  <Td><span style={badge(eBg, eC)}>{ex.exception_type.replace(/_/g, ' ')}</span></Td>
                  <Td>
                    <div>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: colors.textPrimary }}>{ex.new_start_time?.substring(0, 5)} – {ex.new_end_time?.substring(0, 5)}</span>
                      {ex.new_break_duration_minutes && <p style={{ margin: '0.1rem 0 0', fontSize: '0.7rem', color: colors.textMuted }}>{ex.new_break_duration_minutes} min break</p>}
                    </div>
                  </Td>
                  <Td><p style={{ margin: 0, fontSize: '0.8rem', color: colors.textSecondary, maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ex.reason}</p></Td>
                  <Td><StatusDot status={ex.status} /></Td>
                  <Td right>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                      <button style={{ ...btnGhost, color: colors.success, padding: '0.4rem 0.6rem', border: `1px solid ${colors.successBorder}`, borderRadius: '6px', background: colors.successPale }}
                onClick={() => { setEditingException(ex); setExceptionForm({ user_id: ex.user_id, exception_date: ex.exception_date, exception_type: ex.exception_type, new_start_time: ex.new_start_time, new_end_time: ex.new_end_time, new_break_duration_minutes: ex.new_break_duration_minutes || 60, reason: ex.reason, destination_branch_id: ex.destination_branch_id || undefined, status: ex.status }); setShowExceptionModal(true); }}>
                        <Edit3 size={13} />
                      </button>
                      <button style={{ ...btnGhost, color: colors.danger, padding: '0.4rem 0.6rem', border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', background: colors.dangerPale }} onClick={() => handleDeleteException(ex.id)}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
      </div>
    );
  };

  const renderTypesTab = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Info Box */}
      <div style={{ padding: '1rem', background: colors.successPale, border: `1px solid ${colors.successBorder}`, borderRadius: '8px' }}>
        <p style={{ margin: 0, fontSize: '0.85rem', color: colors.textPrimary, lineHeight: 1.5 }}>
          <strong>What this does:</strong> Create custom exception categories (e.g., "Medical Appointment", "Training", "Remote Work").
          System types (Late Start, Early Release, Day Off) cannot be deleted. Add custom types to categorize exceptions for reporting.
        </p>
      </div>
      
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: colors.textPrimary }}>Exception Types</h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: colors.textMuted }}>Manage custom exception types for shift exceptions</p>
        </div>
        <button style={btnPrimary} onClick={() => { resetExceptionTypeForm(); setShowExceptionTypeModal(true); }}
          onMouseEnter={e => (e.currentTarget.style.background = '#1d3a9e')}
          onMouseLeave={e => (e.currentTarget.style.background = colors.primary)}>
          <Plus size={15} /> New Type
        </button>
      </div>

      <TableWrap>
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Code</Th>
            <Th>Description</Th>
            <Th>Default Times</Th>
            <Th>Status</Th>
            <Th right>Actions</Th>
          </tr>
        </thead>
        <tbody>
          {exceptionTypes.length === 0 ? (
            <EmptyState icon={Settings} title="No exception types" sub="Create your first exception type"
              action={<button style={btnPrimary} onClick={() => { resetExceptionTypeForm(); setShowExceptionTypeModal(true); }}><Plus size={14} /> Create First Type</button>} />
          ) : exceptionTypes.map(type => (
            <tr key={type.id} onMouseEnter={e => (e.currentTarget.style.background = colors.surfaceAlt)} onMouseLeave={e => (e.currentTarget.style.background = '')}>
              <Td>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <span className={type.color} style={{ padding: '0.2rem 0.6rem', borderRadius: '6px', fontSize: '0.8rem', fontWeight: 600 }}>{type.name}</span>
                  {type.is_system && <span style={{ fontSize: '0.68rem', color: colors.textMuted, fontStyle: 'italic' }}>system</span>}
                </div>
              </Td>
              <Td><code style={{ fontSize: '0.78rem', background: colors.surfaceMuted, padding: '0.15rem 0.45rem', borderRadius: '4px', color: colors.purple, fontFamily: 'monospace' }}>{type.code}</code></Td>
              <Td><span style={{ fontSize: '0.8rem', color: colors.textSecondary }}>{type.description || '—'}</span></Td>
              <Td>
                <span style={{ fontSize: '0.8rem', color: colors.textSecondary }}>
                  {type.default_start_time && type.default_end_time ? `${type.default_start_time.substring(0,5)} – ${type.default_end_time.substring(0,5)}` : '—'}
                </span>
              </Td>
              <Td>
                <button
                  style={{ ...badge(type.is_active ? colors.successPale : colors.surfaceMuted, type.is_active ? colors.success : colors.textMuted), border: `1px solid ${type.is_active ? colors.successBorder : colors.border}`, cursor: type.is_system ? 'default' : 'pointer', transition: 'all 0.12s' }}
                  onClick={() => !type.is_system && handleToggleExceptionType(type.id)}
                  disabled={type.is_system}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: type.is_active ? colors.success : colors.textMuted, display: 'inline-block' }} />
                  {type.is_active ? 'Active' : 'Inactive'}
                </button>
              </Td>
              <Td right>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                  <button style={{ ...btnGhost, color: colors.success, padding: '0.4rem 0.6rem', border: `1px solid ${colors.successBorder}`, borderRadius: '6px', background: colors.successPale }} onClick={() => openEditExceptionType(type)}>
                    <Edit3 size={13} />
                  </button>
                  {!type.is_system && (
                    <button style={{ ...btnGhost, color: colors.danger, padding: '0.4rem 0.6rem', border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', background: colors.dangerPale }} onClick={() => handleDeleteExceptionType(type.id)}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
    </div>
  );

  // ─── Main render ─────────────────────────────────────────────────────────
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', fontFamily: "'Geist', 'DM Sans', system-ui, sans-serif" }}>
      {/* Inline keyframe for spin */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Toast messages */}
      {successMessage && (
        <div style={{ padding: '0.875rem 1.1rem', background: colors.successPale, border: `1px solid ${colors.successBorder}`, borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <CheckCircle size={16} color={colors.success} />
          <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 500, color: '#065f46', flex: 1 }}>{successMessage}</p>
          <button onClick={() => setSuccessMessage(null)} style={{ ...btnGhost, color: colors.success }}><X size={15} /></button>
        </div>
      )}
      {error && (
        <div style={{ padding: '0.875rem 1.1rem', background: colors.dangerPale, border: `1px solid ${colors.dangerBorder}`, borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <AlertCircle size={16} color={colors.danger} />
          <p style={{ margin: 0, fontSize: '0.875rem', fontWeight: 500, color: '#7f1d1d', flex: 1 }}>{error}</p>
          <button onClick={() => setError(null)} style={{ ...btnGhost, color: colors.danger }}><X size={15} /></button>
        </div>
      )}

      {/* Tab bar */}
      <div style={{ background: colors.surfaceAlt, border: `1px solid ${colors.border}`, borderRadius: '12px', padding: '0.35rem', display: 'flex', gap: '0.25rem' }}>
        {tabs.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button key={key} onClick={() => setActiveTab(key)}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.6rem 0.75rem', borderRadius: '8px', border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: '0.82rem', fontWeight: active ? 700 : 500, transition: 'all 0.15s', background: active ? colors.surface : 'transparent', color: active ? colors.primary : colors.textMuted, boxShadow: active ? '0 1px 4px rgba(15,23,42,0.08)' : 'none' }}>
              <Icon size={14} />
              <span style={{ whiteSpace: 'nowrap' }}>{label}</span>
              {active && <span style={{ width: '4px', height: '4px', borderRadius: '50%', background: colors.primary, display: 'inline-block', marginLeft: '0.1rem' }} />}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {activeTab === 'templates'   && renderTemplatesTab()}
      {activeTab === 'assignments' && renderAssignmentsTab()}
      {activeTab === 'exceptions'  && renderExceptionsTab()}
      {activeTab === 'types'       && renderTypesTab()}

      {/* ── Template Modal ─────────────────────────────────────────────── */}
      {showTemplateModal && (
        <Modal onClose={() => { setShowTemplateModal(false); resetTemplateForm(); setError(null); }}>
          <ModalHeader title={`${editingTemplate ? 'Edit' : 'Create'} Shift Template`} sub="Define a reusable shift pattern" accentColor={colors.primary} icon={Settings} onClose={() => { setShowTemplateModal(false); resetTemplateForm(); setError(null); }} />
          <form onSubmit={editingTemplate ? handleUpdateTemplate : handleCreateTemplate} style={{ display: 'contents' }}>
            <ModalBody>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                {/* Error Alert - Shows inside modal for better visibility */}
                {error && (
                  <div style={{ padding: '0.875rem 1.1rem', background: colors.dangerPale, border: `1px solid ${colors.dangerBorder}`, borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                    <AlertCircle size={16} color={colors.danger} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <p style={{ margin: 0, fontSize: '0.825rem', fontWeight: 500, color: '#7f1d1d', flex: 1, lineHeight: 1.4 }}>{error}</p>
                    <button type="button" onClick={() => setError(null)} style={{ ...btnGhost, color: colors.danger, padding: '0.2rem' }}><X size={14} /></button>
                  </div>
                )}
                <FormField label="Template Name" required>
                  <input style={inputStyle} type="text" value={templateForm.name} onChange={e => setTemplateForm({ ...templateForm, name: e.target.value })} placeholder="e.g. Morning Shift, Standard Hours, Night Rotation" required />
                </FormField>
                <FormField label="Branch" hint="Leave empty for global template (available to all branches)">
                  <select
                    style={inputStyle}
                    value={templateForm.branch_id || ''}
                    onChange={e => setTemplateForm({ ...templateForm, branch_id: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">Global Template (All Branches)</option>
                    {branches.map(b => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </FormField>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                  <FormField label="Start Time" required>
                    <input style={inputStyle} type="time" value={templateForm.start_time} onChange={e => setTemplateForm({ ...templateForm, start_time: e.target.value })} required />
                  </FormField>
                  <FormField label="End Time" required>
                    <input style={inputStyle} type="time" value={templateForm.end_time} onChange={e => setTemplateForm({ ...templateForm, end_time: e.target.value })} required />
                  </FormField>
                </div>
                <FormField label="Break Duration (minutes)" hint="Recommended: 60 for 8-hour shifts">
                  <input style={inputStyle} type="number" value={templateForm.break_duration_minutes} onChange={e => setTemplateForm({ ...templateForm, break_duration_minutes: Number(e.target.value) })} min={0} max={180} />
                </FormField>
                <FormField label="Effective From Date" required hint="When does this template become active?">
                  <input style={inputStyle} type="date" value={templateForm.effective_from} onChange={e => setTemplateForm({ ...templateForm, effective_from: e.target.value })} required />
                </FormField>
                <FormField label="Recurrence Pattern" hint="Daily = repeats every day; Weekly = repeats on selected days only">
                  <select style={inputStyle} value={templateForm.recurrence_pattern} onChange={e => setTemplateForm({ ...templateForm, recurrence_pattern: e.target.value })}>
                    <option value="daily">Daily - Repeats every day</option>
                    <option value="weekly">Weekly - Repeats on selected days</option>
                    <option value="monthly">Monthly - Repeats on same date each month</option>
                    <option value="custom">Custom - Define specific pattern</option>
                  </select>
                </FormField>
                <FormField label="Recurrence Days" hint="Select the days this shift applies to">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.25rem' }}>
                    {daysOfWeek.map(d => <DayPill key={d} day={d} active={hasDay(d)} onClick={() => toggleDay(d)} />)}
                  </div>
                </FormField>
              </div>
            </ModalBody>
            <ModalFooter>
              <button type="button" style={btnOutline} onClick={() => { setShowTemplateModal(false); resetTemplateForm(); setError(null); }}>Cancel</button>
              <button type="submit" style={btnPrimary} disabled={loading}>
                {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Saving…</> : <><Save size={14} />{editingTemplate ? 'Update Template' : 'Create Template'}</>}
              </button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* ── Assignment Modal ────────────────────────────────────────────── */}
      {showAssignmentModal && (
        <Modal onClose={() => { setShowAssignmentModal(false); resetAssignmentForm(); setError(null); }}>
          <ModalHeader title={`${editingAssignment ? 'Edit' : 'Create'} Assignment`} sub="Assign a shift template to an employee" accentColor={colors.primary} icon={Users} onClose={() => { setShowAssignmentModal(false); resetAssignmentForm(); setError(null); }} />
          <form onSubmit={editingAssignment ? handleUpdateAssignment : handleCreateAssignment} style={{ display: 'contents' }}>
            <ModalBody>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                {/* Error Alert - Shows inside modal for better visibility */}
                {error && (
                  <div style={{ padding: '0.875rem 1.1rem', background: colors.dangerPale, border: `1px solid ${colors.dangerBorder}`, borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                    <AlertCircle size={16} color={colors.danger} style={{ flexShrink: 0, marginTop: '2px' }} />
                    <p style={{ margin: 0, fontSize: '0.825rem', fontWeight: 500, color: '#7f1d1d', flex: 1, lineHeight: 1.4 }}>{error}</p>
                    <button type="button" onClick={() => setError(null)} style={{ ...btnGhost, color: colors.danger, padding: '0.2rem' }}><X size={14} /></button>
                  </div>
                )}
                
                <FormField label="Employee" required>
                  <select 
                    style={inputStyle} 
                    value={editingAssignment ? (assignmentForm.user_id || editingAssignment.user_id) : (assignmentForm.user_id || '')} 
                    onChange={e => setAssignmentForm({ ...assignmentForm, user_id: Number(e.target.value) })} 
                    required
                  >
                    <option value="">Select Employee</option>
                    {staffMembers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </FormField>
                <FormField label="Shift Template" required hint="Select any template (global or branch-specific)">
                  <select
                    style={inputStyle}
                    value={editingAssignment ? (assignmentForm.shift_template_id || editingAssignment.shift_template_id) : (assignmentForm.shift_template_id || '')}
                    onChange={e => {
                      const templateId = Number(e.target.value);
                      const template = templates.find(t => t.id === templateId);
                      setAssignmentForm({
                        ...assignmentForm,
                        shift_template_id: templateId,
                        // Auto-populate recurrence_days and pattern from template
                        recurrence_days: template?.recurrence_days || '',
                        recurrence_pattern: (template?.recurrence_pattern as any) || assignmentForm.recurrence_pattern
                      });
                    }}
                    required
                  >
                    <option value="">Select Template</option>
                    {templates.map(t => {
                      const h = calculateHours(t.start_time, t.end_time, t.break_duration_minutes);
                      const branch = branches.find(b => b.id === t.branch_id);
                      return (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.start_time?.substring(0,5)} – {t.end_time?.substring(0,5)}, {h}h)
                          {branch ? ` - ${branch.name}` : ' (Global)'}
                        </option>
                      );
                    })}
                  </select>
                </FormField>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                  <FormField label="Effective From" required>
                    <input 
                      style={inputStyle} 
                      type="date" 
                      value={editingAssignment ? (assignmentForm.effective_from || editingAssignment.effective_from) : assignmentForm.effective_from} 
                      onChange={e => setAssignmentForm({ ...assignmentForm, effective_from: e.target.value })} 
                      required 
                    />
                  </FormField>
                  <FormField label="Effective To">
                    <input 
                      style={inputStyle} 
                      type="date" 
                      value={editingAssignment ? (assignmentForm.effective_to || editingAssignment.effective_to || '') : assignmentForm.effective_to} 
                      onChange={e => setAssignmentForm({ ...assignmentForm, effective_to: e.target.value })} 
                    />
                  </FormField>
                </div>

                {/* Multi-Shift Toggle */}
                {!editingAssignment && (
                  <div style={{ padding: '0.875rem', background: isMultiShift ? colors.primaryPale : colors.surfaceAlt, border: `1px solid ${isMultiShift ? colors.primaryBorder : colors.border}`, borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Zap size={15} color={isMultiShift ? colors.primary : colors.textMuted} />
                      <div>
                        <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: colors.textPrimary }}>Secondary Shift (Multi-Shift)</p>
                        <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: colors.textMuted }}>Assign multiple shifts using day-of-week constraints</p>
                      </div>
                    </div>
                    <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" style={{ opacity: 0, width: 0, height: 0 }} checked={isMultiShift} onChange={e => setIsMultiShift(e.target.checked)} />
                      <div style={{ width: '2.5rem', height: '1.4rem', background: isMultiShift ? colors.primary : colors.border, borderRadius: '99px', transition: 'background 0.2s', position: 'relative' }}>
                        <div style={{ position: 'absolute', top: '2px', left: isMultiShift ? 'calc(100% - 1.1rem - 2px)' : '2px', width: '1.1rem', height: '1.1rem', borderRadius: '50%', background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                      </div>
                    </label>
                  </div>
                )}

                {isMultiShift && (
                  <FormField label="Applicable Days" hint="Select the days this specific shift applies to">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.25rem' }}>
                      {daysOfWeek.map(d => (
                        <DayPill 
                          key={d} 
                          day={d} 
                          active={multiShiftDays.includes(d)} 
                          onClick={() => setMultiShiftDays(prev => prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])} 
                        />
                      ))}
                    </div>
                  </FormField>
                )}

                {!isMultiShift && editingAssignment && (
                  <FormField label="Assignment Type">
                    <select 
                      style={inputStyle} 
                      value={assignmentForm.assignment_type || editingAssignment.assignment_type} 
                      onChange={e => setAssignmentForm({ ...assignmentForm, assignment_type: e.target.value as any })}
                    >
                      <option value="permanent">Permanent</option>
                      <option value="temporary">Temporary</option>
                      <option value="rotating">Rotating</option>
                    </select>
                  </FormField>
                )}
                {(assignmentForm.effective_to || (editingAssignment && assignmentForm.effective_to !== undefined)) && (
                  <div style={{ padding: '0.75rem 1rem', background: colors.warningPale, border: `1px solid ${colors.warningBorder}`, borderRadius: '8px' }}>
                    <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: colors.warning }}>Temporary Assignment</p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: '#92400e' }}>Expires on {new Date(assignmentForm.effective_to || editingAssignment?.effective_to || '').toLocaleDateString()}</p>
                  </div>
                )}
              </div>
            </ModalBody>
            <ModalFooter>
              <button type="button" style={btnOutline} onClick={() => { setShowAssignmentModal(false); resetAssignmentForm(); setError(null); }}>Cancel</button>
              <button type="submit" style={btnPrimary} disabled={loading}>
                {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Saving…</> : <><Save size={14} />{editingAssignment ? 'Update Assignment' : 'Create Assignment'}</>}
              </button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* ── Exception Modal ─────────────────────────────────────────────── */}
      {showExceptionModal && (
        <Modal onClose={() => { setShowExceptionModal(false); resetExceptionForm(); setError(null); }} width="36rem">
          <ModalHeader title={`${editingException ? 'Edit' : 'Create'} Shift Exception`} sub={isRecurringException ? 'Recurring schedule override for multiple dates' : 'One-time schedule override for a specific date'} accentColor={colors.purple} icon={Calendar} onClose={() => { setShowExceptionModal(false); resetExceptionForm(); setError(null); }} />
          <ModalBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {/* Error Alert - Shows inside modal for better visibility */}
              {error && (
                <div style={{ padding: '0.875rem 1.1rem', background: colors.dangerPale, border: `1px solid ${colors.dangerBorder}`, borderRadius: '8px', display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                  <AlertCircle size={16} color={colors.danger} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <p style={{ margin: 0, fontSize: '0.825rem', fontWeight: 500, color: '#7f1d1d', flex: 1, lineHeight: 1.4 }}>{error}</p>
                  <button type="button" onClick={() => setError(null)} style={{ ...btnGhost, color: colors.danger, padding: '0.2rem' }}><X size={14} /></button>
                </div>
              )}
              
              {/* Bulk mode toggle */}
              {!editingException && (
                <div style={{ padding: '1rem', background: colors.purplePale, border: `1px solid ${colors.purpleBorder}`, borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <Zap size={15} color={colors.purple} />
                    <div>
                      <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: colors.textPrimary }}>Bulk Exception Creation</p>
                      <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: colors.textMuted }}>{isRecurringException ? 'Create exceptions for multiple dates at once' : 'Create exception for a single date'}</p>
                    </div>
                  </div>
                  <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
                    <input type="checkbox" style={{ opacity: 0, width: 0, height: 0 }} checked={isRecurringException} onChange={e => { setIsRecurringException(e.target.checked); if (e.target.checked) calculateBulkExceptionDates(); }} />
                    <div style={{ width: '2.5rem', height: '1.4rem', background: isRecurringException ? colors.purple : colors.border, borderRadius: '99px', transition: 'background 0.2s', position: 'relative' }}>
                      <div style={{ position: 'absolute', top: '2px', left: isRecurringException ? 'calc(100% - 1.1rem - 2px)' : '2px', width: '1.1rem', height: '1.1rem', borderRadius: '50%', background: '#fff', transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                    </div>
                  </label>
                </div>
              )}

              <FormField label="Employee" required>
                <select style={inputStyle} value={exceptionForm.user_id || ''} onChange={e => setExceptionForm({ ...exceptionForm, user_id: Number(e.target.value) })} required>
                  <option value="">Select Employee</option>
                  {staffMembers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </FormField>

              {(!isRecurringException || editingException) ? (
                <FormField label="Exception Date" required>
                  <input style={inputStyle} type="date" value={exceptionForm.exception_date} onChange={e => setExceptionForm({ ...exceptionForm, exception_date: e.target.value })} required />
                </FormField>
              ) : (
                <div style={{ padding: '1rem', background: colors.primaryPale, border: `1px solid ${colors.primaryBorder}`, borderRadius: '10px', display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
                  <FormField label="Recurrence Pattern">
                    <select style={inputStyle} value={bulkExceptionConfig.recurrence_pattern}
                      onChange={e => { const p = e.target.value as any; setBulkExceptionConfig({ ...bulkExceptionConfig, recurrence_pattern: p }); if (p === 'daily') setBulkExceptionConfig(prev => ({ ...prev, recurrence_days: daysOfWeek })); }}>
                      <option value="daily">Daily (Every day)</option>
                      <option value="weekly">Weekly (Select specific days)</option>
                    </select>
                  </FormField>
                  {bulkExceptionConfig.recurrence_pattern === 'weekly' && (
                    <FormField label="Select Days">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.25rem' }}>
                        {daysOfWeek.map(d => <DayPill key={d} day={d} active={hasBulkExceptionDay(d)} onClick={() => { toggleBulkExceptionDay(d); calculateBulkExceptionDates(); }} />)}
                      </div>
                    </FormField>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                    <FormField label="Start Date" required>
                      <input style={inputStyle} type="date" value={bulkExceptionConfig.start_date} onChange={e => { setBulkExceptionConfig({ ...bulkExceptionConfig, start_date: e.target.value }); calculateBulkExceptionDates(); }} required />
                    </FormField>
                    <FormField label="End Date" required>
                      <input style={inputStyle} type="date" value={bulkExceptionConfig.end_date} onChange={e => { setBulkExceptionConfig({ ...bulkExceptionConfig, end_date: e.target.value }); calculateBulkExceptionDates(); }} required />
                    </FormField>
                  </div>
                  {bulkExceptionDates.length > 0 && (
                    <div style={{ padding: '0.65rem 0.875rem', background: colors.successPale, border: `1px solid ${colors.successBorder}`, borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <CheckCircle size={14} color={colors.success} />
                      <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: '#065f46' }}>Will create {bulkExceptionDates.length} exception{bulkExceptionDates.length !== 1 ? 's' : ''}</p>
                    </div>
                  )}
                </div>
              )}

              <FormField label="Exception Type" required hint={
                exceptionForm.exception_type === 'late_start' ? 'Employee will start later than their scheduled time' :
                exceptionForm.exception_type === 'early_release' ? 'Employee will leave earlier than their scheduled time' :
                exceptionForm.exception_type === 'day_off' ? 'Employee is not required to work on this date' :
                exceptionForm.exception_type === 'special_schedule' ? 'Custom schedule for this specific date' :
                exceptionForm.exception_type === 'holiday_work' ? 'Employee is scheduled to work on a holiday' : ''
              }>
                <select style={inputStyle} value={exceptionForm.exception_type_id || ''}
                  onChange={e => {
                    const id = Number(e.target.value);
                    const t = exceptionTypes.find(x => x.id === id);
                    const noTimes = ['excused', 'site_work', 'day_off'].includes(t?.behavior || '');
                    setExceptionForm({ ...exceptionForm, exception_type_id: id, exception_type: t?.code || 'special_schedule', new_start_time: noTimes ? '' : (t?.default_start_time || exceptionForm.new_start_time), new_end_time: noTimes ? '' : (t?.default_end_time || exceptionForm.new_end_time), new_break_duration_minutes: t?.default_break_duration || exceptionForm.new_break_duration_minutes });
                  }} required>
                  <option value="">Select Exception Type</option>
                  {exceptionTypes.map(t => <option key={t.id} value={t.id}>{t.name}{t.is_system ? ' (System)' : ''}</option>)}
                </select>
              </FormField>

              {exceptionForm.exception_type === 'branch_posting' && (
                <FormField label="Destination Branch" required hint="This is temporary; the staff member’s home branch remains unchanged.">
                  <select style={inputStyle} value={exceptionForm.destination_branch_id || ''} onChange={e => setExceptionForm({ ...exceptionForm, destination_branch_id: Number(e.target.value) || undefined })} required>
                    <option value="">Select destination branch</option>
                    {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </select>
                </FormField>
              )}

              {!['travel_excused', 'site_work', 'day_off'].includes(exceptionForm.exception_type) && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                <FormField label="New Start Time" required>
                  <input style={inputStyle} type="time" value={exceptionForm.new_start_time} onChange={e => setExceptionForm({ ...exceptionForm, new_start_time: e.target.value })} required />
                </FormField>
                <FormField label="New End Time" required>
                  <input style={inputStyle} type="time" value={exceptionForm.new_end_time} onChange={e => setExceptionForm({ ...exceptionForm, new_end_time: e.target.value })} required />
                </FormField>
              </div>}

              {!['travel_excused', 'site_work', 'day_off'].includes(exceptionForm.exception_type) && <FormField label="Break Duration (minutes)">
                <input style={inputStyle} type="number" value={exceptionForm.new_break_duration_minutes} onChange={e => setExceptionForm({ ...exceptionForm, new_break_duration_minutes: Number(e.target.value) })} min={0} max={180} />
              </FormField>}

              <FormField label="Reason" required>
                <textarea style={{ ...inputStyle, resize: 'vertical', minHeight: '80px' } as React.CSSProperties} value={exceptionForm.reason} onChange={e => setExceptionForm({ ...exceptionForm, reason: e.target.value })} placeholder={exceptionForm.exception_type === 'site_work' ? 'Required: approved site name/address; GPS coordinates are captured at clock-in' : exceptionForm.exception_type === 'travel_excused' ? 'Travel purpose/destination (excused duty; no punches)' : 'Explain why this exception is needed…'} rows={3} required />
              </FormField>

              <FormField label="Status">
                <select style={inputStyle} value={exceptionForm.status} onChange={e => setExceptionForm({ ...exceptionForm, status: e.target.value as any })}>
                  <option value="active">Active</option>
                  <option value="pending">Pending Approval</option>
                </select>
              </FormField>
            </div>
          </ModalBody>
          <ModalFooter>
            <button type="button" style={btnOutline} onClick={() => { setShowExceptionModal(false); resetExceptionForm(); }}>Cancel</button>
            {isRecurringException && !editingException ? (
              <button type="button" style={{ ...btnPrimary, background: colors.purple }} disabled={loading || !bulkExceptionDates.length} onClick={handleCreateBulkExceptions}
                onMouseEnter={e => (e.currentTarget.style.background = '#6d28d9')}
                onMouseLeave={e => (e.currentTarget.style.background = colors.purple)}>
                {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Creating…</> : <><Zap size={14} /> Create {bulkExceptionDates.length} Exception{bulkExceptionDates.length !== 1 ? 's' : ''}</>}
              </button>
            ) : (
              <button type="button" style={btnPrimary} disabled={loading} onClick={editingException ? handleUpdateException : handleCreateException}
                onMouseEnter={e => (e.currentTarget.style.background = '#1d3a9e')}
                onMouseLeave={e => (e.currentTarget.style.background = colors.primary)}>
                {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Saving…</> : <><Save size={14} />{editingException ? 'Update Exception' : 'Create Exception'}</>}
              </button>
            )}
          </ModalFooter>
        </Modal>
      )}

      {/* ── Exception Type Modal ────────────────────────────────────────── */}
      {showExceptionTypeModal && (
        <Modal onClose={() => { setShowExceptionTypeModal(false); resetExceptionTypeForm(); }}>
          <ModalHeader title={`${editingExceptionType ? 'Edit' : 'Create'} Exception Type`} sub="Define a custom exception type" accentColor={colors.purple} icon={Settings} onClose={() => { setShowExceptionTypeModal(false); resetExceptionTypeForm(); }} />
          <form onSubmit={editingExceptionType ? handleUpdateExceptionType : handleCreateExceptionType} style={{ display: 'contents' }}>
            <ModalBody>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <FormField label="Name" required>
                  <input style={inputStyle} type="text" value={exceptionTypeForm.name} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, name: e.target.value })} placeholder="e.g. Medical Appointment" required />
                </FormField>
                <FormField label="Code" required hint="Lowercase letters and underscores only. Cannot be changed after creation.">
                  <input style={{ ...inputStyle, fontFamily: 'monospace', ...(editingExceptionType ? { background: colors.surfaceMuted, color: colors.textMuted, cursor: 'not-allowed' } : {}) }} type="text" value={exceptionTypeForm.code} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, code: e.target.value.toLowerCase().replace(/\s+/g, '_') })} placeholder="e.g. medical_appt" pattern="[a-z_]+" required disabled={!!editingExceptionType} />
                </FormField>
                <FormField label="Description">
                  <textarea style={{ ...inputStyle, resize: 'vertical' } as React.CSSProperties} value={exceptionTypeForm.description} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, description: e.target.value })} placeholder="Describe when to use this exception type…" rows={2} />
                </FormField>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.875rem' }}>
                  <FormField label="Default Start Time">
                    <input style={inputStyle} type="time" value={exceptionTypeForm.default_start_time} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, default_start_time: e.target.value })} />
                  </FormField>
                  <FormField label="Default End Time">
                    <input style={inputStyle} type="time" value={exceptionTypeForm.default_end_time} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, default_end_time: e.target.value })} />
                  </FormField>
                </div>
                <FormField label="Colour Scheme">
                  <select style={inputStyle} value={exceptionTypeForm.color} onChange={e => setExceptionTypeForm({ ...exceptionTypeForm, color: e.target.value })}>
                    <option value="bg-blue-100 text-blue-700">Blue</option>
                    <option value="bg-amber-100 text-amber-700">Amber</option>
                    <option value="bg-red-100 text-red-700">Red</option>
                    <option value="bg-purple-100 text-purple-700">Purple</option>
                    <option value="bg-green-100 text-green-700">Green</option>
                    <option value="bg-pink-100 text-pink-700">Pink</option>
                    <option value="bg-indigo-100 text-indigo-700">Indigo</option>
                    <option value="bg-cyan-100 text-cyan-700">Cyan</option>
                    <option value="bg-gray-100 text-gray-700">Gray</option>
                  </select>
                </FormField>
              </div>
            </ModalBody>
            <ModalFooter>
              <button type="button" style={btnOutline} onClick={() => { setShowExceptionTypeModal(false); resetExceptionTypeForm(); }}>Cancel</button>
              <button type="submit" style={btnPrimary} disabled={loading}>
                {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Saving…</> : <><Save size={14} />{editingExceptionType ? 'Update Type' : 'Create Type'}</>}
              </button>
            </ModalFooter>
          </form>
        </Modal>
      )}

      {/* Bulk Assign Modal */}
      {showBulkAssignModal && (
        <Modal onClose={() => { setShowBulkAssignModal(false); resetBulkAssignForm(); }} width="40rem">
          <ModalHeader 
            title="Bulk Shift Assignment" 
            sub="Assign the same shift template to multiple staff members at once"
            accentColor={colors.purple} 
            icon={Users}
            onClose={() => { setShowBulkAssignModal(false); resetBulkAssignForm(); }} 
          />
          <ModalBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Select Staff */}
              <FormField label="Select Staff Members" required hint={`${bulkAssignSelectedUsers.length} staff member${bulkAssignSelectedUsers.length !== 1 ? 's' : ''} selected`}>
                {/* Search Box */}
                <div style={{ marginBottom: '0.75rem' }}>
                  <input
                    type="text"
                    placeholder="Search by name, email, or department..."
                    value={bulkAssignSearchQuery}
                    onChange={e => setBulkAssignSearchQuery(e.target.value)}
                    style={{
                      ...inputStyle,
                      padding: '0.5rem 0.75rem',
                      border: `2px solid ${colors.border}`,
                      borderRadius: '6px'
                    }}
                  />
                </div>
                
                {/* Select All Buttons */}
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const filtered = staffMembers.filter(staff => {
                        const query = bulkAssignSearchQuery.toLowerCase();
                        return staff.name.toLowerCase().includes(query) ||
                               staff.email.toLowerCase().includes(query) ||
                               (staff.department && staff.department.toLowerCase().includes(query));
                      });
                      setBulkAssignSelectedUsers(filtered.map(s => s.id));
                    }}
                    style={{
                      fontSize: '0.75rem',
                      padding: '0.25rem 0.75rem',
                      background: colors.primaryPale,
                      color: colors.primary,
                      border: `1px solid ${colors.primaryBorder}`,
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 600
                    }}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkAssignSelectedUsers([])}
                    style={{
                      fontSize: '0.75rem',
                      padding: '0.25rem 0.75rem',
                      background: colors.surfaceMuted,
                      color: colors.textSecondary,
                      border: `1px solid ${colors.border}`,
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontWeight: 600
                    }}
                  >
                    Deselect All
                  </button>
                </div>
                
                {/* Staff List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '250px', overflowY: 'auto', padding: '0.5rem', border: `1px solid ${colors.border}`, borderRadius: '8px' }}>
                  {(() => {
                    const filtered = staffMembers.filter(staff => {
                      const query = bulkAssignSearchQuery.toLowerCase();
                      return staff.name.toLowerCase().includes(query) ||
                             staff.email.toLowerCase().includes(query) ||
                             (staff.department && staff.department.toLowerCase().includes(query));
                    });

                    if (filtered.length === 0) {
                      return (
                        <div style={{ padding: '1rem', textAlign: 'center', color: colors.textMuted, fontSize: '0.875rem' }}>
                          No staff found matching "{bulkAssignSearchQuery}"
                        </div>
                      );
                    }

                    // Group by department
                    const grouped: Record<string, typeof filtered> = {};
                    filtered.forEach(staff => {
                      const dept = staff.department || 'Other';
                      if (!grouped[dept]) grouped[dept] = [];
                      grouped[dept].push(staff);
                    });

                    return Object.entries(grouped).map(([dept, staffs]) => (
                      <div key={dept} style={{ marginBottom: '0.75rem' }}>
                        {/* Department Header */}
                        <div style={{ 
                          padding: '0.4rem 0.6rem', 
                          background: colors.primaryPale, 
                          borderRadius: '6px', 
                          marginBottom: '0.5rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}>
                          <Building size={14} color={colors.primary} />
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, color: colors.primary, textTransform: 'uppercase' }}>
                            {dept}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: colors.textMuted, marginLeft: 'auto' }}>
                            {staffs.length}
                          </span>
                        </div>
                        
                        {/* Staff in Department */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          {staffs.map(staff => {
                            const isSelected = bulkAssignSelectedUsers.includes(staff.id);
                            return (
                              <label
                                key={staff.id}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem', borderRadius: '6px', cursor: 'pointer', background: isSelected ? colors.primaryPale : 'transparent', transition: 'background 0.15s' }}
                                onMouseEnter={e => !isSelected && (e.currentTarget.style.background = colors.surfaceAlt)}
                                onMouseLeave={e => !isSelected && (e.currentTarget.style.background = 'transparent')}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      setBulkAssignSelectedUsers([...bulkAssignSelectedUsers, staff.id]);
                                    } else {
                                      setBulkAssignSelectedUsers(bulkAssignSelectedUsers.filter(id => id !== staff.id));
                                    }
                                  }}
                                  style={{ width: '1rem', height: '1rem', cursor: 'pointer', flexShrink: 0 }}
                                />
                                <span style={{ fontSize: '0.875rem', color: colors.textPrimary, fontWeight: 500, flex: 1 }}>
                                  {staff.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </FormField>

              {/* Select Template */}
              <FormField label="Shift Template" required>
                <select 
                  style={inputStyle} 
                  value={bulkAssignTemplate || ''} 
                  onChange={e => setBulkAssignTemplate(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">Select a template...</option>
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.start_time?.substring(0, 5)} - {t.end_time?.substring(0, 5)})</option>
                  ))}
                </select>
              </FormField>

              {/* Start Date */}
              <FormField label="Effective From" required>
                <input 
                  style={inputStyle} 
                  type="date" 
                  value={bulkAssignFromDate} 
                  onChange={e => setBulkAssignFromDate(e.target.value)}
                />
              </FormField>

              {/* Assignment Type */}
              <FormField label="Assignment Type" required>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {(['permanent', 'temporary', 'rotating'] as const).map(type => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setBulkAssignAssignmentType(type)}
                      style={{
                        flex: 1,
                        padding: '0.5rem',
                        border: `2px solid ${bulkAssignAssignmentType === type ? colors.primary : colors.border}`,
                        borderRadius: '6px',
                        background: bulkAssignAssignmentType === type ? colors.primaryPale : 'transparent',
                        color: bulkAssignAssignmentType === type ? colors.primary : colors.textSecondary,
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </button>
                  ))}
                </div>
              </FormField>

              {/* Error Message */}
              {error && (
                <div style={{ padding: '0.75rem', background: colors.dangerPale, border: `1px solid ${colors.dangerBorder}`, borderRadius: '6px', color: colors.danger, fontSize: '0.875rem' }}>
                  {error}
                </div>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <button 
              style={btnGhost} 
              onClick={() => { setShowBulkAssignModal(false); resetBulkAssignForm(); }}
              disabled={loading}
            >
              Cancel
            </button>
            <button 
              style={{ ...btnPrimary, background: colors.purple, minWidth: '8rem' }} 
              onClick={handleBulkAssign}
              disabled={loading || bulkAssignSelectedUsers.length === 0 || !bulkAssignTemplate}
            >
              {loading ? <><RotateCcw size={14} style={{ animation: 'spin 1s linear infinite' }} /> Assigning…</> : <><Users size={14} /> Assign to {bulkAssignSelectedUsers.length} Staff</>}
            </button>
          </ModalFooter>
        </Modal>
      )}

      {/* ── View Details Modal ──────────────────────────────────────────── */}
      {viewingItem && (
        <Modal onClose={() => setViewingItem(null)} width="32rem">
          <ModalHeader
            title={viewingItem.type === 'assignment' ? 'Shift Assignment Details' : 'Multi-Shift Details'}
            sub={viewingItem.type === 'assignment' ? 'Regular shift template assignment' : 'Day-specific shift timing'}
            accentColor={viewingItem.type === 'assignment' ? colors.primary : colors.purple}
            icon={viewingItem.type === 'assignment' ? Clock : Zap}
            onClose={() => setViewingItem(null)}
          />
          <ModalBody>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Employee */}
              <DetailRow
                label="Employee"
                value={(() => {
                  const staff = staffMembers.find(s => s.id === viewingItem.data.user_id);
                  return staff ? `${staff.name} (${staff.email})` : `User ${viewingItem.data.user_id}`;
                })()}
              />

              {/* Shift Name */}
              <DetailRow
                label="Shift"
                value={(() => {
                  if (viewingItem.type === 'shiftTiming') {
                    const dayMatch = viewingItem.data.shift_name.match(/\[(.*?)\]/);
                    return dayMatch ? viewingItem.data.shift_name.replace(/\[.*?\]\s*/, '') : viewingItem.data.shift_name;
                  }
                  const tmpl = templates.find(t => t.id === viewingItem.data.shift_template_id);
                  return tmpl?.name || `Template ${viewingItem.data.shift_template_id}`;
                })()}
              />

              {/* Time */}
              <DetailRow
                label="Time"
                value={(() => {
                  const start = viewingItem.data.start_time || (() => {
                    const tmpl = templates.find(t => t.id === viewingItem.data.shift_template_id);
                    return tmpl?.start_time;
                  })();
                  const end = viewingItem.data.end_time || (() => {
                    const tmpl = templates.find(t => t.id === viewingItem.data.shift_template_id);
                    return tmpl?.end_time;
                  })();
                  return start && end ? `${start.substring(0, 5)} – ${end.substring(0, 5)}` : 'N/A';
                })()}
              />

              {/* Applicable Days (for multi-shift) */}
              {viewingItem.type === 'shiftTiming' && viewingItem.data.shift_name.includes('[') && (
                <DetailRow
                  label="Applicable Days"
                  value={viewingItem.data.shift_name.match(/\[(.*?)\]/)?.[1] || 'N/A'}
                />
              )}

              {/* Period */}
              <DetailRow
                label="Effective From"
                value={new Date(viewingItem.data.effective_from).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
              />
              <DetailRow
                label="Effective To"
                value={viewingItem.data.effective_to ? new Date(viewingItem.data.effective_to).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Ongoing (no end date)'}
              />

              {/* Type */}
              {viewingItem.type === 'assignment' && (
                <DetailRow
                  label="Assignment Type"
                  value={viewingItem.data.assignment_type.charAt(0).toUpperCase() + viewingItem.data.assignment_type.slice(1)}
                />
              )}

              {/* Status */}
              <DetailRow
                label="Status"
                value={viewingItem.data.status ? viewingItem.data.status.charAt(0).toUpperCase() + viewingItem.data.status.slice(1) : 'Active'}
              />

              {/* Recurrence */}
              {viewingItem.type === 'assignment' && viewingItem.data.recurrence_pattern && viewingItem.data.recurrence_pattern !== 'none' && (
                <DetailRow
                  label="Recurrence"
                  value={viewingItem.data.recurrence_pattern.charAt(0).toUpperCase() + viewingItem.data.recurrence_pattern.slice(1)}
                />
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <button style={btnGhost} onClick={() => setViewingItem(null)}>Close</button>
            {viewingItem.type === 'assignment' && (
              <button
                style={btnPrimary}
                onClick={() => {
                  openEditAssignment(viewingItem.data);
                  setViewingItem(null);
                }}
              >
                <Edit3 size={14} /> Edit
              </button>
            )}
          </ModalFooter>
        </Modal>
      )}
    </div>
  );
};

export default ShiftSchedulingView;
