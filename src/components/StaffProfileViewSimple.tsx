// Staff Profile View - Comprehensive version with ALL staff details from database
import { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft, User, Phone, Mail, MapPin, Calendar, Briefcase, FileText, Edit2, Save, X,
  CreditCard, GraduationCap, Award, Activity, AlertCircle, BookOpen, Building2, Clock,
  Shield, Stethoscope, Banknote, Target, Users, FileCheck, BadgeCheck, CalendarDays, ChevronDown,
  Upload, Download, Trash2, Eye, File, FileType, Camera, CheckCircle, UserCheck, CalendarClock
} from 'lucide-react';
import { API_ENDPOINT } from '../config/config';
import { StaffMember, getStaffById, updateStaff } from '../services/staffManagementService';
import { getAllBranches } from '../services/branchManagementService';
import { getAllDepartments } from '../services/departmentManagementService';
import { uploadStaffDocument, getStaffDocuments, deleteStaffDocument, getDocumentBlobUrl, downloadStaffDocument, StaffDocument } from '../services/staffDocumentService';
import { getAllRoles, Role } from '../services/roleManagementService';
import { getUserById as getUserByIdForAdmin, resetUserPassword as adminResetUserPassword, updateUserRole as adminUpdateUserRole } from '../services/userManagementService';
import { getAllLeaveRequests, getUserLeaveBalance } from '../services/leaveManagementService';
import statesAndLgas from 'nigeria-state-lga-data';
import { useAuth } from '../AuthContext';
import { GuarantorForm } from './GuarantorForm';
import { T } from '../theme';
import { StatusBadge, type BadgeTone } from './StatusBadge';

interface StaffProfileViewProps {
  staff: StaffMember;
  staffOptions?: StaffMember[];
  onSelectStaff?: (staff: StaffMember) => void;
  onBack: () => void;
  onUpdate: (staff: StaffMember) => void;
}

export function StaffProfileView({ staff, staffOptions = [], onSelectStaff, onBack, onUpdate }: StaffProfileViewProps) {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin = user?.roleId === 1 || user?.role === 'admin';
  const canEditStaff = hasPermission('staff:update');
  const canManageUsers = hasPermission('users:update');
  const canReadUsers = hasPermission('users:read');
  const canReadRoles = hasPermission('roles:read');
  const canAssignUserRole = canManageUsers && canReadUsers && canReadRoles;

  const [activeTab, setActiveTab] = useState<'overview' | 'personal' | 'employment' | 'qualifications' | 'records'>('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editedStaff, setEditedStaff] = useState<any>(staff);
  const [originalStaff, setOriginalStaff] = useState<any>(staff);
  const activeStaffIdRef = useRef(String(staff.id));
  const activeUserIdRef = useRef(Number(staff.user_id));
  activeStaffIdRef.current = String(staff.id);
  activeUserIdRef.current = Number(staff.user_id);
  const [documents, setDocuments] = useState<StaffDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [leaveHistory, setLeaveHistory] = useState<any[]>([]);
  const [leaveHistoryLoading, setLeaveHistoryLoading] = useState(false);
  const [leaveBalances, setLeaveBalances] = useState<any[]>([]);
  const [leaveBalancesLoading, setLeaveBalancesLoading] = useState(false);
  const [leaveBalancesError, setLeaveBalancesError] = useState('');
  const [uploadingDocument, setUploadingDocument] = useState(false);
  const [selectedDocumentType, setSelectedDocumentType] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [viewingDocument, setViewingDocument] = useState<StaffDocument | null>(null);
  const [viewingDocumentUrl, setViewingDocumentUrl] = useState<string>('');
  const [formCompletionPercentage, setFormCompletionPercentage] = useState(0);
  const [isFormComplete, setIsFormComplete] = useState(false);

  // Dropdown data
  const [branches, setBranches] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [nigerianStates, setNigerianStates] = useState<string[]>([]);
  const [selectedStateLgas, setSelectedStateLgas] = useState<string[]>([]);

  // Admin-only tools
  const [roles, setRoles] = useState<Role[]>([]);
  const [targetUserRoleId, setTargetUserRoleId] = useState<number | null>(null);
  const [adminActionLoading, setAdminActionLoading] = useState(false);
  const [showResetPasswordModal, setShowResetPasswordModal] = useState(false);

  // Hardcoded dropdown options (must match backend ENUM values)
  const maritalStatusOptions = ['Single', 'Married', 'Divorced', 'Widowed', 'Separated'];
  const bloodGroupOptions = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  const genderOptions = ['Male', 'Female', 'Other'];
  // Backend ENUM: ('full_time', 'part_time', 'contract', 'temporary')
  const employmentTypeOptions = [
    { value: 'full_time', label: 'Full Time' },
    { value: 'part_time', label: 'Part Time' },
    { value: 'contract', label: 'Contract' },
    { value: 'temporary', label: 'Temporary' }
  ];
  const jobStatusOptions = ['Active', 'Probation', 'Suspended', 'Terminated', 'Resigned'];
  const gratuityOptions = [
    { value: '1', label: 'Yes' },
    { value: '0', label: 'No' }
  ];
  const overtimeEligibilityOptions = [
    { value: '1', label: 'Yes' },
    { value: '0', label: 'No' }
  ];
  const workModeOptions = [
    { value: 'office', label: 'Office' },
    { value: 'remote', label: 'Remote' },
    { value: 'hybrid', label: 'Hybrid' }
  ];

  useEffect(() => {
    setEditedStaff(staff);
    setOriginalStaff(staff);
    setTargetUserRoleId(null);
    setIsEditing(false);
    setActiveTab('overview');
    setError(null);
    setSuccessMessage(null);
    setDocuments([]);
    setLeaveHistory([]);
    setLeaveBalances([]);
    setDocumentsLoading(true);
    setLeaveHistoryLoading(true);
    setLeaveBalancesLoading(true);
    
    let cancelled = false;
    const fetchFullStaffData = async () => {
      setLoading(true);
      try {
        // getStaffById expects `staff.id` (staff primary key), not `user_id`.
        // Using user_id here can fetch a different staff row when ids overlap.
        const requestedStaffId = String(staff.id);
        const response = await getStaffById(requestedStaffId);
        if (!cancelled && requestedStaffId === activeStaffIdRef.current && response.success && response.staff) {
          setEditedStaff(response.staff);
          setOriginalStaff(response.staff);
        } else if (!cancelled && requestedStaffId === activeStaffIdRef.current) {
          setError(response.message || 'Could not load the complete staff profile. Showing available directory details.');
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Error fetching full staff details:', err);
          setError('Could not load the complete staff profile. Showing available directory details.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (staff && staff.id) {
      fetchFullStaffData();
    }

    // Load branches and departments
    loadDropdownData();
    if (canManageUsers && canReadUsers) {
      loadTargetUserRole();
    }
    if (canManageUsers && canReadRoles) loadRoles();
    // Load Nigerian states
    const states = statesAndLgas.getStates();
    setNigerianStates(states);
    // Load staff documents
    loadDocuments();
    // Load leave history
    loadLeaveHistory();
    // Load the live allocation balances for this staff user's current cycle.
    loadLeaveBalances();
    return () => { cancelled = true; };
  }, [staff, canManageUsers, canReadUsers, canReadRoles]);

  // Update LGAs when state changes
  useEffect(() => {
    if (editedStaff.stateOfOrigin) {
      const lgas = statesAndLgas.getLgas(editedStaff.stateOfOrigin);
      setSelectedStateLgas(lgas || []);
    }
  }, [editedStaff.stateOfOrigin]);

  const loadDropdownData = async () => {
    try {
      const [branchesRes, deptsRes] = await Promise.all([
        getAllBranches(),
        getAllDepartments()
      ]);
      if (branchesRes.success && branchesRes.branches) {
        setBranches(branchesRes.branches);
      }
      if (deptsRes.success && deptsRes.departments) {
        setDepartments(deptsRes.departments);
      }
    } catch (err) {
      console.error('Error loading dropdown data:', err);
    }
  };

  const loadRoles = async () => {
    try {
      const res = await getAllRoles();
      if (res.success && res.roles) setRoles(res.roles);
    } catch (err) {
      console.error('Error loading roles:', err);
    }
  };

  const loadTargetUserRole = async () => {
    try {
      if (!staff?.user_id) return;
      const requestedUserId = Number(staff.user_id);
      const res = await getUserByIdForAdmin(Number(staff.user_id));
      if (requestedUserId === activeUserIdRef.current && res.success && res.user) setTargetUserRoleId(res.user.roleId);
    } catch (err) {
      console.error('Error loading target user role:', err);
    }
  };

  const handleAdminResetPassword = async () => {
    if (!staff?.user_id) return;
    setShowResetPasswordModal(true);
  };

  const confirmAdminResetPassword = async () => {
    if (!staff?.user_id) return;
    setAdminActionLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await adminResetUserPassword(Number(staff.user_id));
      if (res.success) {
        setSuccessMessage(res.message || 'Temporary password sent successfully');
      } else {
        setError(res.message || 'Failed to reset password');
      }
    } finally {
      setAdminActionLoading(false);
      setShowResetPasswordModal(false);
    }
  };

  const handleAdminUpdateRole = async () => {
    if (!staff?.user_id) return;
    if (!targetUserRoleId) {
      setError('Please select a role');
      return;
    }
    setAdminActionLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await adminUpdateUserRole(Number(staff.user_id), Number(targetUserRoleId));
      if (res.success) {
        setSuccessMessage(res.message || 'Role updated successfully');
        loadTargetUserRole();
      } else {
        setError(res.message || 'Failed to update role');
      }
    } finally {
      setAdminActionLoading(false);
    }
  };

  const loadDocuments = async () => {
    const requestedStaffId = String(staff.id);
    setDocumentsLoading(true);
    try {
      const response = await getStaffDocuments(staff.id);
      if (requestedStaffId === activeStaffIdRef.current && response.success) {
        setDocuments(response.data.documents);
      }
    } catch (err) {
      if (requestedStaffId === activeStaffIdRef.current) console.error('Error loading documents:', err);
    } finally {
      if (requestedStaffId === activeStaffIdRef.current) setDocumentsLoading(false);
    }
  };

  const loadLeaveHistory = async () => {
    const requestedStaffId = String(staff.id);
    if (!staff.user_id) { setLeaveHistory([]); setLeaveHistoryLoading(false); return; }
    setLeaveHistoryLoading(true);
    try {
      const response = await getAllLeaveRequests(1, 100, { userId: Number(staff.user_id) });
      if (requestedStaffId === activeStaffIdRef.current && response.success && response.leaveRequests) {
        const normalized = response.leaveRequests.map((req: any) => {
          const statusRaw = (req.status || '').toLowerCase();
          const status = statusRaw === 'approved' ? 'Approved'
            : statusRaw === 'rejected' ? 'Rejected'
            : statusRaw === 'cancelled' ? 'Cancelled'
            : statusRaw === 'submitted' || statusRaw === 'pending' ? 'Pending'
            : 'Active';
          const startDate = req.start_date || req.startDate;
          const endDate = req.end_date || req.endDate;
          const start = new Date(startDate);
          const end = new Date(endDate);
          const duration = Number(req.days_requested ?? req.daysRequested)
            || Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
          return {
            id: req.id,
            leaveType: req.leave_type_name || req.leaveTypeName || 'Unknown',
            startDate,
            endDate,
            duration,
            reason: req.reason,
            status,
            requestedAt: req.created_at || req.createdAt,
            reviewedAt: req.reviewed_at || req.updatedAt,
            rejectionReason: req.rejection_reason || req.rejectionReason,
          };
        }).sort((a: any, b: any) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
        setLeaveHistory(normalized);
      }
    } catch (err) {
      if (requestedStaffId === activeStaffIdRef.current) console.error('Error loading leave history:', err);
    } finally {
      if (requestedStaffId === activeStaffIdRef.current) setLeaveHistoryLoading(false);
    }
  };

  const loadLeaveBalances = async () => {
    const requestedStaffId = String(staff.id);
    if (!staff.user_id) {
      setLeaveBalances([]);
      setLeaveBalancesError('No linked user account');
      setLeaveBalancesLoading(false);
      return;
    }
    setLeaveBalancesLoading(true);
    setLeaveBalancesError('');
    try {
      const response = await getUserLeaveBalance(Number(staff.user_id));
      if (requestedStaffId !== activeStaffIdRef.current) return;
      if (response.success) setLeaveBalances(response.leaveBalances || []);
      else {
        setLeaveBalances([]);
        setLeaveBalancesError(response.message || 'Leave balances are unavailable');
      }
    } catch (err) {
      if (requestedStaffId === activeStaffIdRef.current) {
        console.error('Error loading leave allocations:', err);
        setLeaveBalances([]);
        setLeaveBalancesError('Leave balances are unavailable');
      }
    } finally {
      if (requestedStaffId === activeStaffIdRef.current) setLeaveBalancesLoading(false);
    }
  };

  const handleUploadDocument = async () => {
    if (!selectedFile || !selectedDocumentType) {
      setError('Please select a file and document type');
      return;
    }

    setUploadingDocument(true);
    setError(null);
    try {
      const response = await uploadStaffDocument(staff.id, selectedDocumentType, selectedFile);
      if (response.success) {
        setSuccessMessage('Document uploaded successfully');
        setShowUploadModal(false);
        setSelectedFile(null);
        setSelectedDocumentType('');
        loadDocuments();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(response.message || 'Failed to upload document');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to upload document');
    } finally {
      setUploadingDocument(false);
    }
  };

  const handleDeleteDocument = async (docId: number, docName: string) => {
    if (!window.confirm(`Are you sure you want to delete "${docName}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const response = await deleteStaffDocument(docId);
      if (response.success) {
        setSuccessMessage('Document deleted successfully');
        loadDocuments();
        setTimeout(() => setSuccessMessage(null), 3000);
      } else {
        setError(response.message || 'Failed to delete document');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to delete document');
    }
  };

  const handleDownloadDocument = async (doc: StaffDocument) => {
    try {
      await downloadStaffDocument(doc);
    } catch (err: any) {
      setError(err.message || 'Failed to download document');
    }
  };

  // The document-serving route requires auth, so the preview modal fetches
  // the file as a blob (with the Authorization header) rather than pointing
  // img/iframe/href directly at the API URL, which would 401.
  useEffect(() => {
    if (!viewingDocument) {
      setViewingDocumentUrl('');
      return;
    }
    let cancelled = false;
    let objectUrl = '';
    getDocumentBlobUrl(viewingDocument.file_path)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setViewingDocumentUrl(url);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Failed to load document preview');
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [viewingDocument]);

  const handleSave = async () => {
    console.log('[StaffProfile] Starting save process...');
    setLoading(true);
    setError(null);
    setSuccessMessage(null);
    try {
      // Helper function to check if a value should be excluded
      const isValidValue = (value: any) => {
        return value !== undefined && value !== null && value !== '' && value !== 'N/A';
      };

      // Build comprehensive API payload with ALL fields
      const apiData: any = {};

      // Only add fields with valid values
      if (isValidValue(editedStaff.firstName)) apiData.first_name = editedStaff.firstName;
      if (isValidValue(editedStaff.lastName)) apiData.last_name = editedStaff.lastName;
      if (isValidValue(editedStaff.middleName)) apiData.middle_name = editedStaff.middleName;
      if (isValidValue(editedStaff.email)) apiData.personal_email = editedStaff.email;
      if (isValidValue(editedStaff.phoneNumber)) apiData.phone_number = editedStaff.phoneNumber;
      if (isValidValue(editedStaff.alternatePhone)) apiData.alternate_phone = editedStaff.alternatePhone;
      if (isValidValue(editedStaff.designation || editedStaff.departmentRole)) apiData.designation = editedStaff.designation || editedStaff.departmentRole;
      if (isValidValue(editedStaff.department)) apiData.department = editedStaff.department;
      if (isValidValue(editedStaff.branchId)) apiData.branch_id = editedStaff.branchId;
      if (isValidValue(editedStaff.employmentType)) apiData.employment_type = editedStaff.employmentType;
      if (isValidValue(editedStaff.joiningDate || editedStaff.dateEmployed)) apiData.joining_date = editedStaff.joiningDate || editedStaff.dateEmployed;
      if (isValidValue(editedStaff.status)) apiData.status = editedStaff.status?.toLowerCase() || 'active';
      
      // Personal info
      if (isValidValue(editedStaff.gender)) apiData.gender = editedStaff.gender;
      if (isValidValue(editedStaff.dateOfBirth)) apiData.date_of_birth = editedStaff.dateOfBirth;
      if (isValidValue(editedStaff.bloodGroup)) apiData.blood_group = editedStaff.bloodGroup;
      if (isValidValue(editedStaff.religion)) apiData.religion = editedStaff.religion;
      if (isValidValue(editedStaff.stateOfOrigin)) apiData.state_of_origin = editedStaff.stateOfOrigin;
      if (isValidValue(editedStaff.lga)) apiData.lga = editedStaff.lga;
      if (isValidValue(editedStaff.maritalStatus)) apiData.marital_status = editedStaff.maritalStatus;
      
      // Address
      if (isValidValue(editedStaff.currentAddress)) apiData.current_address = editedStaff.currentAddress;
      if (isValidValue(editedStaff.permanentAddress)) apiData.permanent_address = editedStaff.permanentAddress;
      if (isValidValue(editedStaff.town)) apiData.town = editedStaff.town;
      if (isValidValue(editedStaff.zipCode)) apiData.zip_code = editedStaff.zipCode;
      
      // Employment
      if (isValidValue(editedStaff.employmentType)) apiData.employment_type = editedStaff.employmentType;
      if (isValidValue(editedStaff.weeklyWorkingHours)) apiData.weekly_working_hours = editedStaff.weeklyWorkingHours;
      if (isValidValue(editedStaff.probationEndDate)) apiData.probation_end_date = editedStaff.probationEndDate;
      if (isValidValue(editedStaff.contractEndDate)) apiData.contract_end_date = editedStaff.contractEndDate;
      if (isValidValue(editedStaff.noticePeriodDays)) apiData.notice_period_days = editedStaff.noticePeriodDays;
      if (isValidValue(editedStaff.payGrade)) apiData.pay_grade = editedStaff.payGrade;
      if (isValidValue(editedStaff.baseSalary)) apiData.base_salary = editedStaff.baseSalary;
      
      // Banking
      if (isValidValue(editedStaff.bankName)) apiData.bank_name = editedStaff.bankName;
      if (isValidValue(editedStaff.bankAccountNumber)) apiData.bank_account_number = editedStaff.bankAccountNumber;
      if (isValidValue(editedStaff.bankIfscCode)) apiData.bank_ifsc_code = editedStaff.bankIfscCode;
      if (isValidValue(editedStaff.taxIdentificationNumber)) apiData.tax_identification_number = editedStaff.taxIdentificationNumber;
      if (isValidValue(editedStaff.providentFundId)) apiData.provident_fund_id = editedStaff.providentFundId;
      
      // Emergency
      if (isValidValue(editedStaff.emergencyContactName)) apiData.emergency_contact_name = editedStaff.emergencyContactName;
      if (isValidValue(editedStaff.emergencyContactPhone)) apiData.emergency_contact_phone = editedStaff.emergencyContactPhone;
      if (isValidValue(editedStaff.emergencyContactRelationship)) apiData.emergency_contact_relationship = editedStaff.emergencyContactRelationship;
      
      // Education
      if (isValidValue(editedStaff.highestQualification)) apiData.highest_qualification = editedStaff.highestQualification;
      if (isValidValue(editedStaff.universitySchool)) apiData.university_school = editedStaff.universitySchool;
      if (isValidValue(editedStaff.courseOfStudy)) apiData.course_of_study = editedStaff.courseOfStudy;
      if (isValidValue(editedStaff.yearOfGraduation)) apiData.year_of_graduation = editedStaff.yearOfGraduation;
      if (isValidValue(editedStaff.professionalCertifications)) apiData.professional_certifications = editedStaff.professionalCertifications;
      if (isValidValue(editedStaff.languagesKnown)) apiData.languages_known = editedStaff.languagesKnown;
      if (isValidValue(editedStaff.primarySkills)) apiData.primary_skills = editedStaff.primarySkills;
      
      // Medical
      if (isValidValue(editedStaff.allergies)) apiData.allergies = editedStaff.allergies;
      if (isValidValue(editedStaff.specialMedicalNotes)) apiData.special_medical_notes = editedStaff.specialMedicalNotes;
      if (isValidValue(editedStaff.medicalInsuranceId)) apiData.medical_insurance_id = editedStaff.medicalInsuranceId;
      if (isValidValue(editedStaff.gratuityApplicable)) apiData.gratuity_applicable = editedStaff.gratuityApplicable === 'Yes' || editedStaff.gratuityApplicable === '1' || editedStaff.gratuityApplicable === true ? 1 : 0;
      if (isValidValue(editedStaff.overtimeEligibility)) apiData.overtime_eligibility = editedStaff.overtimeEligibility === 'Yes' || editedStaff.overtimeEligibility === '1' || editedStaff.overtimeEligibility === true ? 1 : 0;
      if (isValidValue(editedStaff.workMode)) apiData.work_mode = editedStaff.workMode;
      
      // Resignation (if applicable)
      if (isValidValue(editedStaff.resignationDate)) apiData.resignation_date = editedStaff.resignationDate;
      if (isValidValue(editedStaff.noticePeriodStart)) apiData.notice_period_start_date = editedStaff.noticePeriodStart;
      if (isValidValue(editedStaff.noticePeriodEnd)) apiData.notice_period_end_date = editedStaff.noticePeriodEnd;
      if (isValidValue(editedStaff.lastWorkingDate)) apiData.last_working_date = editedStaff.lastWorkingDate;
      if (isValidValue(editedStaff.relievingDate)) apiData.relieving_date = editedStaff.relievingDate;
      if (isValidValue(editedStaff.reasonForLeaving)) apiData.reason_for_leaving = editedStaff.reasonForLeaving;
      if (isValidValue(editedStaff.previousCompany)) apiData.previous_company = editedStaff.previousCompany;
      if (isValidValue(editedStaff.experienceYears)) apiData.experience_years = editedStaff.experienceYears;
      if (isValidValue(editedStaff.referenceCheckStatus)) apiData.reference_check_status = editedStaff.referenceCheckStatus;
      if (isValidValue(editedStaff.backgroundVerificationStatus)) apiData.background_verification_status = editedStaff.backgroundVerificationStatus;

      console.log('[StaffProfile] Staff user_id:', staff.user_id);
      console.log('[StaffProfile] API Payload:', JSON.stringify(apiData, null, 2));
      console.log('[StaffProfile] Number of fields to update:', Object.keys(apiData).length);
      
      const response = await updateStaff(staff.user_id, apiData);

      console.log('[StaffProfile] API Response:', response);

      if (response.success && response.staff) {
        console.log('[StaffProfile] Save successful!');
        setSuccessMessage('Staff profile updated successfully');
        // Use the actual updated staff from backend response
        const updatedStaff = response.staff;
        onUpdate(updatedStaff);
        // Also update local edited state to match
        setEditedStaff(updatedStaff);
        setTimeout(() => setSuccessMessage(null), 3000);
        setIsEditing(false);
      } else {
        console.error('[StaffProfile] Save failed:', response.message);
        setError(response.message || 'Failed to update staff');
      }
    } catch (err: any) {
      console.error('[StaffProfile] Save error:', err);
      console.error('[StaffProfile] Error details:', err.response?.data);
      setError(err.message || 'An error occurred while updating staff');
    } finally {
      setLoading(false);
    }
  };

  const parseProfileDate = (dateStr?: string | null) => {
    if (!dateStr || dateStr === 'N/A') return null;
    const raw = String(dateStr).trim();
    // Date-only values represent a calendar date, not midnight UTC. Parse them
    // locally so the displayed day stays the same across browser time zones.
    const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const date = dateOnly
      ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
      : new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr || dateStr === 'N/A' || dateStr === '') return 'Not specified';
    const date = parseProfileDate(dateStr);
    if (date) {
      return date.toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }
    return String(dateStr);
  };

  const computeYearsEmployed = (dateStr?: string | null) => {
    if (!dateStr || dateStr === 'N/A' || dateStr === '') return 'N/A';
    const start = parseProfileDate(dateStr);
    if (!start) return 'N/A';
    const now = new Date();
    let years = now.getFullYear() - start.getFullYear();
    const monthDiff = now.getMonth() - start.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < start.getDate())) years -= 1;
    return `${Math.max(0, years)} years`;
  };

  const getDocumentTypeColor = (docType: string) => {
    const type = docType.toLowerCase();
    if (type.includes('id')) {
      return { bg: '#dbeafe', text: '#1e40af', border: '#93c5fd' };
    }
    if (type.includes('resume') || type.includes('cv')) {
      return { bg: '#dcfce7', text: '#166534', border: '#86efac' };
    }
    if (type.includes('certificate')) {
      return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
    }
    if (type.includes('reference') || type.includes('letter')) {
      return { bg: '#f3e8ff', text: '#6b21a8', border: '#d8b4fe' };
    }
    if (type.includes('medical')) {
      return { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
    }
    if (type.includes('training')) {
      return { bg: '#cffafe', text: '#0e7490', border: '#67e8f9' };
    }
    if (type.includes('performance') || type.includes('review')) {
      return { bg: '#fce7f3', text: '#9d174d', border: '#f9a8d4' };
    }
    return { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
  };

  const profileCompletenessFields = [
    { label: 'First Name', value: editedStaff.firstName || editedStaff.first_name, tab: 'personal' },
    { label: 'Last Name', value: editedStaff.lastName || editedStaff.last_name, tab: 'personal' },
    { label: 'Email', value: editedStaff.email || editedStaff.personal_email || editedStaff.work_email, tab: 'personal' },
    { label: 'Phone Number', value: editedStaff.phoneNumber || editedStaff.phone_number, tab: 'personal' },
    { label: 'Date of Birth', value: editedStaff.dateOfBirth || editedStaff.date_of_birth, tab: 'personal' },
    { label: 'Gender', value: editedStaff.gender, tab: 'personal' },
    { label: 'Designation', value: editedStaff.designation || editedStaff.departmentRole, tab: 'employment' },
    { label: 'Department', value: editedStaff.department, tab: 'employment' },
    { label: 'Branch', value: editedStaff.branchId || editedStaff.branch_id, tab: 'employment' },
    { label: 'Joining Date', value: editedStaff.joiningDate || editedStaff.joining_date || editedStaff.dateEmployed || editedStaff.date_employed, tab: 'employment' },
    { label: 'Current Address', value: editedStaff.currentAddress || editedStaff.current_address || editedStaff.address, tab: 'personal' },
    { label: 'Emergency Contact', value: editedStaff.emergencyContactName || editedStaff.emergency_contact_name, tab: 'personal' },
    { label: 'Emergency Phone', value: editedStaff.emergencyContactPhone || editedStaff.emergency_contact_phone, tab: 'personal' },
    { label: 'Bank Name', value: editedStaff.bankName || editedStaff.bank_name, tab: 'employment' },
    { label: 'Account Number', value: editedStaff.bankAccountNumber || editedStaff.bank_account_number, tab: 'employment' },
  ];
  const missingProfileFields = profileCompletenessFields.filter(field => !String(field.value ?? '').trim());

  const calculateFormCompletion = () => {
    const filledFields = profileCompletenessFields.length - missingProfileFields.length;
    const percentage = Math.round((filledFields / profileCompletenessFields.length) * 100);
    setFormCompletionPercentage(percentage);
    setIsFormComplete(percentage === 100);
  };

  useEffect(() => {
    calculateFormCompletion();
  }, [editedStaff]);

  const renderField = (icon: any, label: string, value: any, field?: string, type: string = 'text', options?: any[], disabled: boolean = false) => {
    // Explicitly disable email fields for non-super admins
    const shouldDisable = disabled || (!isSuperAdmin && (field === 'email'));
    
    const isEditable = isEditing && field && !shouldDisable;
    const currentValue = field ? editedStaff[field] : value;

    const inputStyle = {
      backgroundColor: T.surface,
      border: `1px solid ${T.border}`,
      borderRadius: '0.5rem',
      fontSize: '0.85rem',
    };

    return (
      <div className="p-4" style={{ backgroundColor: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: '0.65rem' }}>
        <div className="flex items-center gap-2 mb-2">
          {icon}
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: T.textSub, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</span>
        </div>
        {isEditable ? (
          type === 'select' && options ? (
            <div className="relative">
              <select
                className="input w-full pr-10"
                value={currentValue || ''}
                onChange={(e) => setEditedStaff({ ...editedStaff, [field]: e.target.value })}
                style={{ ...inputStyle, appearance: 'none' }}
              >
                <option value="">Select {label}</option>
                {options.map((opt: any) => (
                  <option key={opt.value || opt} value={opt.value || opt}>
                    {opt.label || opt}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: T.textMuted }} />
            </div>
          ) : type === 'textarea' ? (
            <textarea
              className="input w-full"
              value={currentValue || ''}
              onChange={(e) => setEditedStaff({ ...editedStaff, [field]: e.target.value })}
              rows={3}
              style={inputStyle}
            />
          ) : type === 'date' ? (
            <input
              type="date"
              className="input w-full"
              value={currentValue ? currentValue.split('T')[0] : ''}
              onChange={(e) => setEditedStaff({ ...editedStaff, [field]: e.target.value })}
              style={inputStyle}
            />
          ) : type === 'number' ? (
            <input
              type="number"
              className="input w-full"
              value={currentValue || ''}
              onChange={(e) => setEditedStaff({ ...editedStaff, [field]: e.target.value })}
              style={inputStyle}
            />
          ) : (
            <input
              type="text"
              className="input w-full"
              value={currentValue || ''}
              onChange={(e) => setEditedStaff({ ...editedStaff, [field]: e.target.value })}
              style={inputStyle}
            />
          )
        ) : (
          <p style={{ fontWeight: 600, fontSize: '0.9rem', color: T.text, margin: 0 }}>
            {type === 'date'
              ? formatDate(currentValue)
              : type === 'select' && options
              ? (options.find((opt: any) => String(opt.value ?? opt) === String(currentValue))?.label ?? value ?? currentValue ?? 'Not specified')
              : currentValue || 'Not specified'}
          </p>
        )}
      </div>
    );
  };

  const staffFullName = [
    editedStaff.firstName || editedStaff.first_name,
    editedStaff.middleName || editedStaff.middle_name,
    editedStaff.lastName || editedStaff.last_name,
  ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim() || editedStaff.full_name || '';
  const statusTone = editedStaff.status?.toLowerCase() === 'active' ? 'success' : editedStaff.status?.toLowerCase() === 'terminated' || editedStaff.status?.toLowerCase() === 'inactive' ? 'danger' : 'warning';
  const staffInitials = staffFullName.split(/\s+/).filter(Boolean).slice(0, 2).map((part: string) => part[0].toUpperCase()).join('') || 'ST';
  const localToday = new Date();
  const currentDateKey = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;
  const currentCycleLeaveBalances = leaveBalances.filter((balance) => {
    const start = String(balance.cycle_start_date || '').slice(0, 10);
    const end = String(balance.cycle_end_date || '').slice(0, 10);
    return (!start || start <= currentDateKey) && (!end || end >= currentDateKey);
  });
  const leaveTotals = currentCycleLeaveBalances.reduce((totals, balance) => {
    totals.used += Number(balance.used_days) || 0;
    totals.max += (Number(balance.allocated_days) || 0) + (Number(balance.carried_over_days) || 0);
    return totals;
  }, { used: 0, max: 0 });
  const profileStaffOptions = staffOptions.some(item => String(item.id) === String(staff.id))
    ? staffOptions
    : [staff, ...staffOptions];

  return (
    <div className="space-y-4" style={{ maxWidth: '1180px', margin: '0 auto', fontFamily: "Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", color: T.text }}>
      <style>{`
        @keyframes profile-spin { to { transform:rotate(360deg); } }
        .profile-overview-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:16px; align-items:stretch; margin-bottom:22px; }
        .profile-overview-grid.single { grid-template-columns:minmax(0,1fr); }
        .profile-missing-chip { border:1px solid #fde68a; background:#fffbeb; color:#b45309; border-radius:6px; padding:3px 9px; font:600 11px Inter,system-ui,sans-serif; cursor:pointer; }
        .profile-missing-chip:hover { border-color:#1e40af; background:#eff6ff; color:#1e40af; }
        .profile-button { transition:background-color .14s ease,border-color .14s ease,color .14s ease,box-shadow .14s ease; }
        .profile-button:hover:not(:disabled) { filter:brightness(.97); }
        .profile-admin-row:last-child { border-bottom:0 !important; padding-bottom:0 !important; }
        .profile-topbar button:focus-visible, .profile-topbar select:focus-visible, .profile-tab:focus-visible, .profile-missing-chip:focus-visible { outline:3px solid #bfdbfe; outline-offset:2px; }
        .profile-tab { border-bottom:2px solid transparent !important; }
        .profile-tab[aria-current="page"] { border-bottom-color:#1e40af !important; color:#1e40af !important; }
        .profile-page-panel { border-radius:12px !important; box-shadow:0 1px 2px rgba(15,23,42,.025) !important; }
        .profile-page-panel h4 { letter-spacing:-.01em; }
        .profile-page-panel .grid > .p-4 { min-width:0; transition:border-color .15s ease,background-color .15s ease; }
        .profile-page-panel .grid > .p-4:hover { border-color:#cbd5e1 !important; background:#fff !important; }
        .profile-page-panel input:focus, .profile-page-panel select:focus, .profile-page-panel textarea:focus { border-color:#1e40af !important; box-shadow:0 0 0 3px rgba(30,64,175,.1); outline:none; }
        .profile-page-panel table { width:100%; border-collapse:collapse; }
        .profile-page-panel th { background:#f8fafc; color:#64748b; font-size:.7rem; font-weight:650; letter-spacing:.04em; text-transform:uppercase; }
        .profile-page-panel td, .profile-page-panel th { padding:10px 12px; border-bottom:1px solid #e2e8f0; }
        .profile-page-panel tbody tr:last-child td { border-bottom:0; }
        .profile-page-panel h4.text-lg { display:flex; align-items:center; gap:9px; margin:0 0 14px !important; padding:0 0 10px; border-bottom:1px solid #e2e8f0; color:#0f172a; font-size:.925rem !important; font-weight:700 !important; letter-spacing:-.01em; }
        .profile-page-panel h4.text-lg svg { width:17px; height:17px; color:#1e40af; }
        .profile-page-panel .space-y-6 { --tw-space-y-reverse:0; margin-top:0; }
        .profile-page-panel .space-y-6 > :not([hidden]) ~ :not([hidden]) { margin-top:22px; }
        .profile-tab:hover:not([aria-selected="true"]) { color:#0f172a !important; background:#f8fafc !important; }
        .profile-tab[aria-selected="true"] { background:#eff6ff !important; }
        @media (max-width:760px) { .profile-overview-grid { grid-template-columns:minmax(0,1fr); } }
        @media (max-width:640px) {
          .profile-page-panel { padding:16px !important; }
          .profile-hero-card { padding:16px 16px 0 !important; }
          .profile-topbar { align-items:flex-start !important; }
          .profile-topbar-left { width:100%; }
          .profile-topbar > div:last-child { margin-left:auto; }
          .profile-record-picker { flex:1 1 100%; }
          .profile-record-picker select { min-width:0; width:1px; flex:1; }
          .profile-hero-identity > div:last-child { min-width:0 !important; }
          .profile-hero-identity { min-width:0 !important; align-items:flex-start !important; }
          .profile-meta-strip { gap:8px 14px !important; }
        }
      `}</style>
      {/* Top bar */}
      <div className="profile-topbar flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '0.25rem', minHeight: 38 }}>
        <div className="profile-topbar-left flex items-center gap-3 flex-wrap">
          <button
            type="button"
            className="profile-button"
            onClick={() => { if (isEditing && !window.confirm('Discard unsaved profile changes and return to the staff directory?')) return; onBack(); }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', height: 34, border: `1px solid ${T.border}`, background: T.surface, color: T.textSub, borderRadius: 6, padding: '0 13px', fontSize: '0.8125rem', fontWeight: 600, cursor: 'pointer' }}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 700, letterSpacing: '-0.015em', color: T.text, margin: 0 }}>Staff Profile</h2>
          {profileStaffOptions.length > 0 && <label className="profile-record-picker" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, height: 34, padding: '0 10px', background: T.surface, border: `1px solid ${T.border}`, borderRadius: 6, fontSize: '.78rem', color: T.textMuted }}>
            <span>Record:</span>
            <select aria-label="Select staff record" value={String(staff.id)} onChange={event => { if (isEditing && !window.confirm('Discard unsaved profile changes and switch staff?')) { event.currentTarget.value = String(staff.id); return; } const selected = profileStaffOptions.find(item => String(item.id) === event.target.value); if (selected) onSelectStaff?.(selected); }} style={{ border: 0, outline: 0, background: 'transparent', color: T.text, font: 'inherit', fontWeight: 600, maxWidth: 260 }}>
              {profileStaffOptions.map(item => {
                const itemName = [item.firstName || item.first_name, item.middleName || item.middle_name, item.lastName || item.last_name].filter(Boolean).join(' ') || (item as any).full_name || `Staff ${item.employeeId || item.id}`;
                return <option key={item.id} value={String(item.id)}>{itemName} ({item.employeeId || item.employee_id || item.id})</option>;
              })}
            </select>
          </label>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {isEditing && <button type="button" className="profile-button" onClick={() => { setEditedStaff(originalStaff); setIsEditing(false); }} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 34, padding: '0 13px', border: `1px solid ${T.border}`, borderRadius: 6, background: T.surface, color: T.textSub, fontSize: '.8125rem', fontWeight: 600, cursor: 'pointer' }}><X size={14} />Cancel</button>}
        {canEditStaff && <button
          type="button"
          className="profile-button"
          onClick={() => isEditing ? handleSave() : setIsEditing(true)}
          disabled={loading}
          style={{
            display: 'flex', alignItems: 'center', gap: '0.4rem',
            backgroundColor: T.primary,
            color: 'white',
            fontWeight: 700,
            fontSize: '0.82rem',
            border: 'none',
            borderRadius: 6,
            padding: '0 13px',
            height: 34,
            cursor: loading ? 'default' : 'pointer',
            opacity: loading ? 0.7 : 1,
          }}
        >
          {isEditing ? (
            <><Save className="w-4 h-4" /> Save Changes</>
          ) : (
            <><Edit2 className="w-4 h-4" /> Edit Profile</>
          )}
        </button>}
        </div>
      </div>

      {loading && <div role="status" aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 14px', background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 8, color: '#1e40af', fontSize: '.8125rem', fontWeight: 500 }}>
        <span aria-hidden="true" style={{ width: 15, height: 15, border: '2px solid #bfdbfe', borderTopColor: '#1e40af', borderRadius: '50%', animation: 'profile-spin .7s linear infinite' }} />Loading staff profile details…
      </div>}

      {/* Success Message */}
      {successMessage && (
        <div role="status" aria-live="polite" style={{ background: T.successPale, border: `1px solid ${T.successBorder}`, borderRadius: '0.6rem', padding: '0.75rem 1rem' }}>
          <p style={{ fontSize: '0.85rem', color: T.success, margin: 0, fontWeight: 600 }}>{successMessage}</p>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div role="alert" aria-live="assertive" style={{ background: T.dangerPale, border: `1px solid ${T.dangerBorder}`, borderRadius: '0.6rem', padding: '0.75rem 1rem' }}>
          <p style={{ fontSize: '0.85rem', color: T.danger, margin: 0, fontWeight: 600 }}>{error}</p>
        </div>
      )}

      {/* Staff Info Header */}
      <div className="profile-hero-card" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: '20px 22px 0', display: 'flex', flexDirection: 'column', gap: 0, boxShadow: 'none', marginBottom: 16 }}>
        <div className="profile-hero-identity" style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap', paddingBottom: 20 }}>
        {/* Profile Photo */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {editedStaff.profile_picture ? (
            <img
              src={editedStaff.profile_picture.startsWith('http')
                ? editedStaff.profile_picture
                : `${API_ENDPOINT}${editedStaff.profile_picture}`
              }
              alt={`${staffFullName || 'Staff'} profile`}
              style={{
                width: 64,
                height: 64,
                borderRadius: 8,
                objectFit: 'cover',
                border: `3px solid ${T.surface}`,
                boxShadow: `0 0 0 1px ${T.border}`,
              }}
            />
          ) : (
          <div aria-hidden="true" style={{ width: 64, height: 64, borderRadius: 8, border: '1px solid #bfdbfe', display: 'grid', placeItems: 'center', background: '#eff6ff', color: '#1e40af', fontSize: 20, fontWeight: 700, letterSpacing: '-.02em' }}>
            {staffInitials}
          </div>
          )}
          {isEditing && (
            <button
              className="absolute bottom-0 right-0 p-2 rounded-full"
              style={{ backgroundColor: T.primary, color: 'white', boxShadow: '0 2px 6px rgba(0,0,0,0.2)' }}
              title="Change profile photo"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Staff Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="flex items-center gap-3 flex-wrap">
              <h3 style={{ fontSize: '1.25rem', fontWeight: 750, color: T.text, margin: 0 }}>
              {staffFullName || 'Unnamed Staff'}
            </h3>
            <StatusBadge label={editedStaff.status || 'Unknown'} tone={statusTone as any} />
          </div>
          <p style={{ color: T.textSub, marginTop: 3, marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>
            {editedStaff.departmentRole || editedStaff.designation || 'No designation'} · {editedStaff.department || 'No department'} · {editedStaff.branch || editedStaff.branchName || editedStaff.branch_name || 'No branch'}
          </p>
          <div className="profile-meta-strip flex items-center gap-4 flex-wrap" style={{ marginTop: 0, fontSize: '.78rem' }}>
            <span style={{ fontSize: '0.78rem', color: T.textMuted, display: 'flex', alignItems: 'center', gap: 6 }}>
              <BadgeCheck className="w-3.5 h-3.5" style={{ color: T.textMuted }} /> Employee ID: <strong style={{ color: T.text }}>{editedStaff.employeeId || editedStaff.employee_id || 'Not specified'}</strong>
            </span>
            <span style={{ fontSize: '0.78rem', color: T.textMuted, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Phone className="w-3.5 h-3.5" style={{ color: T.textMuted }} /> Phone: <strong style={{ color: T.text }}>{editedStaff.phoneNumber || editedStaff.phone_number || 'Not specified'}</strong>
            </span>
            <span style={{ fontSize: '0.78rem', color: T.textMuted, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mail className="w-3.5 h-3.5" style={{ color: T.textMuted }} /> Email: <strong style={{ color: T.text }}>{editedStaff.email || editedStaff.personal_email || editedStaff.work_email || 'Not specified'}</strong>
            </span>
            <span style={{ fontSize: '0.78rem', color: T.textMuted, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Calendar className="w-3.5 h-3.5" style={{ color: T.textMuted }} /> Years employed: <strong style={{ color: T.text }}>{computeYearsEmployed(editedStaff.joiningDate || editedStaff.dateEmployed || editedStaff.joining_date || editedStaff.date_employed)}</strong>
            </span>
          </div>
        </div>
        </div>
      {/* Tabs */}
      <nav aria-label="Profile sections" role="tablist" style={{ borderTop: `1px solid ${T.border}`, marginTop: 0, overflowX: 'auto' }}>
        <div className="flex flex-nowrap gap-1 overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'personal', label: 'Personal & Contact' },
            { id: 'employment', label: 'Employment & Banking' },
            { id: 'qualifications', label: 'Education & Medical' },
            { id: 'records', label: 'Docs, Guarantors & Leave' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              className="profile-tab"
              role="tab"
              id={`staff-profile-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              aria-controls="staff-profile-tabpanel"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.4rem',
                backgroundColor: 'transparent',
                color: activeTab === tab.id ? T.primary : T.textSub,
                border: 'none',
                borderBottom: `2px solid ${activeTab === tab.id ? T.primary : 'transparent'}`,
                borderRadius: 0,
                padding: '12px 14px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>
      </div>

      {/* Tab Content */}
      <div className="profile-page-panel" id="staff-profile-tabpanel" role="tabpanel" aria-labelledby={`staff-profile-tab-${activeTab}`} style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: 22, boxShadow: 'none', minHeight: 280 }}>
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div style={{ display: 'grid', gap: 22 }}>
            {/* Form Completion Status */}
            <div className={`profile-overview-grid ${canManageUsers ? '' : 'single'}`}>
            <section style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                <h4 style={{ margin: 0, fontSize: '.875rem', fontWeight: 700, color: T.text }}>Profile Completeness</h4>
                <span style={{ fontSize: '1.25rem', lineHeight: 1, fontWeight: 700, color: isFormComplete ? T.success : T.warning }}>{formCompletionPercentage}%</span>
              </div>
              <div role="progressbar" aria-label="Profile completeness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={formCompletionPercentage} style={{ height: 7, width: '100%', background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${formCompletionPercentage}%`, background: isFormComplete ? '#10b981' : '#f59e0b', borderRadius: 999, transition: 'width .25s ease' }} />
              </div>
              <p style={{ margin: '8px 0 0', fontSize: '.78rem', color: T.textMuted }}>
                {isFormComplete ? 'All required personal details have been filled.' : `${missingProfileFields.length} required field${missingProfileFields.length === 1 ? '' : 's'} missing${canEditStaff ? '. Select one below to jump to it.' : '.'}`}
              </p>
              {!isFormComplete && canEditStaff && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                {missingProfileFields.map(field => <button key={field.label} type="button" className="profile-missing-chip" onClick={() => { setActiveTab(field.tab as typeof activeTab); setIsEditing(true); }}>{`+ ${field.label}`}</button>)}
              </div>}
            </section>

            {canManageUsers && (
              <div style={{ padding: '16px 18px', background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
                  <h4 style={{ fontSize: '.875rem', fontWeight: 700, color: T.text, margin: 0 }}>Admin Actions</h4>
                  <span style={{ fontSize: '.78rem', color: T.textMuted }}>Account &amp; access</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
                  <div className="profile-admin-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', paddingBottom: 10, borderBottom: `1px solid ${T.border}` }}>
                    <div><p style={{ fontWeight: 600, margin: 0, color: T.text, fontSize: '.8125rem' }}>Credentials</p><p style={{ fontSize: '.75rem', color: T.textMuted, margin: '2px 0 0' }}>Issue a temporary login password</p></div>
                    <button
                      type="button"
                      onClick={handleAdminResetPassword}
                      disabled={adminActionLoading}
                      style={{ height: 30, backgroundColor: T.surface, color: T.textSub, border: `1px solid ${T.border}`, fontWeight: 600, fontSize: '.75rem', borderRadius: 6, padding: '0 10px', cursor: adminActionLoading ? 'default' : 'pointer', opacity: adminActionLoading ? 0.7 : 1 }}
                    >
                      {adminActionLoading ? 'Sending…' : 'Send Temporary Password'}
                    </button>
                  </div>

                  {canAssignUserRole && <div className="profile-admin-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                    <div><p style={{ fontWeight: 600, margin: 0, color: T.text, fontSize: '.8125rem' }}>System Role</p><p style={{ fontSize: '.75rem', color: T.textMuted, margin: '2px 0 0' }}>Assign permission tier</p></div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div className="relative" style={{ minWidth: '9rem', flex: 1 }}>
                        <select
                          className="input w-full pr-10"
                          value={targetUserRoleId ?? ''}
                          onChange={(e) => setTargetUserRoleId(Number(e.target.value))}
                          style={{ height: 32, padding: '0 8px', backgroundColor: T.surface, border: `1px solid ${T.border}`, borderRadius: 6, appearance: 'none', fontSize: '.75rem' }}
                          disabled={adminActionLoading || !roles.length}
                        >
                          <option value="">Select role</option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: T.textMuted }} />
                      </div>
                      <button
                        type="button"
                        onClick={handleAdminUpdateRole}
                        disabled={adminActionLoading || !targetUserRoleId || !roles.length}
                        style={{ height: 30, backgroundColor: T.primary, color: 'white', border: `1px solid ${T.primary}`, fontWeight: 600, fontSize: '.75rem', borderRadius: 6, padding: '0 10px', cursor: adminActionLoading ? 'default' : 'pointer', opacity: adminActionLoading ? 0.7 : 1, whiteSpace: 'nowrap' }}
                      >
                        {adminActionLoading ? 'Updating…' : 'Update Role'}
                      </button>
                    </div>
                  </div>}
                </div>
              </div>
            )}
            </div>

            {showResetPasswordModal && (
              <div
                onClick={() => !adminActionLoading && setShowResetPasswordModal(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  background: 'rgba(15, 23, 42, 0.55)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 70,
                  padding: '1.25rem',
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="card"
                  style={{
                    width: 'min(540px, 100%)',
                    padding: '1.25rem',
                    borderRadius: '0.9rem',
                    background: T.surface,
                    border: `1px solid ${T.border}`,
                    boxShadow: '0 20px 55px rgba(15, 23, 42, 0.25)',
                  }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h4 className="text-lg font-semibold" style={{ margin: 0, color: T.text }}>Send temporary password?</h4>
                      <p className="text-sm text-muted" style={{ margin: '0.35rem 0 0' }}>
                        This will generate a new temporary password and email it to <strong>{editedStaff?.email || 'the user'}</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowResetPasswordModal(false)}
                      disabled={adminActionLoading}
                      style={{ padding: '0.4rem 0.6rem' }}
                      aria-label="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-3 mt-6">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowResetPasswordModal(false)}
                      disabled={adminActionLoading}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={confirmAdminResetPassword}
                      disabled={adminActionLoading}
                      style={{ backgroundColor: T.success, color: 'white', border: 'none', fontWeight: 700 }}
                    >
                      {adminActionLoading ? 'Sending…' : 'Send Password'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            <section style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8, padding: '18px 20px', marginBottom: 22 }}>
              <div className="flex items-center justify-between flex-wrap gap-3" style={{ marginBottom: '.8rem' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '.95rem', fontWeight: 750, color: T.text }}>Leave Allocation</h4>
                  <p style={{ margin: '.2rem 0 0', color: T.textMuted, fontSize: '.76rem' }}>Current cycle balances by leave type</p>
                </div>
                {!leaveBalancesLoading && currentCycleLeaveBalances.length > 0 && (
                  <div style={{ textAlign: 'right', fontSize: '.77rem', color: T.textSub }}>
                    Total Used: <strong style={{ color: T.text }}>{leaveTotals.used}</strong> / {leaveTotals.max} days · <strong style={{ color: T.primary }}>{Math.max(0, leaveTotals.max - leaveTotals.used)}d left</strong>
                  </div>
                )}
              </div>
              {leaveBalancesLoading ? (
                <div style={{ padding: '1.5rem', textAlign: 'center', color: T.textMuted, fontSize: '.8rem' }}>Loading live leave balances…</div>
              ) : currentCycleLeaveBalances.length === 0 ? (
                <div style={{ padding: '1rem', borderRadius: '.5rem', background: T.surfaceAlt, color: T.textMuted, fontSize: '.8rem' }}>
                  {leaveBalancesError ? 'Leave allocations are unavailable for this staff account.' : 'No leave allocations in the current cycle.'}
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,320px),1fr))', gap: '.8rem 1.25rem' }}>
                  {currentCycleLeaveBalances.map((balance, index) => {
                    const used = Number(balance.used_days) || 0;
                    const maximum = (Number(balance.allocated_days) || 0) + (Number(balance.carried_over_days) || 0);
                    const remaining = Math.max(0, maximum - used);
                    const percentage = maximum > 0 ? Math.min((used / maximum) * 100, 100) : 0;
                    const tone = percentage <= 40
                      ? { bar: '#10b981', bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' }
                      : percentage <= 70
                      ? { bar: '#f59e0b', bg: '#fffbeb', fg: '#b45309', border: '#fde68a' }
                      : { bar: '#ef4444', bg: '#fef2f2', fg: '#b91c1c', border: '#fecaca' };
                    return (
                      <div key={balance.id || `${balance.leave_type_id}-${index}`} style={{ display: 'flex', flexDirection: 'column', gap: '.42rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem', fontSize: '.78rem' }}>
                          <span style={{ color: T.text, fontWeight: 650 }}>{balance.leave_type_name || balance.leaveTypeName || 'Leave'}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem', whiteSpace: 'nowrap' }}>
                            <strong style={{ color: T.text, fontVariantNumeric: 'tabular-nums' }}>{used}/{maximum}d</strong>
                            <span style={{ padding: '.08rem .4rem', borderRadius: 99, background: tone.bg, color: tone.fg, border: `1px solid ${tone.border}`, fontSize: '.68rem', fontWeight: 650 }}>{remaining} left</span>
                          </span>
                        </div>
                        <div role="progressbar" aria-label={`${balance.leave_type_name || balance.leaveTypeName || 'Leave'} used`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percentage)} style={{ height: 7, width: '100%', overflow: 'hidden', borderRadius: 99, background: '#f1f5f9' }}>
                          <div style={{ height: '100%', width: `${percentage}%`, borderRadius: 99, background: tone.bar, transition: 'width .2s ease' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12, paddingBottom: 8, borderBottom: `1px solid ${T.border}` }}>
                <h4 style={{ margin: 0, fontSize: '.925rem', fontWeight: 700, color: T.text }}>Key Information</h4>
                <span style={{ fontSize: '.78rem', color: T.textMuted }}>Core employment, contact, and payroll summary</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<User className="w-4 h-4 text-muted" />, 'Full Name', staffFullName || 'Not specified')}
                {renderField(<Briefcase className="w-4 h-4 text-muted" />, 'Designation', editedStaff.departmentRole || editedStaff.designation)}
                {renderField(<Building2 className="w-4 h-4 text-muted" />, 'Department', editedStaff.department)}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Date Employed', formatDate(editedStaff.joiningDate || editedStaff.dateEmployed || editedStaff.joining_date || editedStaff.date_employed))}
                {renderField(<Clock className="w-4 h-4 text-muted" />, 'Years Employed', computeYearsEmployed(editedStaff.joiningDate || editedStaff.dateEmployed || editedStaff.joining_date || editedStaff.date_employed))}
                {renderField(<Shield className="w-4 h-4 text-muted" />, 'Status', editedStaff.status)}
                {renderField(<FileText className="w-4 h-4 text-muted" />, 'Employee ID', editedStaff.employeeId || editedStaff.employee_id || 'Not specified')}
                {renderField(<Users className="w-4 h-4 text-muted" />, 'Employment Type', editedStaff.employmentType || editedStaff.employment_type || 'Not specified')}
                {renderField(<MapPin className="w-4 h-4 text-muted" />, 'Branch', editedStaff.branch || editedStaff.branchName || editedStaff.branch_name || 'Not specified')}
              </div>
            </div>
          </div>
        )}

        {/* Personal Tab */}
        {(activeTab === 'personal') && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <User className="w-5 h-5 text-primary" />
                Personal Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<User className="w-4 h-4 text-muted" />, 'First Name', editedStaff.firstName, 'firstName')}
                {renderField(<User className="w-4 h-4 text-muted" />, 'Middle Name', editedStaff.middleName, 'middleName')}
                {renderField(<User className="w-4 h-4 text-muted" />, 'Last Name', editedStaff.lastName, 'lastName')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Date of Birth', formatDate(editedStaff.dateOfBirth || editedStaff.date_of_birth), 'dateOfBirth', 'date')}
                {renderField(
                  <User className="w-4 h-4 text-muted" />,
                  'Gender',
                  editedStaff.gender,
                  'gender',
                  'select',
                  genderOptions
                )}
                {renderField(
                  <Activity className="w-4 h-4 text-muted" />,
                  'Blood Group',
                  editedStaff.bloodGroup || editedStaff.blood_group,
                  'bloodGroup',
                  'select',
                  bloodGroupOptions
                )}
                {renderField(
                  <Shield className="w-4 h-4 text-muted" />,
                  'Religion',
                  editedStaff.religion,
                  'religion'
                )}
                {renderField(
                  <MapPin className="w-4 h-4 text-muted" />,
                  'State of Origin',
                  editedStaff.stateOfOrigin || editedStaff.state_of_origin,
                  'stateOfOrigin',
                  'select',
                  nigerianStates
                )}
                {renderField(
                  <MapPin className="w-4 h-4 text-muted" />,
                  'LGA',
                  editedStaff.lga,
                  'lga',
                  'select',
                  selectedStateLgas
                )}
                {renderField(
                  <Users className="w-4 h-4 text-muted" />,
                  'Marital Status',
                  editedStaff.maritalStatus || editedStaff.marital_status,
                  'maritalStatus',
                  'select',
                  maritalStatusOptions
                )}
              </div>
            </div>
          </div>
        )}

        {/* Employment Tab */}
        {(activeTab === 'employment') && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-primary" />
                Employment Details
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<Briefcase className="w-4 h-4 text-muted" />, 'Designation', editedStaff.departmentRole || editedStaff.designation, 'designation')}
                {renderField(
                  <Building2 className="w-4 h-4 text-muted" />,
                  'Department',
                  editedStaff.department,
                  'department',
                  'select',
                  departments.map(d => ({ value: d.name, label: d.name }))
                )}
                {renderField(
                  <MapPin className="w-4 h-4 text-muted" />,
                  'Branch',
                  editedStaff.branch || editedStaff.branch_name,
                  'branchId',
                  'select',
                  branches.map(b => ({ value: b.id, label: b.name }))
                )}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Date Joined', formatDate(editedStaff.joiningDate || editedStaff.dateEmployed), 'joiningDate', 'date')}
                {renderField(
                  <Users className="w-4 h-4 text-muted" />,
                  'Employment Type',
                  editedStaff.employmentType || editedStaff.employment_type,
                  'employmentType',
                  'select',
                  employmentTypeOptions
                )}
                {renderField(
                  <Target className="w-4 h-4 text-muted" />,
                  'Job Status',
                  editedStaff.jobStatus || editedStaff.status,
                  'jobStatus',
                  'select',
                  jobStatusOptions
                )}
                {renderField(<Clock className="w-4 h-4 text-muted" />, 'Weekly Hours', editedStaff.weeklyWorkingHours || editedStaff.weekly_working_hours, 'weeklyWorkingHours', 'number')}
                {renderField(<CalendarDays className="w-4 h-4 text-muted" />, 'Probation End', formatDate(editedStaff.probationEndDate || editedStaff.probation_end_date), 'probationEndDate', 'date')}
                {renderField(<CalendarDays className="w-4 h-4 text-muted" />, 'Contract End', formatDate(editedStaff.contractEndDate || editedStaff.contract_end_date), 'contractEndDate', 'date')}
                {renderField(<Clock className="w-4 h-4 text-muted" />, 'Notice Period', `${editedStaff.noticePeriodDays || editedStaff.notice_period_days || 'N/A'} days`, 'noticePeriodDays', 'number')}
                {renderField(<Award className="w-4 h-4 text-muted" />, 'Pay Grade', editedStaff.payGrade || editedStaff.pay_grade, 'payGrade')}
                {renderField(<Banknote className="w-4 h-4 text-muted" />, 'Base Salary', editedStaff.baseSalary || editedStaff.base_salary, 'baseSalary', 'number')}
                {renderField(
                  <Banknote className="w-4 h-4 text-muted" />,
                  'Gratuity Applicable',
                  editedStaff.gratuityApplicable === '1' || editedStaff.gratuityApplicable === true || editedStaff.gratuityApplicable === 'Yes' || editedStaff.gratuity_applicable === 1 ? 'Yes' : 'No',
                  'gratuityApplicable',
                  'select',
                  gratuityOptions
                )}
                {renderField(
                  <Clock className="w-4 h-4 text-muted" />,
                  'Overtime Eligible',
                  editedStaff.overtimeEligibility === '1' || editedStaff.overtimeEligibility === true || editedStaff.overtimeEligibility === 'Yes' || editedStaff.overtime_eligibility === 1 ? 'Yes' : 'No',
                  'overtimeEligibility',
                  'select',
                  overtimeEligibilityOptions
                )}
                {renderField(
                  <Briefcase className="w-4 h-4 text-muted" />,
                  'Work Mode',
                  editedStaff.workMode || editedStaff.work_mode,
                  'workMode',
                  'select',
                  workModeOptions
                )}
              </div>
            </div>
          </div>
        )}

        {/* Contact Tab */}
        {activeTab === 'personal' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Mail className="w-5 h-5 text-primary" />
                Contact Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<Mail className="w-4 h-4 text-muted" />, 'Email (Login)', editedStaff.personalEmail || editedStaff.email, 'personalEmail')}
                {renderField(<Phone className="w-4 h-4 text-muted" />, 'Phone Number', editedStaff.phoneNumber || editedStaff.phone_number, 'phoneNumber')}
                {renderField(<Phone className="w-4 h-4 text-muted" />, 'Alternate Phone', editedStaff.alternatePhone || editedStaff.alternate_phone, 'alternatePhone')}
                {renderField(<MapPin className="w-4 h-4 text-muted" />, 'Current Address', editedStaff.currentAddress || editedStaff.current_address, 'currentAddress', 'textarea')}
                {renderField(<MapPin className="w-4 h-4 text-muted" />, 'Permanent Address', editedStaff.permanentAddress || editedStaff.permanent_address, 'permanentAddress', 'textarea')}
                {renderField(<MapPin className="w-4 h-4 text-muted" />, 'Town/City', editedStaff.town, 'town')}
                {renderField(<MapPin className="w-4 h-4 text-muted" />, 'ZIP Code', editedStaff.zipCode || editedStaff.zip_code, 'zipCode')}
              </div>
            </div>
          </div>
        )}

        {/* Education Tab */}
        {activeTab === 'qualifications' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-primary" />
                Education & Qualifications
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<GraduationCap className="w-4 h-4 text-muted" />, 'Highest Qualification', editedStaff.highestQualification, 'highestQualification')}
                {renderField(<BookOpen className="w-4 h-4 text-muted" />, 'University/School', editedStaff.universitySchool, 'universitySchool')}
                {renderField(<BookOpen className="w-4 h-4 text-muted" />, 'Course of Study', editedStaff.courseOfStudy, 'courseOfStudy')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Year of Graduation', editedStaff.yearOfGraduation, 'yearOfGraduation', 'number')}
                {renderField(<Award className="w-4 h-4 text-muted" />, 'Professional Certifications', editedStaff.professionalCertifications, 'professionalCertifications', 'textarea')}
                {renderField(<BookOpen className="w-4 h-4 text-muted" />, 'Languages Known', editedStaff.languagesKnown, 'languagesKnown')}
                {renderField(<Award className="w-4 h-4 text-muted" />, 'Primary Skills', editedStaff.primarySkills, 'primarySkills', 'textarea')}
              </div>
            </div>
          </div>
        )}

        {/* Emergency Contact Tab */}
        {activeTab === 'personal' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-primary" />
                Emergency Contact Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<User className="w-4 h-4 text-muted" />, 'Contact Name', editedStaff.emergencyContactName, 'emergencyContactName')}
                {renderField(<Phone className="w-4 h-4 text-muted" />, 'Contact Phone', editedStaff.emergencyContactPhone, 'emergencyContactPhone')}
                {renderField(<Users className="w-4 h-4 text-muted" />, 'Relationship', editedStaff.emergencyContactRelationship, 'emergencyContactRelationship')}
              </div>
            </div>
          </div>
        )}

        {/* Banking Tab */}
        {activeTab === 'employment' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-primary" />
                Banking & Tax Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<Building2 className="w-4 h-4 text-muted" />, 'Bank Name', editedStaff.bankName, 'bankName')}
                {renderField(<CreditCard className="w-4 h-4 text-muted" />, 'Account Number', editedStaff.bankAccountNumber, 'bankAccountNumber')}
                {renderField(<CreditCard className="w-4 h-4 text-muted" />, 'IFSC Code', editedStaff.bankIfscCode, 'bankIfscCode')}
                {renderField(<FileText className="w-4 h-4 text-muted" />, 'Tax ID (TIN)', editedStaff.taxIdentificationNumber, 'taxIdentificationNumber')}
                {renderField(<Banknote className="w-4 h-4 text-muted" />, 'Provident Fund ID', editedStaff.providentFundId, 'providentFundId')}
                {renderField(<Banknote className="w-4 h-4 text-muted" />, 'Medical Insurance ID', editedStaff.medicalInsuranceId, 'medicalInsuranceId')}
              </div>
            </div>
          </div>
        )}

        {/* Medical Tab */}
        {activeTab === 'qualifications' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-primary" />
                Medical Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<Activity className="w-4 h-4 text-muted" />, 'Blood Group', editedStaff.bloodGroup, 'bloodGroup')}
                {renderField(<AlertCircle className="w-4 h-4 text-muted" />, 'Allergies', editedStaff.allergies, 'allergies', 'textarea')}
                {renderField(<AlertCircle className="w-4 h-4 text-muted" />, 'Medical Notes', editedStaff.specialMedicalNotes, 'specialMedicalNotes', 'textarea')}
                {renderField(<Shield className="w-4 h-4 text-muted" />, 'Medical Insurance', editedStaff.medicalInsuranceId, 'medicalInsuranceId')}
                {renderField(<Shield className="w-4 h-4 text-muted" />, 'Gratuity Applicable', editedStaff.gratuityApplicable ? 'Yes' : 'No', 'gratuityApplicable')}
              </div>
            </div>
          </div>
        )}

        {/* Resignation Tab */}
        {activeTab === 'employment' && (
          <div className="space-y-6">
            <div>
              <h4 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-primary" />
                Resignation & Exit Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Resignation Date', formatDate(editedStaff.resignationDate), 'resignationDate', 'date')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Notice Period Start', formatDate(editedStaff.noticePeriodStart), 'noticePeriodStart', 'date')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Notice Period End', formatDate(editedStaff.noticePeriodEnd), 'noticePeriodEnd', 'date')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Last Working Date', formatDate(editedStaff.lastWorkingDate), 'lastWorkingDate', 'date')}
                {renderField(<Calendar className="w-4 h-4 text-muted" />, 'Relieving Date', formatDate(editedStaff.relievingDate), 'relievingDate', 'date')}
                {renderField(<FileText className="w-4 h-4 text-muted" />, 'Reason for Leaving', editedStaff.reasonForLeaving, 'reasonForLeaving', 'textarea')}
                {renderField(<BookOpen className="w-4 h-4 text-muted" />, 'Previous Company', editedStaff.previousCompany, 'previousCompany')}
                {renderField(<Clock className="w-4 h-4 text-muted" />, 'Experience (Years)', editedStaff.experienceYears, 'experienceYears', 'number')}
                {renderField(<BadgeCheck className="w-4 h-4 text-muted" />, 'Reference Check', editedStaff.referenceCheckStatus, 'referenceCheckStatus')}
                {renderField(<BadgeCheck className="w-4 h-4 text-muted" />, 'Background Verification', editedStaff.backgroundVerificationStatus, 'backgroundVerificationStatus')}
              </div>
            </div>
          </div>
        )}

        {/* Guarantors Tab */}
        {activeTab === 'records' && (
          <GuarantorForm 
            staffId={staff.id} 
            onSuccess={() => {
              // Optionally refresh staff data if needed
              console.log('Guarantors updated');
            }} 
          />
        )}

        {/* Leave History Tab */}
        {activeTab === 'records' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-lg font-semibold flex items-center gap-2" style={{ color: T.text }}>
                <CalendarClock className="w-5 h-5" style={{ color: T.primary }} />
                Leave History
              </h4>
              <p style={{ fontSize: '0.82rem', color: T.textMuted, margin: 0 }}>
                {leaveHistory.length} request{leaveHistory.length !== 1 ? 's' : ''} total
              </p>
            </div>

            {leaveHistoryLoading ? (
              <div className="text-center py-16">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 mx-auto" style={{ borderColor: T.primary }}></div>
                <p style={{ color: T.textMuted, marginTop: '1rem' }}>Loading leave history...</p>
              </div>
            ) : leaveHistory.length === 0 ? (
              <div className="text-center py-16" style={{ backgroundColor: T.surfaceAlt, borderRadius: '1rem' }}>
                <CalendarClock className="w-12 h-12 mx-auto mb-3" style={{ color: T.textMuted }} />
                <p style={{ fontWeight: 600, color: T.text, margin: 0 }}>No leave requests yet</p>
                <p style={{ fontSize: '0.85rem', color: T.textMuted, marginTop: '0.25rem' }}>
                  Every leave request this staff member submits will show up here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {leaveHistory.map((req) => {
                  const tone: BadgeTone = req.status === 'Approved' ? 'success'
                    : req.status === 'Rejected' ? 'danger'
                    : req.status === 'Pending' ? 'warning'
                    : req.status === 'Cancelled' ? 'neutral'
                    : 'primary';
                  return (
                    <div key={req.id} className="p-4" style={{ backgroundColor: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: '0.65rem' }}>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <p style={{ fontWeight: 700, color: T.text, margin: 0, fontSize: '0.92rem' }}>{req.leaveType} Leave</p>
                          <p style={{ fontSize: '0.8rem', color: T.textSub, margin: '0.2rem 0 0' }}>
                            {new Date(req.startDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            {' → '}
                            {new Date(req.endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                            {' · '}{req.duration} day{req.duration > 1 ? 's' : ''}
                          </p>
                        </div>
                        <StatusBadge label={req.status} tone={tone} />
                      </div>
                      {req.reason && (
                        <p style={{ fontSize: '0.84rem', color: T.textSub, marginTop: '0.6rem', marginBottom: 0 }}>
                          <strong style={{ color: T.text }}>Reason:</strong> {req.reason}
                        </p>
                      )}
                      {req.status === 'Rejected' && req.rejectionReason && (
                        <p style={{ fontSize: '0.84rem', color: T.danger, marginTop: '0.4rem', marginBottom: 0 }}>
                          <strong>Rejection reason:</strong> {req.rejectionReason}
                        </p>
                      )}
                      <p style={{ fontSize: '0.72rem', color: T.textMuted, marginTop: '0.5rem', marginBottom: 0 }}>
                        Requested {req.requestedAt ? new Date(req.requestedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                        {req.status !== 'Pending' && req.reviewedAt ? ` · Reviewed ${new Date(req.reviewedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Documents Tab */}
        {activeTab === 'records' && (
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h4 className="text-xl font-bold flex items-center gap-2" style={{ color: T.text }}>
                    <FileText className="w-6 h-6" style={{ color: T.primary }} />
                    Staff Documents
                  </h4>
                  <p className="text-sm text-muted" style={{ marginTop: '0.25rem' }}>
                    {documents.length} document{documents.length !== 1 ? 's' : ''} uploaded
                  </p>
                </div>
                <button
                  className="btn btn-primary flex items-center gap-2"
                  onClick={() => setShowUploadModal(true)}
                  disabled={isEditing}
                  style={{ padding: '0.75rem 1.5rem' }}
                >
                  <Upload className="w-4 h-4" />
                  Upload Document
                </button>
              </div>

              {documentsLoading ? (
                <div className="text-center py-16">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                  <p className="text-muted mt-4">Loading documents...</p>
                </div>
              ) : documents.length === 0 ? (
                <div className="text-center py-16" style={{ backgroundColor: T.surfaceAlt, borderRadius: '1rem' }}>
                  <FileText className="w-16 h-16 text-muted mx-auto mb-4" />
                  <p className="text-lg font-medium text-gray-900 mb-2">No documents uploaded</p>
                  <p className="text-sm text-muted mb-6">Upload documents like ID, certificates, resumes, etc.</p>
                  <button
                    className="btn btn-primary"
                    onClick={() => setShowUploadModal(true)}
                    style={{ padding: '0.75rem 1.5rem' }}
                  >
                    <Upload className="w-4 h-4 mr-2" />
                    Upload Your First Document
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Document Categories */}
                  <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {['ID Document', 'Resume/CV', 'Certificate', 'Reference Letter', 'Medical Report', 'Training Certificate'].map((type) => {
                      const count = documents.filter(d => d.document_type === type).length;
                      return (
                        <div 
                          key={type}
                          className="p-3 rounded-lg border text-center"
                          style={{ 
                            backgroundColor: count > 0 ? getDocumentTypeColor(type).bg : T.surfaceAlt,
                            borderColor: count > 0 ? getDocumentTypeColor(type).border : T.border
                          }}
                        >
                          <p className="text-xs font-semibold" style={{ color: count > 0 ? getDocumentTypeColor(type).text : T.textSub }}>
                            {type}
                          </p>
                          <p className="text-lg font-bold mt-1" style={{ color: count > 0 ? getDocumentTypeColor(type).text : T.textMuted }}>
                            {count}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  {/* Documents Table */}
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <table className="w-full">
                      <thead style={{ backgroundColor: T.surfaceAlt }}>
                        <tr>
                          <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Document Type</th>
                          <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">File Name</th>
                          <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Upload Date</th>
                          <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Size</th>
                          <th className="text-left py-4 px-6 text-sm font-semibold text-gray-700">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {documents.map((doc) => (
                          <tr key={doc.id} className="hover:bg-gray-50 transition-colors">
                            <td className="py-4 px-6">
                              <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold"
                                style={{
                                  backgroundColor: getDocumentTypeColor(doc.document_type).bg,
                                  color: getDocumentTypeColor(doc.document_type).text,
                                  border: `1px solid ${getDocumentTypeColor(doc.document_type).border}`
                                }}>
                                {doc.document_type}
                              </span>
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: '#dbeafe' }}>
                                  <FileType className="w-5 h-5 text-blue-600" />
                                </div>
                                <div>
                                  <p className="font-medium text-sm text-gray-900">{doc.document_name}</p>
                                  <p className="text-xs text-muted uppercase">{doc.mime_type.split('/')[1]}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-6 text-sm text-gray-600">
                              {formatDate(doc.uploaded_at)}
                            </td>
                            <td className="py-4 px-6">
                              <span className="text-sm text-gray-600">{(doc.file_size / 1024).toFixed(1)} KB</span>
                            </td>
                            <td className="py-4 px-6">
                              <div className="flex items-center gap-2">
                                <button
                                  className="btn btn-sm btn-outline flex items-center gap-1"
                                  onClick={() => setViewingDocument(doc)}
                                  title="View"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span className="hidden sm:inline">View</span>
                                </button>
                                <button
                                  className="btn btn-sm btn-outline flex items-center gap-1"
                                  onClick={() => handleDownloadDocument(doc)}
                                  title="Download"
                                >
                                  <Download className="w-3 h-3" />
                                  <span className="hidden sm:inline">Download</span>
                                </button>
                                <button
                                  className="btn btn-sm btn-outline red flex items-center gap-1"
                                  onClick={() => handleDeleteDocument(doc.id, doc.document_name)}
                                  title="Delete"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  <span className="hidden sm:inline">Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

    {/* Upload Document Modal */}
    {showUploadModal && (
      <>
        <div className="modal-overlay" onClick={() => setShowUploadModal(false)}></div>
        <div className="modal">
          <div className="modal-header">
            <h3>Upload Document</h3>
            <button className="btn btn-ghost btn-icon" onClick={() => setShowUploadModal(false)}>
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="modal-content">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Document Type *</label>
                <select
                  className="input w-full"
                  value={selectedDocumentType}
                  onChange={(e) => setSelectedDocumentType(e.target.value)}
                >
                  <option value="">Select document type</option>
                  <option value="ID Document">ID Document</option>
                  <option value="Resume/CV">Resume/CV</option>
                  <option value="Certificate">Certificate</option>
                  <option value="Reference Letter">Reference Letter</option>
                  <option value="Medical Report">Medical Report</option>
                  <option value="Training Certificate">Training Certificate</option>
                  <option value="Performance Review">Performance Review</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2">File *</label>
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
                  <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-sm text-gray-600 mb-1">
                    {selectedFile ? selectedFile.name : 'Drag and drop your file here, or click to browse'}
                  </p>
                  <p className="text-xs text-muted mb-3">PDF, JPG, PNG (Max 10MB)</p>
                  <input
                    type="file"
                    id="file-upload"
                    className="hidden"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => e.target.files && setSelectedFile(e.target.files[0])}
                  />
                  <label htmlFor="file-upload" className="btn btn-sm btn-outline cursor-pointer">
                    Choose File
                  </label>
                </div>
              </div>
              {error && (
                <div className="bg-red-50 border-l-4 border-red-500 p-3">
                  <p className="text-sm text-red-700">{error}</p>
                </div>
              )}
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-outline" onClick={() => setShowUploadModal(false)}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={handleUploadDocument}
              disabled={uploadingDocument || !selectedFile || !selectedDocumentType}
            >
              {uploadingDocument ? 'Uploading...' : 'Upload Document'}
            </button>
          </div>
        </div>
      </>
    )}

    {/* View Document Modal */}
    {viewingDocument && (
      <>
        <div className="modal-overlay" onClick={() => setViewingDocument(null)} style={{ zIndex: 9999 }}></div>
        <div className="modal" style={{ maxWidth: '900px', zIndex: 10000, position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', height: '80vh', display: 'flex', flexDirection: 'column' }}>
          <div className="modal-header" style={{ flexShrink: 0 }}>
            <div className="flex items-center gap-3">
              <FileType className="w-6 h-6 text-primary" />
              <div>
                <h3>{viewingDocument.document_name}</h3>
                <p className="text-xs text-muted mt-0.5">
                  {viewingDocument.document_type} • {(viewingDocument.file_size / 1024).toFixed(1)} KB • {formatDate(viewingDocument.uploaded_at)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button 
                className="btn btn-sm btn-primary" 
                onClick={() => handleDownloadDocument(viewingDocument)}
                title="Download"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
              <a
                href={viewingDocumentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm btn-outline"
                title="Open in new tab"
              >
                <Eye className="w-4 h-4" />
                Full Screen
              </a>
              <button className="btn btn-ghost btn-icon" onClick={() => setViewingDocument(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="modal-content" style={{ flex: 1, overflow: 'auto', padding: '0', backgroundColor: '#f1f5f9' }}>
            {/* Document Preview */}
            <div className="w-full h-full flex items-center justify-center p-4">
              {viewingDocument.mime_type.includes('image') ? (
                // Image preview
                <img
                  src={viewingDocumentUrl}
                  alt={viewingDocument.document_name}
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                  style={{ maxHeight: '70vh' }}
                />
              ) : viewingDocument.mime_type === 'application/pdf' ? (
                // PDF preview
                <iframe
                  src={viewingDocumentUrl}
                  className="w-full h-full rounded-lg shadow-lg"
                  style={{ minHeight: '70vh', border: 'none' }}
                  title={viewingDocument.document_name}
                />
              ) : (
                // Other file types - show download prompt
                <div className="text-center p-8 bg-white rounded-lg shadow-md">
                  <File className="w-20 h-20 text-primary mx-auto mb-4" />
                  <h4 className="text-lg font-semibold mb-2">{viewingDocument.document_name}</h4>
                  <p className="text-muted mb-4">This file type cannot be previewed. Please download to view.</p>
                  <button className="btn btn-primary" onClick={() => handleDownloadDocument(viewingDocument)}>
                    <Download className="w-4 h-4 mr-2" />
                    Download File
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </>
    )}
    </div>
  );
}
