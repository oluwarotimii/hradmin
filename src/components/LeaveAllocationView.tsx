import { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Search,
  Filter,
  Users,
  Calendar,
  CheckCircle,
  AlertCircle,
  Download,
  RefreshCw,
  UserPlus,
  TrendingUp,
  X,
  Eye,
  FileText,
  CalendarDays,
  Clock,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
} from 'lucide-react';
import {
  getStaffLeaveAllocationCards,
  createAllocation,
  updateAllocation,
  deleteAllocation,
  bulkAllocateSelected,
  bulkAllocateAll,
  LeaveAllocation,
  CreateAllocationRequest,
  BulkAllocationRequest,
  UpdateAllocationRequest,
  StaffLeaveAllocationGroup,
} from '../services/leaveAllocationService';
import { getAllLeaveTypes, LeaveType } from '../services/leaveManagementService';
import { getAllStaff } from '../services/staffManagementService';
import { T } from '../theme';
import { Pagination } from './Pagination';

interface StaffMember {
  id: number;
  name: string;
  email: string;
  staff_id?: string;
  department?: string;
  position?: string;
  recordId?: number;
  userId?: number;
}

const initials = (name: string) => name.split(' ').map(n => n[0]).join('').slice(0, 2);

const avatarColor = (name: string) => {
  const colors = [T.primary, '#0d9488', '#7c3aed', '#d97706', '#db2777', '#0891b2'];
  return colors[name.charCodeAt(0) % colors.length];
};

const LeaveAllocationView = () => {
  const [allocations, setAllocations] = useState<LeaveAllocation[]>([]);
  const [staffGroups, setStaffGroups] = useState<StaffLeaveAllocationGroup[]>([]);
  const [expandedStaffIds, setExpandedStaffIds] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [pagination, setPagination] = useState<{
    currentPage: number;
    perPage: number;
    totalRecords: number;
    totalPages: number;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');
  const [selectedLeaveTypeId, setSelectedLeaveTypeId] = useState<number | ''>('');
  const [selectedYear, setSelectedYear] = useState<number | ''>('');
  const [showFilters, setShowFilters] = useState(false);
  const [showAllocationActions, setShowAllocationActions] = useState(false);
  const [openAllocationMenuId, setOpenAllocationMenuId] = useState<number | null>(null);
  const requestSequence = useRef(0);
  const hasLoaded = useRef(false);

  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([]);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showBulkAllModal, setShowBulkAllModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [createModalError, setCreateModalError] = useState<string | null>(null);
  const [selectedAllocation, setSelectedAllocation] = useState<LeaveAllocation | null>(null);

  const [exportFilters, setExportFilters] = useState({
    userId: '' as number | '',
    leaveTypeId: '' as number | '',
    year: '' as number | '',
    dateFrom: '',
    dateTo: '',
  });

  const [selectedAllocationIds, setSelectedAllocationIds] = useState<number[]>([]);
  const [selectAllMode, setSelectAllMode] = useState<'none' | 'current' | 'all'>('none');

  const [createForm, setCreateForm] = useState<CreateAllocationRequest>({
    user_id: 0,
    leave_type_id: 0,
    allocated_days: 21,
    cycle_start_date: new Date().toISOString().split('T')[0],
    cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0],
    carried_over_days: 0,
  });

  const [bulkForm, setBulkForm] = useState<Partial<BulkAllocationRequest>>({
    leave_type_id: 0,
    allocated_days: 21,
    cycle_start_date: new Date().toISOString().split('T')[0],
    cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0],
    carried_over_days: 0,
    user_ids: [],
  });

  const [bulkStaffSearch, setBulkStaffSearch] = useState('');

  const [bulkAllForm, setBulkAllForm] = useState<Omit<BulkAllocationRequest, 'user_ids'>>({
    leave_type_id: 0,
    allocated_days: 21,
    cycle_start_date: new Date().toISOString().split('T')[0],
    cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0],
    carried_over_days: 0,
  });

  const [editForm, setEditForm] = useState<UpdateAllocationRequest>({
    allocated_days: 0,
    used_days: 0,
    carried_over_days: 0,
  });

  // Reset to page 1 when any filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedUserId, selectedLeaveTypeId, selectedYear, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(searchInput.trim()), 700);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    loadLeaveTypes();
    loadStaffMembers();
    extractAvailableYears();
  }, []);

  useEffect(() => {
    fetchData();
  }, [currentPage, limit, selectedUserId, selectedLeaveTypeId, selectedYear, searchTerm]);

  useEffect(() => {
    const anyModalOpen = showCreateModal || showBulkModal || showBulkAllModal ||
                         showEditModal || showDeleteModal || showDetailsModal;
    document.body.style.overflow = anyModalOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [showCreateModal, showBulkModal, showBulkAllModal, showEditModal, showDeleteModal, showDetailsModal]);

  const extractAvailableYears = () => {
    const y = new Date().getFullYear();
    setAvailableYears([y + 1, y, y - 1]);
  };

  const fetchData = async () => {
    const requestId = ++requestSequence.current;
    if (hasLoaded.current) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const params: any = { page: currentPage, limit };
      if (selectedUserId) params.userId = Number(selectedUserId);
      if (selectedLeaveTypeId) params.leaveTypeId = Number(selectedLeaveTypeId);
      if (selectedYear) params.year = Number(selectedYear);
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const result = await getStaffLeaveAllocationCards(params);
      if (requestId !== requestSequence.current) return;
      if (result.success && result.staffAllocations) {
        setStaffGroups(result.staffAllocations);
        setAllocations(result.staffAllocations.flatMap(staff => staff.allocations));
        if (result.pagination) {
          setPagination({
            currentPage: result.pagination.currentPage,
            perPage: result.pagination.itemsPerPage,
            totalRecords: result.pagination.totalItems,
            totalPages: result.pagination.totalPages,
          });
        }
      } else {
        setError(result.message || 'Failed to fetch allocations');
      }
    } catch (err: any) {
      if (requestId !== requestSequence.current) return;
      setError(err.message || 'An error occurred');
    } finally {
      if (requestId === requestSequence.current) {
        hasLoaded.current = true;
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const loadLeaveTypes = async () => {
    try {
      const result = await getAllLeaveTypes();
      if (result.success && result.leaveTypes) setLeaveTypes(result.leaveTypes);
    } catch (_) {}
  };

  const loadStaffMembers = async () => {
    try {
      const result = await getAllStaff(1, 1000);
      if (result.success && result.staff) {
        setStaffMembers(result.staff.map((s: any) => {
          const first = s.first_name || s.firstName || '';
          const last = s.last_name || s.lastName || '';
          const middle = s.middle_name || s.middleName || '';
          const name = [first, middle, last].filter(Boolean).join(' ').trim();
          return {
            id: Number(s.user_id || s.userId || s.id),
            recordId: s.id,
            name: name || s.name || s.email || 'Unknown',
            email: s.work_email || s.email || '',
            department: typeof s.department === 'string' ? s.department : s.department?.name || s.departmentName || '',
            position: s.position || s.job_title || s.jobTitle || s.designation || '',
            userId: Number(s.user_id || s.userId || s.id),
          };
        }));
      }
    } catch (_) {}
  };

  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateModalError(null);
    try {
      const result = await createAllocation(createForm);
      if (result.success) {
        setSuccessMessage(result.message || 'Allocation created');
        setShowCreateModal(false);
        resetCreateForm();
        fetchData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setCreateModalError(result.message || 'Failed to create');
      }
    } catch (err: any) {
      setCreateModalError(err.message || 'Error creating allocation');
    }
  };

  const handleBulkAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkForm.user_ids?.length) { setError('Select at least one user'); return; }
    try {
      const result = await bulkAllocateSelected({
        leave_type_id: Number(bulkForm.leave_type_id),
        allocated_days: Number(bulkForm.allocated_days),
        cycle_start_date: bulkForm.cycle_start_date!,
        cycle_end_date: bulkForm.cycle_end_date!,
        carried_over_days: Number(bulkForm.carried_over_days || 0),
        user_ids: bulkForm.user_ids,
      });
      if (result.success) {
        setSuccessMessage(result.message || 'Bulk allocation successful');
        setShowBulkModal(false);
        resetBulkForm();
        fetchData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(result.message || 'Failed');
      }
    } catch (err: any) {
      setError(err.message || 'Error');
    }
  };

  const handleBulkAllocateAll = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await bulkAllocateAll({
        leave_type_id: Number(bulkAllForm.leave_type_id),
        allocated_days: Number(bulkAllForm.allocated_days),
        cycle_start_date: bulkAllForm.cycle_start_date!,
        cycle_end_date: bulkAllForm.cycle_end_date!,
        carried_over_days: Number(bulkAllForm.carried_over_days || 0),
      });
      if (result.success) {
        setSuccessMessage(result.message || 'Allocation to all successful');
        setShowBulkAllModal(false);
        resetBulkAllForm();
        fetchData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(result.message || 'Failed');
      }
    } catch (err: any) {
      setError(err.message || 'Error');
    }
  };

  const handleDeleteAllocation = async () => {
    if (!selectedAllocation) return;
    try {
      const result = await deleteAllocation(selectedAllocation.id);
      if (result.success) {
        setSuccessMessage(result.message || 'Deleted');
        setShowDeleteModal(false);
        setSelectedAllocation(null);
        fetchData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(result.message || 'Failed to delete');
      }
    } catch (err: any) {
      setError(err.message || 'Error deleting');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedAllocationIds.length) return;
    try {
      await Promise.all(selectedAllocationIds.map(id => deleteAllocation(id)));
      setSuccessMessage(`Deleted ${selectedAllocationIds.length} allocations`);
      setSelectedAllocationIds([]);
      setSelectAllMode('none');
      fetchData();
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Error during bulk delete');
    }
  };

  const openEditModal = (a: LeaveAllocation) => {
    setSelectedAllocation(a);
    setEditForm({
      allocated_days: Number(a.allocated_days) || 0,
      used_days: Number(a.used_days) || 0,
      carried_over_days: Number(a.carried_over_days) || 0,
    });
    setShowEditModal(true);
  };

  const handleEditAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllocation) return;
    try {
      const result = await updateAllocation(selectedAllocation.id, editForm);
      if (result.success) {
        setSuccessMessage(result.message || 'Updated');
        setShowEditModal(false);
        setSelectedAllocation(null);
        resetEditForm();
        fetchData();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(result.message || 'Failed to update');
      }
    } catch (err: any) {
      setError(err.message || 'Error updating');
    }
  };

  const resetCreateForm = () => {
    setCreateForm({ user_id: 0, leave_type_id: 0, allocated_days: 21, cycle_start_date: new Date().toISOString().split('T')[0], cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0], carried_over_days: 0 });
    setCreateModalError(null);
  };

  const resetBulkForm = () => {
    setBulkForm({ leave_type_id: 0, allocated_days: 21, cycle_start_date: new Date().toISOString().split('T')[0], cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0], carried_over_days: 0, user_ids: [] });
  };

  const resetBulkAllForm = () => {
    setBulkAllForm({ leave_type_id: 0, allocated_days: 21, cycle_start_date: new Date().toISOString().split('T')[0], cycle_end_date: new Date(new Date().getFullYear(), 11, 31).toISOString().split('T')[0], carried_over_days: 0 });
  };

  const resetEditForm = () => setEditForm({ allocated_days: 0, used_days: 0, carried_over_days: 0 });

  const toggleSelection = (id: number) => setSelectedAllocationIds(prev => prev.includes(id) ? prev.filter(a => a !== id) : [...prev, id]);

  const toggleSelectAll = () => {
    if (selectAllMode === 'all' || selectAllMode === 'current') {
      setSelectedAllocationIds([]);
      setSelectAllMode('none');
    } else {
      setSelectedAllocationIds(allocations.map(a => a.id));
      setSelectAllMode('current');
    }
  };

  const isSelected = (id: number) => selectAllMode === 'all' || selectedAllocationIds.includes(id);

  const exportToCSV = () => {
    let data = allocations;
    if (exportFilters.userId) data = data.filter(a => a.user_id === Number(exportFilters.userId));
    if (exportFilters.leaveTypeId) data = data.filter(a => a.leave_type_id === Number(exportFilters.leaveTypeId));
    if (exportFilters.year) data = data.filter(a => new Date(a.cycle_end_date).getFullYear() === Number(exportFilters.year));
    if (exportFilters.dateFrom) { const d = new Date(exportFilters.dateFrom); data = data.filter(a => new Date(a.cycle_start_date) >= d); }
    if (exportFilters.dateTo) { const d = new Date(exportFilters.dateTo); data = data.filter(a => new Date(a.cycle_end_date) <= d); }

    const headers = ['Staff Name', 'Email', 'Leave Type', 'Allocated', 'Used', 'Remaining', 'Carried Over', 'Cycle Start', 'Cycle End'];
    const rows = data.map(a => [
      a.user_name || '', staffMembers.find(s => s.id === a.user_id)?.email || '', a.leave_type_name || '',
      Number(a.allocated_days), Number(a.used_days), Number(a.allocated_days) + Number(a.carried_over_days || 0) - Number(a.used_days),
      Number(a.carried_over_days), new Date(a.cycle_start_date).toLocaleDateString(), new Date(a.cycle_end_date).toLocaleDateString()
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.map(c => `"${c}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `leave_allocations_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    setShowExportModal(false);
    setExportFilters({ userId: '', leaveTypeId: '', year: '', dateFrom: '', dateTo: '' });
  };

  const totalAllocated = allocations.reduce((s, a) => s + (Number(a.allocated_days) || 0), 0);
  const totalUsed = allocations.reduce((s, a) => s + (Number(a.used_days) || 0), 0);
  const totalCarriedOver = allocations.reduce((s, a) => s + (Number(a.carried_over_days) || 0), 0);
  const totalRemaining = totalAllocated + totalCarriedOver - totalUsed;

  const getUsageTone = (percentage: number) => percentage <= 40
    ? { color:'#047857', bar:'#10b981', track:'#d1fae5' }
    : percentage <= 70
      ? { color:'#b45309', bar:'#f59e0b', track:'#fef3c7' }
      : { color:'#dc2626', bar:'#ef4444', track:'#fee2e2' };

  const totalPages = pagination?.totalPages || 0;
  const selectedAllocationAvailable = selectedAllocation
    ? (Number(selectedAllocation.allocated_days) || 0) + (Number(selectedAllocation.carried_over_days) || 0)
    : 0;
  const selectedAllocationUsage = selectedAllocationAvailable > 0 && selectedAllocation
    ? Math.min((Number(selectedAllocation.used_days) / selectedAllocationAvailable) * 100, 100)
    : 0;
  const selectedAllocationUsageTone = getUsageTone(selectedAllocationUsage);

  return (
    <div className="p-6 leave-allocation-page">
      <style>{`
        .leave-allocation-page { display:flex; flex-direction:column; gap:1.1rem; color:${T.text}; font-family:'DM Sans','Geist',system-ui,sans-serif; }
        .leave-allocation-summary { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.85rem; }
        .leave-allocation-metric { display:flex; align-items:center; gap:.8rem; min-width:0; padding:1rem 1.05rem; background:${T.surface}; border:1px solid ${T.border}; border-radius:12px; box-shadow:0 1px 3px rgba(15,23,42,.04); }
        .leave-allocation-metric-icon { display:grid; place-items:center; width:2.5rem; height:2.5rem; border-radius:10px; flex:none; }
        .leave-allocation-toolbar { display:grid; grid-template-columns:minmax(230px,1fr) auto auto auto; align-items:center; gap:.6rem; }
        .leave-allocation-search { min-width:0; }
        .leave-allocation-staff-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:14px; padding:14px; }
        .leave-allocation-staff-card { min-width:0; padding:14px; border:1px solid #e5e7eb; border-radius:14px; background:#ffffff; box-shadow:0 1px 3px rgba(15,23,42,.04); transition:box-shadow .16s ease,border-color .16s ease,transform .16s ease; }
        .leave-allocation-staff-card:hover { border-color:${T.primaryBorder}; box-shadow:0 8px 24px rgba(15,23,42,.08); transform:translateY(-1px); }
        .leave-allocation-card-header { display:flex; align-items:center; justify-content:space-between; gap:9px; padding-bottom:10px; border-bottom:1px solid #e5e7eb; }
        .leave-allocation-card-body { display:flex; flex-direction:column; gap:0; padding:2px 0 8px; }
        .leave-allocation-detail { padding:.55rem 0; border-top:1px solid ${T.border}; }
        .leave-allocation-detail:first-child { border-top:0; }
        .leave-allocation-detail:last-child { padding-bottom:0; }
        .leave-allocation-card-footer { display:flex; align-items:center; justify-content:space-between; gap:8px; padding-top:9px; border-top:1px solid #e5e7eb; font-size:11px; }
        .leave-allocation-card-summary { display:flex; flex-direction:column; align-items:flex-end; gap:4px; text-align:right; }
        .leave-allocation-remaining-total { padding:5px 9px; border-radius:8px; background:#eef2ff; color:#4338ca; font-size:12px; font-weight:750; white-space:nowrap; }
        .leave-allocation-footer-action { display:inline-flex; align-items:center; gap:5px; border:0; background:transparent; color:${T.primary}; font:inherit; font-weight:700; cursor:pointer; }
        .leave-allocation-row-actions { position:relative; flex:none; }
        .leave-allocation-row-menu { position:absolute; z-index:5; right:0; top:calc(100% + 5px); width:145px; padding:.3rem; background:${T.surface}; border:1px solid ${T.border}; border-radius:9px; box-shadow:0 10px 24px rgba(15,23,42,.14); }
        .leave-allocation-row-menu button { display:flex; align-items:center; gap:.45rem; width:100%; padding:.5rem .55rem; background:transparent; border:0; border-radius:6px; color:${T.textSub}; font:inherit; font-size:.75rem; text-align:left; cursor:pointer; }
        .leave-allocation-row-menu button:hover { color:${T.primary}; background:${T.surfaceAlt}; }
        .leave-allocation-filter-grid { display:grid; grid-template-columns:repeat(3,minmax(150px,1fr)) auto; gap:.75rem; align-items:end; margin-top:.9rem; padding:1rem; background:${T.surfaceAlt}; border:1px solid ${T.border}; border-radius:10px; }
        .leave-allocation-select { width:100%; padding:.58rem .7rem; border:1px solid ${T.borderStrong}; border-radius:8px; background:${T.surface}; color:${T.text}; font:inherit; font-size:.82rem; outline:none; }
        .leave-allocation-select:focus { border-color:${T.primaryLight}; box-shadow:0 0 0 3px ${T.primaryPale}; }
        .leave-allocation-page .input-wrapper:focus-within { border-color:${T.primaryLight}; box-shadow:0 0 0 3px ${T.primaryPale}; }
        .leave-allocation-action-menu { position:absolute; z-index:20; right:0; top:calc(100% + 7px); width:220px; padding:.35rem; background:${T.surface}; border:1px solid ${T.border}; border-radius:10px; box-shadow:0 14px 32px rgba(15,23,42,.14); }
        .leave-allocation-menu-item { display:flex; align-items:center; width:100%; padding:.6rem .65rem; border:0; border-radius:7px; background:transparent; color:${T.textSub}; text-align:left; cursor:pointer; font:inherit; font-size:.82rem; }
        .leave-allocation-menu-item:hover { background:${T.surfaceAlt}; color:${T.primary}; }
        .leave-allocation-icon-button { width:2rem; height:2rem; display:grid; place-items:center; padding:0; border:1px solid ${T.border}; border-radius:7px; background:${T.surface}; color:${T.textSub}; cursor:pointer; transition:all .15s; }
        .leave-allocation-icon-button:hover { border-color:${T.primaryBorder}; background:${T.primaryPale}; color:${T.primary}; }
        .leave-allocation-page .modal { border:1px solid ${T.border}; border-radius:14px; box-shadow:0 22px 65px rgba(15,23,42,.2); }
        .leave-allocation-page .modal-overlay { background:rgba(15,23,42,.48); backdrop-filter:blur(3px); }
        .leave-allocation-page .modal-header { background:${T.surfaceAlt}!important; border-bottom:1px solid ${T.border}!important; }
        .leave-allocation-page .modal-header .modal-title { color:${T.text}!important; font-weight:750; }
        .leave-allocation-page .modal-header > div > div:first-child { background:${T.primary}!important; box-shadow:none!important; }
        .leave-allocation-page .modal-content { color:${T.text}; }
        .leave-allocation-page .modal-content input:not([type=checkbox]), .leave-allocation-page .modal-content select, .leave-allocation-page .modal-content textarea { border-color:${T.borderStrong}!important; border-radius:8px!important; color:${T.text}!important; font-family:inherit!important; }
        .leave-allocation-page .modal-content input:focus, .leave-allocation-page .modal-content select:focus, .leave-allocation-page .modal-content textarea:focus { border-color:${T.primaryLight}!important; box-shadow:0 0 0 3px ${T.primaryPale}!important; outline:none!important; }
        .leave-allocation-page .modal-footer { background:${T.surfaceAlt}!important; border-top:1px solid ${T.border}!important; }
        @media(max-width:900px) {
          .leave-allocation-summary { grid-template-columns:repeat(2,minmax(0,1fr)); }
          .leave-allocation-toolbar { grid-template-columns:minmax(180px,1fr) auto auto; }
          .leave-allocation-search { grid-column:1 / -1; grid-row:1; }
          .leave-allocation-filter-grid { grid-template-columns:repeat(2,minmax(140px,1fr)); }
        }
        @media(max-width:560px) {
          .leave-allocation-page { padding:1rem!important; }
          .leave-allocation-summary { gap:.55rem; }
          .leave-allocation-metric { padding:.75rem; gap:.55rem; }
          .leave-allocation-metric-icon { width:2.1rem; height:2.1rem; }
          .leave-allocation-toolbar { grid-template-columns:1fr 1fr; }
          .leave-allocation-search { grid-column:1 / -1; }
          .leave-allocation-filter-grid { grid-template-columns:1fr; }
        }
        @media(max-width:380px) { .leave-allocation-staff-grid { grid-template-columns:minmax(0,1fr); padding:12px; } }
      `}</style>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'1rem', flexWrap:'wrap', padding:'0.25rem 0 0.35rem' }}>
        <div>
          <p style={{ margin:'0 0 .35rem', color:T.primary, fontSize:'.68rem', fontWeight:800, letterSpacing:'.12em', textTransform:'uppercase' }}>People · Leave administration</p>
          <h1 style={{ margin:0, color:T.text, fontSize:'1.55rem', lineHeight:1.2, fontWeight:750, letterSpacing:'-.025em' }}>Leave Allocations</h1>
          <p style={{ margin:'.4rem 0 0', color:T.textMuted, fontSize:'.86rem' }}>Review staff balances and manage leave entitlements by cycle.</p>
        </div>
        <button onClick={() => { loadStaffMembers(); setShowCreateModal(true); }} style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', gap:'.45rem', padding:'.65rem 1rem', color:'#fff', background:T.primary, border:0, borderRadius:9, fontSize:'.84rem', fontWeight:700, cursor:'pointer', boxShadow:'0 3px 9px rgba(30,64,175,.18)' }}>
          <Plus size={16} /> New allocation
        </button>
      </div>

      {successMessage && (
        <div style={{ marginBottom: '1.25rem', padding: '0.75rem 1rem', background: T.successPale, border: `1px solid ${T.successBorder}`, borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <CheckCircle size={15} color={T.success} />
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#065f46', flex: 1, fontWeight: 500 }}>{successMessage}</p>
          <button onClick={() => setSuccessMessage(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: T.success, display: 'flex' }}><X size={14} /></button>
        </div>
      )}

      {error && (
        <div style={{ marginBottom: '1.25rem', padding: '0.75rem 1rem', background: T.dangerPale, border: `1px solid ${T.dangerBorder}`, borderRadius: '10px', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <AlertCircle size={15} color={T.danger} />
          <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f1d1d', flex: 1, fontWeight: 500 }}>{error}</p>
          <button onClick={() => setError(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: T.danger, display: 'flex' }}><X size={14} /></button>
        </div>
      )}

      {/* Summary strip */}
      <div className="leave-allocation-summary">
        <div className="leave-allocation-metric">
          <div className="leave-allocation-metric-icon" style={{ background:T.primaryPale, color:T.primary }}><Users size={17} /></div>
          <div>
            <p style={{ margin:0, color:T.textMuted, fontSize:'.67rem', fontWeight:700, letterSpacing:'.06em', textTransform:'uppercase' }}>{selectedUserId || selectedLeaveTypeId || selectedYear || searchInput ? 'Matching staff' : 'Staff with allocations'}</p>
            <p style={{ margin:'.25rem 0 0', color:T.text, fontSize:'1.35rem', lineHeight:1.1, fontWeight:750 }}>{pagination?.totalRecords ?? allocations.length}</p>
          </div>
        </div>
        <div className="leave-allocation-metric">
          <div className="leave-allocation-metric-icon" style={{ background:T.successPale, color:T.success }}><CheckCircle size={17} /></div>
          <div>
            <p style={{ margin:0, color:T.textMuted, fontSize:'.67rem', fontWeight:700, letterSpacing:'.06em', textTransform:'uppercase' }}>Allocated · current page</p>
            <p style={{ margin:'.25rem 0 0', color:T.text, fontSize:'1.35rem', lineHeight:1.1, fontWeight:750 }}>{totalAllocated}</p>
          </div>
        </div>
        <div className="leave-allocation-metric">
          <div className="leave-allocation-metric-icon" style={{ background:T.warningPale, color:T.warning }}><Calendar size={17} /></div>
          <div>
            <p style={{ margin:0, color:T.textMuted, fontSize:'.67rem', fontWeight:700, letterSpacing:'.06em', textTransform:'uppercase' }}>Used · current page</p>
            <p style={{ margin:'.25rem 0 0', color:T.text, fontSize:'1.35rem', lineHeight:1.1, fontWeight:750 }}>{totalUsed}</p>
          </div>
        </div>
        <div className="leave-allocation-metric">
          <div className="leave-allocation-metric-icon" style={{ background:T.purplePale, color:T.purple }}><TrendingUp size={17} /></div>
          <div>
            <p style={{ margin:0, color:T.textMuted, fontSize:'.67rem', fontWeight:700, letterSpacing:'.06em', textTransform:'uppercase' }}>Remaining · current page</p>
            <p style={{ margin:'.25rem 0 0', color:T.text, fontSize:'1.35rem', lineHeight:1.1, fontWeight:750 }}>{totalRemaining}</p>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding:'1rem', borderRadius:12 }}>
        <div className="leave-allocation-toolbar">
          <div className="input-wrapper leave-allocation-search">
            <div className="input-icon"><Search className="w-4 h-4" /></div>
            <input
              type="text" placeholder="Search staff name or leave type…"
              aria-label="Search leave allocations"
              className="input input-with-icon"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setSearchTerm(searchInput.trim()); } }}
            />
          </div>
          <button onClick={() => setShowFilters(!showFilters)} style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', gap:'.4rem', padding:'.57rem .75rem', border:`1px solid ${showFilters ? T.primaryBorder : T.border}`, borderRadius:8, color:showFilters ? T.primary : T.textSub, background:showFilters ? T.primaryPale : T.surface, fontSize:'.8rem', fontWeight:650, cursor:'pointer', whiteSpace:'nowrap' }} aria-expanded={showFilters}>
            <Filter size={15} /> Filters {(selectedUserId || selectedLeaveTypeId || selectedYear) && <span style={{ display:'grid', placeItems:'center', width:17, height:17, borderRadius:99, background:T.primary, color:'#fff', fontSize:'.65rem' }}>{[selectedUserId,selectedLeaveTypeId,selectedYear].filter(Boolean).length}</span>}
          </button>
          <button onClick={fetchData} className="leave-allocation-icon-button" aria-label="Refresh leave allocations" title="Refresh">
            <RefreshCw size={15} className={refreshing || loading ? 'animate-spin' : ''} />
          </button>
          <div style={{ position:'relative' }}>
            <button onClick={() => setShowAllocationActions(open => !open)} style={{ display:'inline-flex', alignItems:'center', gap:'.4rem', padding:'.57rem .75rem', border:`1px solid ${T.border}`, borderRadius:8, color:T.textSub, background:T.surface, fontSize:'.8rem', fontWeight:650, cursor:'pointer', whiteSpace:'nowrap' }} aria-expanded={showAllocationActions} aria-haspopup="menu">
              <Users size={15} /> Actions <ChevronDown size={14} />
            </button>
            {showAllocationActions && <div className="leave-allocation-action-menu" role="menu">
              <button role="menuitem" onClick={() => { loadStaffMembers(); setShowBulkModal(true); setShowAllocationActions(false); }} className="leave-allocation-menu-item"><Users size={15} style={{ marginRight:'.55rem', color:T.primary }} /> Bulk allocate to staff</button>
              <button role="menuitem" onClick={() => { setShowBulkAllModal(true); setShowAllocationActions(false); }} className="leave-allocation-menu-item"><UserPlus size={15} style={{ marginRight:'.55rem', color:T.primary }} /> Allocate to all staff</button>
              <div style={{ height:1, background:T.border, margin:'.25rem .4rem' }} />
              <button role="menuitem" onClick={() => { setShowExportModal(true); setShowAllocationActions(false); }} className="leave-allocation-menu-item"><Download size={15} style={{ marginRight:'.55rem', color:T.textMuted }} /> Export allocations</button>
            </div>}
          </div>
        </div>

        {showFilters && (
          <div className="leave-allocation-filter-grid">
            <div>
              <label style={{ display:'block', marginBottom:'.35rem', color:T.textMuted, fontSize:'.68rem', fontWeight:750, letterSpacing:'.06em', textTransform:'uppercase' }}>Leave cycle year</label>
              <select className="leave-allocation-select" value={selectedYear} onChange={e => setSelectedYear(e.target.value ? Number(e.target.value) : '')}>
                <option value="">All</option>
                {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display:'block', marginBottom:'.35rem', color:T.textMuted, fontSize:'.68rem', fontWeight:750, letterSpacing:'.06em', textTransform:'uppercase' }}>Staff member</label>
              <select className="leave-allocation-select" value={selectedUserId} onChange={e => setSelectedUserId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">All</option>
                {staffMembers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display:'block', marginBottom:'.35rem', color:T.textMuted, fontSize:'.68rem', fontWeight:750, letterSpacing:'.06em', textTransform:'uppercase' }}>Leave type</label>
              <select className="leave-allocation-select" value={selectedLeaveTypeId} onChange={e => setSelectedLeaveTypeId(e.target.value ? Number(e.target.value) : '')}>
                <option value="">All</option>
                {leaveTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            {(selectedUserId || selectedLeaveTypeId || selectedYear || searchInput) && (
              <button type="button" onClick={() => { setSelectedUserId(''); setSelectedLeaveTypeId(''); setSelectedYear(''); setSearchInput(''); setSearchTerm(''); }} style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', gap:'.3rem', padding:'.55rem .7rem', border:'1px solid transparent', borderRadius:8, background:'transparent', color:T.primary, fontSize:'.78rem', fontWeight:700, cursor:'pointer', whiteSpace:'nowrap' }}>
                <X size={14} /> Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {(selectedAllocationIds.length > 0 || selectAllMode !== 'none') && (
        <div style={{ padding:'.7rem .9rem', background:T.primaryPale, border:`1px solid ${T.primaryBorder}`, borderRadius:10, display:'flex', alignItems:'center', justifyContent:'space-between', gap:'.75rem', flexWrap:'wrap' }}>
          <span style={{ display:'inline-flex', alignItems:'center', gap:'.5rem', color:T.primary, fontSize:'.82rem', fontWeight:700 }}><CheckCircle size={15} />{selectAllMode === 'all' ? 'All filtered allocations selected' : `${selectedAllocationIds.length} allocation${selectedAllocationIds.length === 1 ? '' : 's'} selected`}</span>
          <div style={{ display:'flex', alignItems:'center', gap:'.5rem' }}>
            <button onClick={() => { setSelectedAllocationIds([]); setSelectAllMode('none'); }} style={{ padding:'.45rem .65rem', border:0, background:'transparent', color:T.primary, fontSize:'.78rem', fontWeight:700, cursor:'pointer' }}>Clear selection</button>
            <button onClick={handleBulkDelete} style={{ display:'inline-flex', alignItems:'center', gap:'.35rem', padding:'.48rem .7rem', border:0, borderRadius:7, background:T.danger, color:'#fff', fontSize:'.78rem', fontWeight:700, cursor:'pointer' }}><Trash2 size={14} /> Delete selected</button>
          </div>
        </div>
      )}

      <div className="card" style={{ overflow:'hidden', borderRadius:12 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'.75rem', padding:'1rem 1.1rem', flexWrap:'wrap' }}>
          <div>
            <h2 style={{ margin:0, color:T.text, fontSize:'.95rem', fontWeight:750 }}>Staff leave balances</h2>
            <p style={{ margin:'.25rem 0 0', color:T.textMuted, fontSize:'.76rem' }}>Each card shows a staff member’s total balance and breakdown by leave type.</p>
          </div>
          <label style={{ display:'inline-flex', alignItems:'center', gap:'.45rem', color:T.textSub, fontSize:'.78rem', fontWeight:650, cursor:'pointer' }}>
            <input type="checkbox" aria-label="Select all staff allocations on this page" checked={allocations.length > 0 && allocations.every(a => isSelected(a.id))} onChange={toggleSelectAll} style={{ width:15, height:15, accentColor:T.primary, cursor:'pointer' }} /> Select page
          </label>
        </div>
        {refreshing && <div role="status" aria-live="polite" style={{ display:'flex', alignItems:'center', gap:'.4rem', padding:'0 .1rem .65rem 1.1rem', color:T.textMuted, fontSize:'.74rem' }}><RefreshCw size={13} className="animate-spin" /> Updating staff balances</div>}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={pagination?.totalRecords || 0}
          pageSize={limit}
          onPageChange={setCurrentPage}
          onPageSizeChange={setLimit}
          pageSizeOptions={[10, 20, 25, 50, 100]}
          itemLabel="staff members"
        />

        {loading ? (
          <div style={{ minHeight:240, display:'grid', placeItems:'center', color:T.textMuted, fontSize:'.85rem' }}>
            <span style={{ display:'inline-flex', alignItems:'center', gap:'.55rem' }}><RefreshCw size={17} className="animate-spin" style={{ color:T.primaryLight }} /> Loading staff balances…</span>
          </div>
        ) : staffGroups.length === 0 ? (
          <div style={{ minHeight:270, display:'grid', placeItems:'center', padding:'2rem 1rem', textAlign:'center' }}>
            <div>
              <div style={{ display:'grid', placeItems:'center', width:54, height:54, margin:'0 auto .9rem', borderRadius:15, background:T.primaryPale, color:T.primary }}><Users size={24} /></div>
              <p style={{ margin:'0 0 .3rem', color:T.text, fontSize:'.92rem', fontWeight:750 }}>No staff allocations found</p>
              <p style={{ margin:'0 0 1rem', color:T.textMuted, fontSize:'.8rem' }}>{searchInput || searchTerm || selectedUserId || selectedLeaveTypeId || selectedYear ? 'Try clearing a filter or changing your search.' : 'Create an allocation to start tracking staff leave balances.'}</p>
              {!searchInput && !searchTerm && !selectedUserId && !selectedLeaveTypeId && !selectedYear && <button onClick={() => { loadStaffMembers(); setShowCreateModal(true); }} style={{ display:'inline-flex', alignItems:'center', gap:'.35rem', padding:'.58rem .8rem', border:0, borderRadius:8, color:'#fff', background:T.primary, fontSize:'.78rem', fontWeight:700, cursor:'pointer' }}><Plus size={14} /> New allocation</button>}
            </div>
          </div>
        ) : (
          <div className="leave-allocation-staff-grid">
            {staffGroups.map(group => {
              const categories = group.allocations.map(allocation => {
                const maxDays = (Number(allocation.allocated_days) || 0) + (Number(allocation.carried_over_days) || 0);
                const usedDays = Number(allocation.used_days) || 0;
                const remainingDays = maxDays - usedDays;
                const percentage = maxDays > 0 ? Math.min((usedDays / maxDays) * 100, 100) : 0;
                return { allocation, leaveType:allocation.leave_type_name || `Type ${allocation.leave_type_id}`, maxDays, usedDays, remainingDays, percentage };
              });
              const totalMax = categories.reduce((sum, category) => sum + category.maxDays, 0);
              const totalUsed = categories.reduce((sum, category) => sum + category.usedDays, 0);
              const totalRemaining = totalMax - totalUsed;
              const nearLimitCount = categories.filter(category => category.percentage >= 80).length;
              const groupIsSelected = group.allocations.every(a => isSelected(a.id));
              const staff = staffMembers.find(member => member.userId === group.userId || member.id === group.userId);
              const staffName = group.userName || group.allocations[0]?.user_name || `User ${group.userId}`;
              const department = group.department?.trim() || staff?.department?.trim() || 'Unassigned';
              const position = group.position?.trim() || staff?.position?.trim() || '';
              const subtitle = [position, department].filter(Boolean).join(' · ') || staff?.email || 'Staff member';
              const isCollapsed = !expandedStaffIds.has(group.userId);
              const visibleCategories = isCollapsed ? categories.slice(0, 1) : categories;
              return (
                <article key={group.userId} className="leave-allocation-staff-card">
                  <div className="leave-allocation-card-header">
                    <div style={{ display:'flex', alignItems:'center', gap:'.65rem', minWidth:0 }}>
                      <span aria-hidden="true" style={{ display:'grid', placeItems:'center', width:34, height:34, flex:'none', borderRadius:'50%', background:'#e5eaff', color:'#3730a3', fontSize:'.7rem', fontWeight:800 }}>{initials(staffName)}</span>
                      <div style={{ minWidth:0, flex:1 }}>
                        <h3 style={{ margin:0, color:T.text, fontSize:'.86rem', lineHeight:1.2, fontWeight:750, whiteSpace:'normal', overflowWrap:'anywhere' }}>{staffName}</h3>
                        <p style={{ margin:'.2rem 0 0', color:T.textMuted, fontSize:'.68rem', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{subtitle}</p>
                      </div>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:'.55rem', flex:'none' }}>
                      <div className="leave-allocation-card-summary">
                        <span className="leave-allocation-remaining-total">{totalRemaining}d left</span>
                        <span style={{ color:'#64748b', fontSize:'.67rem', fontVariantNumeric:'tabular-nums', whiteSpace:'nowrap' }}><strong style={{ color:T.text }}>{totalUsed} / {totalMax}</strong> days used</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedStaffIds(current => {
                          const next = new Set(current);
                          if (next.has(group.userId)) next.delete(group.userId);
                          else next.add(group.userId);
                          return next;
                        })}
                        aria-expanded={!isCollapsed}
                        aria-controls={`leave-allocation-details-${group.userId}`}
                        aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} leave details for ${staffName}`}
                        title={`${isCollapsed ? 'Expand' : 'Collapse'} leave details`}
                        className="leave-allocation-icon-button"
                      >
                        {isCollapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
                      </button>
                      <input type="checkbox" aria-label={`Select all allocations for ${staffName}`} checked={groupIsSelected} onChange={() => {
                        if (groupIsSelected) {
                          setSelectedAllocationIds(ids => ids.filter(id => !group.allocations.some(a => a.id === id)));
                          setSelectAllMode('none');
                        } else {
                          setSelectedAllocationIds(ids => Array.from(new Set([...ids, ...group.allocations.map(a => a.id)])));
                        }
                      }} style={{ width:15, height:15, flex:'none', accentColor:T.primary, cursor:'pointer' }} />
                    </div>
                  </div>

                  <div id={`leave-allocation-details-${group.userId}`} className="leave-allocation-card-body">
                    {visibleCategories.map(category => {
                      const { allocation:a, leaveType, maxDays, usedDays, remainingDays, percentage } = category;
                      const leaveTone = getUsageTone(percentage);
                      const allocationSelected = isSelected(a.id);
                      return (
                        <div key={a.id} className="leave-allocation-detail">
                          <div style={{ display:'flex', flexDirection:'column', gap:'.5rem' }}>
                            <div style={{ display:'flex', alignItems:'center', gap:'.45rem', minWidth:0, fontSize:13 }}>
                              <span aria-hidden="true" style={{ width:7, height:7, borderRadius:99, flex:'none', background:leaveTone.bar }} />
                              <span title={`${leaveType} · ${new Date(a.cycle_start_date).toLocaleDateString()} – ${new Date(a.cycle_end_date).toLocaleDateString()}`} style={{ flex:1, minWidth:0, color:T.text, fontSize:13, fontWeight:600, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{leaveType}</span>
                              <span style={{ color:T.textSub, fontSize:12, whiteSpace:'nowrap', fontVariantNumeric:'tabular-nums' }}><strong style={{ color:T.text }}>{usedDays} / {maxDays}d</strong></span>
                              <span style={{ padding:'.2rem .42rem', borderRadius:6, background:leaveTone.track, color:leaveTone.color, fontSize:11, fontWeight:650, whiteSpace:'nowrap' }}>{remainingDays} left</span>
                              <div className="leave-allocation-row-actions">
                                <button onClick={() => setOpenAllocationMenuId(openAllocationMenuId === a.id ? null : a.id)} className="leave-allocation-icon-button" title="Allocation actions" aria-label={`Actions for ${a.leave_type_name || 'leave'} allocation for ${staffName}`} aria-expanded={openAllocationMenuId === a.id}><MoreHorizontal size={15} /></button>
                                {openAllocationMenuId === a.id && <div className="leave-allocation-row-menu" role="menu">
                                  <button role="menuitem" onClick={() => { setSelectedAllocation(a); setShowDetailsModal(true); setOpenAllocationMenuId(null); }}><Eye size={13} /> View details</button>
                                  <button role="menuitem" onClick={() => { openEditModal(a); setOpenAllocationMenuId(null); }}><Edit3 size={13} /> Edit allocation</button>
                                  <button role="menuitem" onClick={() => { setSelectedAllocation(a); setShowDeleteModal(true); setOpenAllocationMenuId(null); }}><Trash2 size={13} /> Delete allocation</button>
                                  <button role="menuitem" onClick={() => { toggleSelection(a.id); setOpenAllocationMenuId(null); }}><CheckCircle size={13} /> {allocationSelected ? 'Deselect' : 'Select'}</button>
                                </div>}
                              </div>
                            </div>
                            <div aria-label={`${Math.round(percentage)} percent used`} role="img" style={{ height:8, width:'100%', borderRadius:999, background:'#f1f5f9', overflow:'hidden' }}>
                              <div style={{ height:'100%', width:`${percentage}%`, borderRadius:999, background:leaveTone.bar, transition:'width .3s ease' }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {isCollapsed && categories.length > visibleCategories.length && (
                      <button
                        type="button"
                        onClick={() => setExpandedStaffIds(current => {
                          const next = new Set(current);
                          next.add(group.userId);
                          return next;
                        })}
                        style={{ alignSelf:'flex-start', marginTop:'.6rem', padding:0, border:0, background:'transparent', color:T.primary, fontSize:'.75rem', fontWeight:700, cursor:'pointer' }}
                      >
                        + {categories.length - visibleCategories.length} more leave type{categories.length - visibleCategories.length === 1 ? '' : 's'}
                      </button>
                    )}
                  </div>
                  <div className="leave-allocation-card-footer">
                    <span style={{ color:nearLimitCount > 0 ? '#ef4444' : T.textMuted, fontWeight:nearLimitCount > 0 ? 650 : 500 }}>
                      {nearLimitCount > 0 ? `${nearLimitCount} leave type${nearLimitCount === 1 ? '' : 's'} near limit` : 'All balances healthy'}
                    </span>
                    <button className="leave-allocation-footer-action" onClick={() => { setSelectedAllocation(group.allocations[0]); setShowDetailsModal(true); }} aria-label={`View leave allocation details for ${staffName}`}>
                      <Eye size={14} /> View details
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="modal-overlay" onClick={() => { setShowCreateModal(false); resetCreateForm(); }}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <div className="icon-wrapper" style={{ backgroundColor: 'var(--primary-600)', width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Plus className="w-5 h-5" style={{ color: 'white' }} />
                </div>
                <div><h3 className="modal-title">Create Leave Allocation</h3><p className="text-sm text-muted">Allocate leave days to a staff member</p></div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => { setShowCreateModal(false); resetCreateForm(); }}><X className="w-5 h-5" /></button>
            </div>
            <div className="modal-content">
              {createModalError && (
                <div className="p-4 bg-orange-50 border-2 border-orange-300 rounded-lg flex items-start gap-3 mb-4">
                  <AlertCircle className="w-6 h-6 text-orange-600 mt-0.5" />
                  <div className="flex-1"><p className="text-base font-bold text-orange-900">Error</p><p className="text-sm font-semibold text-orange-800 mt-1">{createModalError}</p></div>
                  <button type="button" onClick={() => setCreateModalError(null)} className="text-orange-600 hover:text-orange-800"><X className="w-5 h-5" /></button>
                </div>
              )}
              <div className="space-y-5">
                <div><label className="block text-sm font-medium text-gray-700 mb-2">Staff Member *</label>
                  <select value={createForm.user_id || ''} onChange={e => setCreateForm({ ...createForm, user_id: Number(e.target.value) })} className="input w-full">
                    <option value="" disabled>Select Staff</option>
                    {staffMembers.map(s => <option key={`${s.id}-${s.recordId}`} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-2">Leave Type *</label>
                  <select value={createForm.leave_type_id || ''} onChange={e => setCreateForm({ ...createForm, leave_type_id: Number(e.target.value) })} className="input w-full">
                    <option value="" disabled>Select Leave Type</option>
                    {leaveTypes.map(t => <option key={t.id} value={t.id}>{t.name} &mdash; {t.daysPerYear} days/year</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="block text-sm font-medium text-gray-700 mb-2">Allocated Days *</label>
                    <input type="number" min="0" value={createForm.allocated_days || ''} onChange={e => setCreateForm({ ...createForm, allocated_days: Number(e.target.value) })} className="input w-full" /></div>
                  <div><label className="block text-sm font-medium text-gray-700 mb-2">Carried Over Days</label>
                    <input type="number" min="0" value={createForm.carried_over_days || ''} onChange={e => setCreateForm({ ...createForm, carried_over_days: Number(e.target.value) })} className="input w-full" /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="block text-sm font-medium text-gray-700 mb-2">Cycle Start *</label><input type="date" value={createForm.cycle_start_date} onChange={e => setCreateForm({ ...createForm, cycle_start_date: e.target.value })} className="input w-full" /></div>
                  <div><label className="block text-sm font-medium text-gray-700 mb-2">Cycle End *</label><input type="date" value={createForm.cycle_end_date} onChange={e => setCreateForm({ ...createForm, cycle_end_date: e.target.value })} className="input w-full" /></div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={() => { setShowCreateModal(false); resetCreateForm(); }} className="btn btn-outline">Cancel</button>
              <button type="button" onClick={handleCreateAllocation} className="btn btn-primary">Create Allocation</button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Allocation Modal */}
      {showBulkModal && (
        <div className="modal-overlay" onClick={() => setShowBulkModal(false)}>
          <div className="modal modal-lg" onClick={e => e.stopPropagation()} style={{ maxWidth: '42rem' }}>
            <div className="modal-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.35rem 1.6rem', borderBottom: '1px solid #f0f0f4', background: 'linear-gradient(135deg, #fafbff 0%, #f4f6fc 100%)', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ width: '2.75rem', height: '2.75rem', borderRadius: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#4f46e5', boxShadow: '0 4px 12px #4f46e555', flexShrink: 0 }}><Users size={18} color="#fff" /></div>
                <div>
                  <p style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f1117', letterSpacing: '-0.01em' }}>Bulk Allocate Leave</p>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#8b8fa8', marginTop: '0.1rem' }}>{bulkForm.user_ids?.length ? `${bulkForm.user_ids.length} staff selected` : 'Select staff members below'}</p>
                </div>
              </div>
              <button onClick={() => setShowBulkModal(false)} style={{ width: '2rem', height: '2rem', borderRadius: '0.5rem', border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b8fa8', flexShrink: 0 }}><X size={16} /></button>
            </div>
            <div className="modal-content" style={{ flex: 1, overflowY: 'auto', padding: '1.5rem 1.6rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Leave Type <span style={{ color: '#ef4444' }}>*</span></label>
                    <select style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', cursor: 'pointer', boxSizing: 'border-box' }}
                      value={bulkForm.leave_type_id || ''} onChange={e => setBulkForm({ ...bulkForm, leave_type_id: Number(e.target.value) })}>
                      <option value="" disabled>Select type&hellip;</option>
                      {leaveTypes.map(t => <option key={t.id} value={t.id} style={{ color: '#0f1117' }}>{t.name} ({t.daysPerYear} days/yr)</option>)}
                    </select>
                  </div>
                  <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Days <span style={{ color: '#ef4444' }}>*</span></label>
                    <input type="number" min="0" style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                      placeholder="e.g. 21" value={bulkForm.allocated_days || ''} onChange={e => setBulkForm({ ...bulkForm, allocated_days: Number(e.target.value) })} />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Cycle Start <span style={{ color: '#ef4444' }}>*</span></label>
                    <input type="date" style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                      value={bulkForm.cycle_start_date} onChange={e => setBulkForm({ ...bulkForm, cycle_start_date: e.target.value })} />
                  </div>
                  <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Cycle End <span style={{ color: '#ef4444' }}>*</span></label>
                    <input type="date" style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                      value={bulkForm.cycle_end_date} onChange={e => setBulkForm({ ...bulkForm, cycle_end_date: e.target.value })} />
                  </div>
                </div>
                <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Carried Over Days</label>
                  <input type="number" min="0" style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', boxSizing: 'border-box' }}
                    placeholder="0" value={bulkForm.carried_over_days || ''} onChange={e => setBulkForm({ ...bulkForm, carried_over_days: Number(e.target.value) })} />
                </div>
                <div><label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#3d3f52', marginBottom: '0.45rem' }}>Select Staff <span style={{ color: '#ef4444' }}>*</span></label>
                  <div style={{ position: 'relative', marginBottom: '0.75rem' }}>
                    <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#8b8fa8' }} />
                    <input type="text" placeholder="Search by name or email&hellip;" value={bulkStaffSearch} onChange={e => setBulkStaffSearch(e.target.value)}
                      style={{ width: '100%', padding: '0.6rem 0.9rem', border: '1.5px solid #e8eaf0', borderRadius: '0.6rem', fontSize: '0.875rem', color: '#0f1117', background: '#fff', outline: 'none', paddingLeft: '2.25rem', boxSizing: 'border-box' }} />
                  </div>
                  {bulkForm.user_ids && bulkForm.user_ids.length > 0 && (
                    <div style={{ border: '1.5px solid #e8eaf0', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '0.75rem', background: '#fafbff' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#8b8fa8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Selected &middot; {bulkForm.user_ids.length}</span>
                        <button onClick={() => setBulkForm({ ...bulkForm, user_ids: [] })} style={{ fontSize: '0.74rem', color: '#8b8fa8', background: 'none', border: 'none', cursor: 'pointer' }}>Clear all</button>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', maxHeight: '7rem', overflowY: 'auto' }}>
                        {bulkForm.user_ids.map(uid => {
                          const s = staffMembers.find(x => x.id === uid);
                          if (!s) return null;
                          return (
                            <span key={uid} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.3rem 0.65rem', background: '#f0f1fa', border: '1px solid #e3e5f5', borderRadius: '100px', fontSize: '0.72rem', fontWeight: 600, color: '#4b4f72' }}>
                              <span>{s.name.split(' ')[0]}</span>
                              <button onClick={() => setBulkForm({ ...bulkForm, user_ids: bulkForm.user_ids?.filter(i => i !== uid) })}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#8b8fa8', padding: 0, display: 'flex', alignItems: 'center' }}><X size={11} /></button>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div style={{ border: '1.5px solid #e8eaf0', borderRadius: '0.75rem', overflowY: 'auto', maxHeight: '14rem', background: '#fff' }}>
                    {bulkStaffSearch ? (
                      staffMembers.filter(s => { const q = bulkStaffSearch.toLowerCase(); return (s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)) && !bulkForm.user_ids?.includes(s.id); })
                        .map((s, i, arr) => (
                          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.9rem', cursor: 'pointer', background: 'transparent', border: 'none', width: '100%', textAlign: 'left', borderBottom: i < arr.length - 1 ? '1px solid #f3f4f8' : 'none' }}
                            onMouseEnter={e => e.currentTarget.style.background = '#f7f8fc'}
                            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                            onClick={() => setBulkForm({ ...bulkForm, user_ids: [...(bulkForm.user_ids || []), s.id] })}>
                            <div style={{ width: '2.2rem', height: '2.2rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: avatarColor(s.name), flexShrink: 0, fontSize: '0.7rem', fontWeight: 700, color: '#fff' }}>{initials(s.name)}</div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f1117' }}>{s.name}</div>
                              <div style={{ fontSize: '0.74rem', color: '#8b8fa8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.email}</div>
                            </div>
                            <div style={{ width: '1.9rem', height: '1.9rem', borderRadius: '50%', border: '1.5px solid #e3e5f5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b8fa8', flexShrink: 0 }}><Plus size={13} /></div>
                          </div>
                        ))
                    ) : (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#8b8fa8', fontSize: '0.83rem' }}>
                        <Users size={22} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                        <div>Type to search staff members</div>
                      </div>
                    )}
                    {bulkStaffSearch && staffMembers.filter(s => { const q = bulkStaffSearch.toLowerCase(); return (s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)) && !bulkForm.user_ids?.includes(s.id); }).length === 0 && (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#8b8fa8', fontSize: '0.83rem' }}>No results for &ldquo;{bulkStaffSearch}&rdquo;</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.6rem' }}>
                    <button style={{ flex: 1, padding: '0.55rem 1.2rem', borderRadius: '0.6rem', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                      onClick={() => setBulkForm({ ...bulkForm, user_ids: staffMembers.map(s => s.id) })}>Select All ({staffMembers.length})</button>
                    {bulkForm.user_ids && bulkForm.user_ids.length > 0 && (
                      <button style={{ padding: '0.55rem 1.2rem', borderRadius: '0.6rem', border: '1.5px solid #e3e5f5', background: '#fff', color: '#5a5d78', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}
                        onClick={() => setBulkForm({ ...bulkForm, user_ids: [] })}>Clear</button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer" style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', padding: '1.1rem 1.6rem', borderTop: '1px solid #f0f0f4', background: '#fafbff', flexShrink: 0 }}>
              <button type="button" onClick={() => { setShowBulkModal(false); resetBulkForm(); }} style={{ padding: '0.55rem 1.2rem', borderRadius: '0.6rem', border: '1.5px solid #e3e5f5', background: '#fff', color: '#5a5d78', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
              <button type="button" onClick={handleBulkAllocate} disabled={!bulkForm.leave_type_id || !bulkForm.allocated_days || !bulkForm.user_ids?.length}
                style={{ padding: '0.55rem 1.2rem', borderRadius: '0.6rem', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '0.85rem', fontWeight: 600, cursor: (!bulkForm.leave_type_id || !bulkForm.allocated_days || !bulkForm.user_ids?.length) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', opacity: (!bulkForm.leave_type_id || !bulkForm.allocated_days || !bulkForm.user_ids?.length) ? 0.45 : 1 }}>
                <Users size={15} /> Allocate to {bulkForm.user_ids?.length || 0} Staff
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Allocate All Modal */}
      {showBulkAllModal && (
        <div className="modal-overlay" onClick={() => setShowBulkAllModal(false)}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <div className="icon-wrapper" style={{ backgroundColor: 'var(--primary-600)', width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <UserPlus className="w-5 h-5" style={{ color: 'white' }} />
                </div>
                <div><h3 className="modal-title">Allocate to All Active Users</h3><p className="text-sm text-muted">Create allocations for all active staff members</p></div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowBulkAllModal(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="modal-content">
              <div className="space-y-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Leave Type *</label>
                  <select value={bulkAllForm.leave_type_id || ''} onChange={e => setBulkAllForm({ ...bulkAllForm, leave_type_id: Number(e.target.value) })} className="input w-full" style={{ backgroundColor: 'white', color: '#1f2937' }}>
                    <option value="" disabled>Select Leave Type</option>
                    {leaveTypes.map(t => <option key={t.id} value={t.id} style={{ color: '#1f2937' }}>{t.name} ({t.daysPerYear} days/year)</option>)}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Allocated Days *</label>
                  <input type="number" min="0" value={bulkAllForm.allocated_days || ''} onChange={e => setBulkAllForm({ ...bulkAllForm, allocated_days: Number(e.target.value) })} className="input w-full" /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="block text-sm font-medium text-gray-700 mb-1">Cycle Start *</label><input type="date" value={bulkAllForm.cycle_start_date} onChange={e => setBulkAllForm({ ...bulkAllForm, cycle_start_date: e.target.value })} className="input w-full" /></div>
                  <div><label className="block text-sm font-medium text-gray-700 mb-1">Cycle End *</label><input type="date" value={bulkAllForm.cycle_end_date} onChange={e => setBulkAllForm({ ...bulkAllForm, cycle_end_date: e.target.value })} className="input w-full" /></div>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Carried Over Days</label><input type="number" min="0" value={bulkAllForm.carried_over_days || ''} onChange={e => setBulkAllForm({ ...bulkAllForm, carried_over_days: Number(e.target.value) })} className="input w-full" /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={() => { setShowBulkAllModal(false); resetBulkAllForm(); }} className="btn btn-outline">Cancel</button>
              <button type="button" onClick={handleBulkAllocateAll} className="btn btn-primary" style={{ backgroundColor: '#4f46e5', borderColor: '#4f46e5' }}>Allocate to All</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && selectedAllocation && (
        <div className="modal-overlay" onClick={() => { setShowEditModal(false); setSelectedAllocation(null); resetEditForm(); }}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <div className="icon-wrapper" style={{ backgroundColor: '#059669', width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Edit3 className="w-5 h-5" style={{ color: 'white' }} />
                </div>
                <div><h3 className="modal-title">Edit Leave Allocation</h3><p className="text-sm text-muted">Update allocation details</p></div>
              </div>
            </div>
            <form onSubmit={handleEditAllocation} className="modal-content">
              <div className="space-y-4">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <div className="text-sm text-gray-600"><strong>Staff:</strong> {selectedAllocation.user_name || `User ${selectedAllocation.user_id}`}</div>
                  <div className="text-sm text-gray-600"><strong>Leave Type:</strong> {selectedAllocation.leave_type_name || `Type ${selectedAllocation.leave_type_id}`}</div>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Allocated Days *</label>
                  <input type="number" min="0" value={editForm.allocated_days || ''} onChange={e => setEditForm({ ...editForm, allocated_days: Number(e.target.value) })} className="input w-full" /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Used Days *</label>
                  <input type="number" min="0" value={editForm.used_days || ''} onChange={e => setEditForm({ ...editForm, used_days: Number(e.target.value) })} className="input w-full" />
                  {(editForm.used_days || 0) > ((editForm.allocated_days || 0) + (editForm.carried_over_days || 0)) && (
                    <p className="mt-1 text-sm text-error-600 flex items-center gap-1"><AlertCircle className="w-3 h-3" /> Exceeds available ({(editForm.allocated_days || 0) + (editForm.carried_over_days || 0)})</p>
                  )}
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-1">Carried Over Days</label>
                  <input type="number" min="0" value={editForm.carried_over_days || ''} onChange={e => setEditForm({ ...editForm, carried_over_days: Number(e.target.value) })} className="input w-full" /></div>
                <div className="bg-primary-50 p-3 rounded-lg">
                  <p className="text-sm text-primary-800"><strong>Remaining:</strong>{' '}
                    <span className={(editForm.allocated_days || 0) + (editForm.carried_over_days || 0) - (editForm.used_days || 0) < 0 ? 'text-error-600 font-semibold' : 'text-primary-600 font-semibold'}>
                      {(editForm.allocated_days || 0) + (editForm.carried_over_days || 0) - (editForm.used_days || 0)}
                    </span>
                  </p>
                </div>
              </div>
              <div className="modal-footer" style={{ padding: '1rem 0 0', backgroundColor: 'transparent' }}>
                <button type="button" onClick={() => { setShowEditModal(false); setSelectedAllocation(null); resetEditForm(); }} className="btn btn-outline flex-1">Cancel</button>
                <button type="submit" disabled={(editForm.used_days || 0) > ((editForm.allocated_days || 0) + (editForm.carried_over_days || 0))} className="btn btn-primary flex-1">Update</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Details Modal */}
      {showDetailsModal && selectedAllocation && (
        <div className="modal-overlay" onClick={() => { setShowDetailsModal(false); setSelectedAllocation(null); }}>
          <div className="modal modal-md" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <div className="icon-wrapper" style={{ backgroundColor: 'var(--primary-600)', width: '2.5rem', height: '2.5rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Eye className="w-5 h-5" style={{ color: 'white' }} />
                </div>
                <div><h3 className="modal-title">Allocation Details</h3><p className="text-sm text-muted">View complete allocation information</p></div>
              </div>
              <button className="btn btn-ghost btn-icon" onClick={() => { setShowDetailsModal(false); setSelectedAllocation(null); }}><X className="w-5 h-5" /></button>
            </div>
            <div className="modal-content">
              <div className="space-y-4">
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><Users className="w-4 h-4" /> Staff</h4>
                  <p className="font-medium text-gray-900">{selectedAllocation.user_name || `User ${selectedAllocation.user_id}`}</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><FileText className="w-4 h-4" /> Leave Type</h4>
                  <p className="font-medium text-gray-900">{selectedAllocation.leave_type_name || `Type ${selectedAllocation.leave_type_id}`}</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><CalendarDays className="w-4 h-4" /> Allocation</h4>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div><span className="text-gray-500">Allocated:</span> <p className="font-semibold text-success-600">{Number(selectedAllocation.allocated_days)}</p></div>
                    <div><span className="text-gray-500">Used:</span> <p className="font-semibold text-warning-600">{Number(selectedAllocation.used_days)}</p></div>
                    <div><span className="text-gray-500">Remaining:</span> <p className={`font-semibold ${(Number(selectedAllocation.allocated_days) + Number(selectedAllocation.carried_over_days || 0) - Number(selectedAllocation.used_days)) < 5 ? 'text-error-600' : 'text-success-600'}`}>{Number(selectedAllocation.allocated_days) + Number(selectedAllocation.carried_over_days || 0) - Number(selectedAllocation.used_days)}</p></div>
                    <div><span className="text-gray-500">Carried Over:</span> <p className="font-medium text-gray-900">{Number(selectedAllocation.carried_over_days)}</p></div>
                  </div>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><Clock className="w-4 h-4" /> Cycle</h4>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div><span className="text-gray-500">Start:</span> <p className="font-medium text-gray-900">{new Date(selectedAllocation.cycle_start_date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' })}</p></div>
                    <div><span className="text-gray-500">End:</span> <p className="font-medium text-gray-900">{new Date(selectedAllocation.cycle_end_date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' })}</p></div>
                  </div>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Usage</h4>
                  <div className="flex justify-between text-sm mb-1"><span className="text-gray-500">Utilization</span><span className="font-medium text-gray-900">{selectedAllocationUsage.toFixed(1)}%</span></div>
                  <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ background:selectedAllocationUsageTone.bar, width:`${selectedAllocationUsage}%` }} />
                  </div>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2"><FileText className="w-4 h-4" /> Metadata</h4>
                  <div className="grid grid-cols-2 gap-3 text-xs text-gray-500">
                    <div>Created: <p className="font-medium text-gray-700">{new Date(selectedAllocation.created_at).toLocaleDateString()}</p></div>
                    <div>Updated: <p className="font-medium text-gray-700">{new Date(selectedAllocation.updated_at).toLocaleDateString()}</p></div>
                  </div>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" onClick={() => { setShowDetailsModal(false); setSelectedAllocation(null); }} className="btn btn-outline">Close</button>
              <button type="button" onClick={() => { setShowDetailsModal(false); openEditModal(selectedAllocation); }} className="btn btn-primary">Edit</button>
            </div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && (
        <>
          <div className="modal-overlay" onClick={() => setShowExportModal(false)} />
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h3><Download className="w-5 h-5 mr-2 inline" /> Export Leave Allocations</h3>
              <button className="btn btn-ghost btn-icon" onClick={() => setShowExportModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="modal-content">
              <p className="text-sm text-gray-600 mb-4">Filter data before exporting. Leave fields empty to export all.</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="block text-sm font-medium text-gray-700 mb-2"><Users className="w-4 h-4 inline mr-1" /> Staff Member</label>
                  <select className="input w-full" value={exportFilters.userId} onChange={e => setExportFilters({ ...exportFilters, userId: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">All Staff</option>
                    {staffMembers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-2"><Calendar className="w-4 h-4 inline mr-1" /> Leave Type</label>
                  <select className="input w-full" value={exportFilters.leaveTypeId} onChange={e => setExportFilters({ ...exportFilters, leaveTypeId: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">All Leave Types</option>
                    {leaveTypes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-2"><Clock className="w-4 h-4 inline mr-1" /> Cycle Year</label>
                  <select className="input w-full" value={exportFilters.year} onChange={e => setExportFilters({ ...exportFilters, year: e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">All Years</option>
                    {availableYears.map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
                <div><label className="block text-sm font-medium text-gray-700 mb-2"><CalendarDays className="w-4 h-4 inline mr-1" /> Start From</label>
                  <input type="date" className="input w-full" value={exportFilters.dateFrom} onChange={e => setExportFilters({ ...exportFilters, dateFrom: e.target.value })} /></div>
                <div><label className="block text-sm font-medium text-gray-700 mb-2"><CalendarDays className="w-4 h-4 inline mr-1" /> End To</label>
                  <input type="date" className="input w-full" value={exportFilters.dateTo} onChange={e => setExportFilters({ ...exportFilters, dateTo: e.target.value })} /></div>
              </div>
              <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800"><strong>{allocations.length}</strong> allocations will be exported</p>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowExportModal(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={exportToCSV}><Download className="w-4 h-4 mr-2" /> Export CSV</button>
            </div>
          </div>
        </>
      )}

      {/* Delete Modal */}
      {showDeleteModal && selectedAllocation && (
        <div className="modal-overlay" onClick={() => { setShowDeleteModal(false); setSelectedAllocation(null); }}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 rounded-full bg-error-100 flex items-center justify-center"><AlertCircle className="w-6 h-6 text-error-500" /></div>
                <div><h3 className="text-lg font-semibold text-gray-900">Delete Allocation</h3><p className="text-sm text-gray-500">This cannot be undone</p></div>
              </div>
              <p className="text-gray-600 mb-6">Delete allocation for <strong>{selectedAllocation.user_name || `User ${selectedAllocation.user_id}`}</strong>?</p>
              <div className="flex gap-3">
                <button type="button" onClick={() => { setShowDeleteModal(false); setSelectedAllocation(null); }} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
                <button type="button" onClick={handleDeleteAllocation} className="flex-1 px-4 py-2 bg-error-500 text-white rounded-lg hover:bg-error-600">Delete</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeaveAllocationView;
