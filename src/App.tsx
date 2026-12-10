import { useState, useEffect, useRef, useMemo, lazy, Suspense } from "react";
import { NotificationPanel } from "./components/NotificationPanel"; // Commented out - not functional
import { AllStaffView } from "./components/AllStaffView";
import { BranchManagementView } from "./components/BranchManagementView";
import { OffDaysView } from "./components/OffDaysView";
import { StatsCard } from "./components/StatsCard";
import { AttendanceChart } from "./components/AttendanceChart";
const DepartmentChart = lazy(() => import("./components/DepartmentChart").then(module => ({ default: module.DepartmentChart })));
import LeaveRequestCard from "./components/LeaveRequestCard";
import { RecentHires } from "./components/RecentHires";
import AttendanceStaffCardsView from "./components/AttendanceStaffCardsView";
import AttendanceView from "./components/AttendanceView";
import { EmployeesView } from "./components/EmployeesView";
import { DepartmentManagementView } from "./components/DepartmentManagementView";
import PerformanceView from "./components/PerformanceView";
import RecruitmentView from "./components/RecruitmentView";
import PublicJobApplicationPage from "./components/PublicJobApplicationPage";
import ReportsView from "./components/ReportsView";
import PayrollView from "./components/PayrollView";
import AppraisalView from "./components/AppraisalView";
import LeaveManagementView from "./components/LeaveManagementView";
import LeaveAllocationView from "./components/LeaveAllocationView";
import AttendanceLocationsView from "./components/AttendanceLocationsView";
import AttendanceReportView from "./components/AttendanceReportView";
import OffboardingView from "./components/OffboardingView";
import KPIView from "./components/KPIView";
import HolidayManagementView from "./components/HolidayManagementView";
import TimeOffManagementView from "./components/TimeOffManagementView";
import ShiftSchedulingView from "./components/ShiftSchedulingView";
import MyShiftsView from "./components/MyShiftsView";
import SettingsView from "./components/SettingsView";
import StaffLocationAssignmentView from "./components/StaffLocationAssignmentView";
import { getDashboardStats } from "./services/dashboardService";
// import  StaffManagementView  from "./components/StaffManagementView";
import { mockNotifications } from "./data/staffData";
import {
  LayoutDashboard,
  Users,
  Calendar,
  FileText,
  Settings,
  Search,
  Bell,
  UserPlus,
  Clock,
  Menu,
  PieChart,
  Building,
  Sun,
  Shield,
  User as UserIcon,
  DollarSign,
  Award,
  Target,
  CalendarDays,
  FileCheck,
  MapPin,
  ChevronRight,
  UserCheck,
  HelpCircle,
  Umbrella,
  Gift,
  History,
  BriefcaseBusiness
} from "lucide-react";
import { Login } from "./components/Login";
import { ForgotPasswordView } from "./components/ForgotPasswordView";
import { ResetPasswordView } from "./components/ResetPasswordView";
import RoleManagementView from "./components/RoleManagementView";
import SystemInitialization from "./components/SystemInitialization";
import UserManagementView from "./components/UserManagementView";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { checkSystemReadiness } from "./services/apiServices";
import { isAuthenticated, logout, getUserInfo, setupAxiosInterceptors } from "./services/authService";
import { useAuth } from "./AuthContext";
import { getAllStaff } from "./services/staffManagementService";
import { createLeaveRequest, getAllLeaveTypes } from "./services/leaveManagementService";
import HelpView from "./components/HelpView";
import { AuditTrailView } from "./components/AuditTrailView";
import { T } from "./theme";

interface SidebarProps {
  activeView: string;
  onNavigate: (view: string) => void;
  user?: {
    name?: string;
    email?: string;
    avatarInitials?: string;
  };
}

function Sidebar({ activeView, onNavigate, user }: SidebarProps) {
  const displayName = user?.displayName || user?.fullName || user?.full_name || user?.name || 'Guest User';

  // Generate avatar initials from user name if available
  const getAvatarInitials = () => {
    if (user?.avatarInitials) return user.avatarInitials;
    if (displayName) {
      const nameParts = displayName.trim().split(/\s+/);
      if (nameParts.length >= 2) {
        return (nameParts[0][0] + nameParts[1][0]).toUpperCase();
      } else if (nameParts.length === 1) {
        return nameParts[0][0].toUpperCase();
      }
    }
    // Default initials if no name is available
    return 'AU'; // Anonymous User
  };

  const mainMenu = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "allstaff", label: "All Staff", icon: Users },
    { key: "leave", label: "Leaves Management", icon: Calendar },
    { key: "leave-allocations", label: "Leave Allocations", icon: CalendarDays },
    { key: "time-off", label: "Time Off", icon: Umbrella },
    { key: "attendance", label: "Attendance", icon: Clock },
    { key: "offboarding", label: "Resignation & Offboarding", icon: FileCheck },
    { key: "attendance-locations", label: "Locations", icon: MapPin },
    { key: "branches", label: "Branch Management", icon: Building },
    { key: "departments", label: "Department Management", icon: Building },
    { key: "recruitment", label: "Recruitment", icon: BriefcaseBusiness },
    { key: "holidays", label: "Holidays", icon: CalendarDays },
    { key: "shiftscheduling", label: "Shift Scheduling", icon: Calendar },
  ];

  const settingsMenu = [
    { key: "usermanagement", label: "User Management", icon: UserIcon },
    { key: "rolemanagement", label: "Role Management", icon: Shield },
    { key: "staff-location-assignments", label: "Location Assignments", icon: MapPin },
    { key: "settings", label: "Settings", icon: Settings },
    { key: "audit-trail", label: "Audit Trail", icon: History },
    { key: "help", label: "Help & Guide", icon: HelpCircle },
  ];

  const NavGroup = ({ label, items }: { label: string; items: typeof mainMenu }) => (
    <div style={{ marginBottom: '1.75rem' }}>
      <p style={{ margin: '0 0 0.5rem', padding: '0 0.75rem', fontSize: '0.68rem', fontWeight: 700, color: T.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {label}
      </p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
        {items.map(({ key, label: itemLabel, icon: Icon }) => {
          const active = activeView === key;
          return (
            <li key={key} style={{ position: 'relative' }}>
              {active && (
                <span style={{ position: 'absolute', left: 0, top: '0.35rem', bottom: '0.35rem', width: 3, borderRadius: '0 3px 3px 0', background: T.primary }} />
              )}
              <button
                onClick={() => onNavigate(key)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.7rem', width: '100%',
                  padding: '0.55rem 0.75rem 0.55rem 1rem', margin: '0 0.5rem', maxWidth: 'calc(100% - 1rem)',
                  borderRadius: '8px', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  fontSize: '0.85rem', fontWeight: active ? 600 : 500,
                  color: active ? T.primary : T.textSub,
                  background: active ? T.primaryPale : 'transparent',
                  transition: 'background 0.12s, color 0.12s',
                }}
                onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = T.surfaceAlt; }}
                onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}
              >
                <Icon size={16} style={{ flexShrink: 0, color: active ? T.primary : T.textMuted }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{itemLabel}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div style={{
      background: T.surface, borderRight: `1px solid ${T.border}`, width: '16rem', height: '100vh',
      display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, boxShadow: '1px 0 3px rgba(15,23,42,0.04)',
    }}>
      <div style={{ padding: '1.25rem 1rem', borderBottom: `1px solid ${T.border}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ width: '2.5rem', height: '2.5rem', borderRadius: '10px', background: T.primary, boxShadow: '0 2px 6px rgba(30,64,175,0.3)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img src="/femtech.png" alt="Femtech TMS" style={{ width: '2rem', height: '2rem', objectFit: 'contain' }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', color: T.text, lineHeight: 1.2 }}>Femtech TMS</p>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: T.textMuted }}>Management Portal</p>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, padding: '1.25rem 0', overflowY: 'auto' }}>
        <NavGroup label="Main Menu" items={mainMenu} />
        <NavGroup label="Settings" items={settingsMenu} />
      </div>

      <div style={{ padding: '1rem', borderTop: `1px solid ${T.border}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
          <div style={{ width: '2.25rem', height: '2.25rem', borderRadius: '50%', background: T.primaryPale, border: `1px solid ${T.primaryBorder}`, color: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem', flexShrink: 0 }}>
            {getAvatarInitials()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 600, fontSize: '0.82rem', color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {displayName}
            </p>
            <p style={{ margin: 0, fontSize: '0.72rem', color: T.textMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {user?.email || 'No email'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  console.log('App component is rendering');
  // Use AuthContext for authentication state
  const auth = useAuth();
  const isLoggedIn = auth.isAuthenticated;
  const user = auth.user;
  const refreshUserData = auth.refreshUserData;

  const [isSystemInitialized, setIsSystemInitialized] = useState<boolean|null>(null); // null = checking, true/false = result
  const [forceUpdate, setForceUpdate] = useState(0); // Force re-render on login
  const [activeView, setActiveView] = useState("dashboard");
  const [isStaffProfileOpen, setIsStaffProfileOpen] = useState(false);
  const [attendanceCardsMode, setAttendanceCardsMode] = useState(true);
  const [preAuthView, setPreAuthView] = useState<string | null>(null);
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [selectedStaffFromSearch, setSelectedStaffFromSearch] = useState<any>(null);
  const [selectedResultIndex, setSelectedResultIndex] = useState(-1);
  const [searchInputRef, setSearchInputRef] = useState<HTMLInputElement | null>(null);
  const prevIsLoggedIn = useRef<boolean>(false);

  // Dashboard stats state
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const departmentChartData = useMemo(
    () => (dashboardStats?.departments || []).map((item: any) => ({ name: item.department || 'Unassigned', value: Number(item.count) || 0 })),
    [dashboardStats?.departments]
  );

  // Cached staff data for search
  const [cachedStaffData, setCachedStaffData] = useState<any[]>([]);
  
  // Initialize axios interceptors — must run before any other mount effect
  // below issues a request, otherwise those first calls go out without the
  // Authorization header attached and can spuriously 401.
  useEffect(() => {
    setupAxiosInterceptors();
  }, []);

  // Fetch staff data for search on mount
  useEffect(() => {
    const fetchStaffForSearch = async () => {
      try {
        const response = await getAllStaff(1, 1000);
        if (response.success && response.staff) {
          setCachedStaffData(response.staff);
        }
      } catch (error) {
        console.error('Error fetching staff for search:', error);
      }
    };
    
    fetchStaffForSearch();
  }, []);
  
  const [currentTime, setCurrentTime] = useState(() => {
    const now = new Date();
    const day = now.getDate();
    const month = now.toLocaleString('default', { month: 'long' });
    const year = now.getFullYear();
    const hours = now.getHours().toString().padStart(2, '0');
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const ordinal = day > 3 && day < 21 ? 'th' : ['st', 'nd', 'rd'][day % 10 - 1] || 'th';
    return `${day}${ordinal} ${month} ${year}. ${hours}:${minutes}`;
  });
  const unreadNotifications = mockNotifications.filter(n => !n.read).length;

  // Define the function outside of useEffect to make it accessible
  const checkSystemInitialization = async () => {
    console.log('Starting system initialization check...');
    try {
      console.log('About to call checkSystemReadiness...');
      const readinessData = await checkSystemReadiness();
      console.log('System initialization data:', readinessData);
      setIsSystemInitialized(readinessData.ready || readinessData.initialized || false);
    } catch (error) {
      console.error('Error checking system initialization:', error);
      // If there's an error checking (network error, timeout, etc.), assume system is not initialized
      setIsSystemInitialized(false);
    }
  };

  // Check system initialization status on mount
  useEffect(() => {
    console.log('Checking system initialization...');
    checkSystemInitialization();
  }, []);

  // Check for reset password token in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('token')) {
      setPreAuthView('reset-password');
    }
  }, []);

  // Fetch dashboard stats function (defined outside useEffect to be reusable)
  const fetchDashboardStats = async () => {
    try {
      setStatsLoading(true);
      const result = await getDashboardStats();
      if (result.success && result.stats) {
        setDashboardStats(result.stats);
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
    } finally {
      setStatsLoading(false);
    }
  };

  // Fetch dashboard stats on mount
  useEffect(() => {
    fetchDashboardStats();
  }, []);

  // Check login status and load user details only after system initialization is confirmed
  useEffect(() => {
    if (isSystemInitialized === true) {
      const authenticated = isAuthenticated();

      // Only fetch dashboard if actually logged in and we haven't fetched yet
      if (authenticated && !dashboardStats) {
        fetchDashboardStats();
      }
    }
  }, [isSystemInitialized]); // Only run when system init completes

  // Track login state changes
  useEffect(() => {
    if (isLoggedIn && !prevIsLoggedIn.current) {
      // User just logged in
      console.log('User logged in, fetching dashboard stats');
      fetchDashboardStats();
    }
    prevIsLoggedIn.current = isLoggedIn;
  }, [isLoggedIn]);

  const handleLogin = async () => {
    // Force a reload of auth state from localStorage
    await auth.refreshUserData();
    // Update forceUpdate to trigger re-render and show dashboard
    setForceUpdate(prev => prev + 1);
    // Fetch dashboard stats after login
    fetchDashboardStats();
  };

  const handleLogout = () => {
    auth.logout();
    prevIsLoggedIn.current = false;
    // Clear dashboard stats on logout
    setDashboardStats(null);
    // Force redirect to login
    window.location.href = '/';
  };

  // Handle global search with multiple categories
  const handleSearch = (query: string) => {
    setSearchQuery(query);
    setSelectedResultIndex(-1);

    if (query.trim() === "") {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const queryLower = query.toLowerCase();
    const allResults: any[] = [];

    // Staff search - using REAL data from cachedStaffData
    const staffMatches = cachedStaffData.filter(staff =>
      `${staff.full_name || ''} ${staff.firstName || ''} ${staff.lastName || ''}`.toLowerCase().includes(queryLower) ||
      (staff.email || '').toLowerCase().includes(queryLower) ||
      (staff.work_email || '').toLowerCase().includes(queryLower) ||
      (staff.employee_id || '').toLowerCase().includes(queryLower) ||
      (staff.department || '').toLowerCase().includes(queryLower) ||
      (staff.departmentRole || '').toLowerCase().includes(queryLower) ||
      (staff.phoneNumber || '').includes(query)
    ).slice(0, 5).map((staff, index) => ({
      type: 'staff',
      category: 'Staff Members',
      categoryIcon: '👤',
      id: staff.user_id || staff.id,
      title: staff.full_name || `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || `User ${staff.user_id}`,
      subtitle: `${staff.departmentRole || staff.designation || 'Staff'} • ${staff.department || 'Unassigned'}`,
      meta: staff.status === 'active' ? '✓ Active' : '⊘ Inactive',
      metaColor: staff.status === 'active' ? '#16a34a' : '#6b7280',
      data: staff,
      resultIndex: index
    }));

    // Department search - using REAL data from cachedStaffData
    const departmentMap = new Map<string, number>();
    cachedStaffData.forEach(staff => {
      const dept = staff.department || 'Unassigned';
      departmentMap.set(dept, (departmentMap.get(dept) || 0) + 1);
    });
    
    const departmentMatches = Array.from(departmentMap.entries())
      .filter(([dept]) => dept.toLowerCase().includes(queryLower))
      .map(([dept, count], index) => ({
        type: 'department',
        category: 'Departments',
        categoryIcon: '🏢',
        id: `dept-${dept}`,
        title: dept,
        subtitle: `View staff in ${dept}`,
        meta: `${count} staff`,
        metaColor: '#2563eb',
        data: { name: dept, count },
        resultIndex: index
      }));

    allResults.push(...staffMatches, ...departmentMatches);

    setSearchResults(allResults);
    setShowSearchResults(allResults.length > 0);
  };

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K or Cmd+K to focus search
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchInputRef?.focus();
        return;
      }

      if (!showSearchResults || searchResults.length === 0) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedResultIndex(prev =>
          prev < searchResults.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedResultIndex(prev =>
          prev > 0 ? prev - 1 : searchResults.length - 1
        );
      } else if (e.key === 'Enter' && selectedResultIndex >= 0) {
        e.preventDefault();
        handleSearchResultClick(searchResults[selectedResultIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowSearchResults(false);
        setSelectedResultIndex(-1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showSearchResults, searchResults, selectedResultIndex, searchInputRef]);

  // Handle click outside search results
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.search-container')) {
        setShowSearchResults(false);
        setSelectedResultIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle search result click
  const handleSearchResultClick = (result: any) => {
    if (result.type === 'staff') {
      setActiveView('allstaff');
      setSelectedStaffFromSearch(result.data);
      setShowSearchResults(false);
      setSearchQuery("");
    } else if (result.type === 'department') {
      setActiveView('allstaff');
      setShowSearchResults(false);
      setSearchQuery("");
    } else if (result.type === 'leave') {
      setActiveView('leave');
      setShowSearchResults(false);
      setSearchQuery("");
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const day = now.getDate();
      const month = now.toLocaleString('default', { month: 'long' });
      const year = now.getFullYear();
      const hours = now.getHours().toString().padStart(2, '0');
      const minutes = now.getMinutes().toString().padStart(2, '0');
      const ordinal = day > 3 && day < 21 ? 'th' : ['st', 'nd', 'rd'][day % 10 - 1] || 'th';
      setCurrentTime(`${day}${ordinal} ${month} ${year}. ${hours}:${minutes}`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const renderDashboardContent = () => {
    const activeTab = 'overview';
    switch (activeTab) {
      case "overview":
        return (
          <div className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md-grid-cols-2 lg-grid-cols-3 gap-6">
              <StatsCard
                title="Active Staff"
                value={statsLoading ? '...' : dashboardStats?.activeEmployees || 0}
                change={statsLoading ? '' : `${dashboardStats?.totalEmployees || 0} current staff`}
                changeType="positive"
                icon={Users}
                iconColor="bg-blue"
              />
              <StatsCard
                title="Attendance Rate"
                value={statsLoading ? '...' : `${dashboardStats?.attendanceRate || 0}%`}
                change={statsLoading ? '' : 'Today'}
                changeType="positive"
                icon={Clock}
                iconColor="bg-green"
              />
              <StatsCard
                title="Pending Leaves"
                value={statsLoading ? '...' : dashboardStats?.pendingLeaves || 0}
                change={statsLoading ? '' : 'Needs attention'}
                changeType="neutral"
                icon={Calendar}
                iconColor="bg-orange"
              />
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg-grid-cols-2 gap-6">
              <AttendanceChart />
              <Suspense fallback={<div className="card" style={{ minHeight: 270, display: 'grid', placeItems: 'center', color: '#64748b' }}>Loading department chart…</div>}>
                <DepartmentChart data={departmentChartData} />
              </Suspense>
            </div>

            {/* Leave Requests */}
            <div className="grid grid-cols-1 gap-6">
              <LeaveRequestCard />
            </div>
          </div>
        );
      
      default:
        return null;
    }
  };

  const renderContent = () => {
    switch (activeView) {
      case "dashboard":
        // Check if user has dashboard access permission
        // Admin (roleId === 1) OR users with wildcard (*) OR users with dashboard:access permission
        const userRoleId = user?.roleId || user?.role_id;
        const userPermissions = user?.permissions || [];
        const hasDashboardAccess = user && (
          userRoleId === 1 ||  // Admin (role_id: 1)
          userPermissions.includes('*') ||  // Wildcard permission
          user.has_dashboard_access  // Explicit dashboard access flag
        );
        
        if (!hasDashboardAccess) {
          return (
            <div className="card p-6">
              <div className="text-center py-12">
                <Shield className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                <h2 className="text-2xl font-bold text-gray-700 mb-2">Access Denied</h2>
                <p className="text-gray-600 mb-4">You don't have permission to access the Femtech TMS Admin Dashboard.</p>
                <p className="text-sm text-gray-500">Please contact your administrator if you believe this is an error.</p>
              </div>
            </div>
          );
        }
        return (
          <div>
            {renderDashboardContent()}
          </div>
        );

      case "allstaff":
        return <AllStaffView initialSelectedStaff={selectedStaffFromSearch} onProfileVisibilityChange={setIsStaffProfileOpen} />;

      case "offdays":
        return <OffDaysView />;

      case "leave":
        return <LeaveManagementView />;

      case "leave-allocations":
        return <LeaveAllocationView />;

      case "attendance":
        return attendanceCardsMode
          ? <AttendanceStaffCardsView onOpenDetailed={() => setAttendanceCardsMode(false)} />
          : <AttendanceView onReturnToCards={() => setAttendanceCardsMode(true)} />;

      case "attendance-locations":
        return <AttendanceLocationsView />;

      case "attendance-reports":
        return <AttendanceReportView />;

      case "offboarding":
        return <OffboardingView />;

      case "branches":
        return <BranchManagementView />;

      case "departments":
        return <DepartmentManagementView />;

      case "employees":
        return <EmployeesView />;

      case "performance":
        return <PerformanceView />;

      case "recruitment":
        return <RecruitmentView />;

      case "reports":
        return <ReportsView />;

      case "payroll":
        return <PayrollView />;

      case "appraisal":
        return <AppraisalView />;

      case "kpi":
        return <KPIView />;

      case "holidays":
        return <HolidayManagementView />;

      case "time-off":
      case "floating-days":
      case "time-off-banks":
        return <TimeOffManagementView />;

      case "shiftscheduling":
        return <ShiftSchedulingView />;

      case "my-shifts":
        // return <MyShiftsView />;

      case "usermanagement":
        return <UserManagementView />;
      case "rolemanagement":
        return <RoleManagementView />;
      case "settings":
        return <SettingsView />;
      case "help":
        return <HelpView />;
      case "staff-location-assignments":
        return <StaffLocationAssignmentView />;

      case "audit-trail":
        return <AuditTrailView />;

      default:
        return null;
    }
  };

  const getPageTitle = () => {
    switch (activeView) {
      case "dashboard":
        return {
          title: "Femtech TMS",
          subtitle: "Welcome back! Here's what's happening with your organization today."
        };
      case "allstaff":
        return {
          title: "All Staff Directory",
          subtitle: "Comprehensive staff management and profile viewing"
        };
      case "offdays":
        return {
          title: "Off Days Management",
          subtitle: "Manage and assign staff off days"
        };
      case "leave":
        return {
          title: "Leave Management",
          subtitle: "Manage employee leave requests and balances"
        };
      case "leave-allocations":
        // Leave Allocations renders its own page heading inside the view.
        return { title: "", subtitle: "" };
      case "attendance":
        return {
          title: "Attendance Tracking",
          subtitle: "Monitor employee attendance and work hours"
        };
      case "offboarding":
        return {
          title: "Resignation & Offboarding",
          subtitle: "Submit resignation letters and manage employee exits"
        };
      case "attendance-locations":
        return {
          title: "Attendance Locations",
          subtitle: "Manage approved GPS check-in locations"
        };
      case "attendance-reports":
        return {
          title: "Attendance Reports",
          subtitle: "Comprehensive attendance analytics and reporting"
        };
      case "branches":
        return {
          title: "Branch Management",
          subtitle: "Attendance reports and branch analytics"
        };
      case "departments":
        return {
          title: "Department Management",
          subtitle: "Manage organizational departments and structures"
        };
      case "employees":
        return {
          title: "Employee Directory",
          subtitle: "Manage and view all employee information"
        };
      case "performance":
        return {
          title: "Performance Management",
          subtitle: "Track and manage employee performance reviews"
        };
      case "recruitment":
        return {
          title: "Recruitment",
          subtitle: "Manage job openings and candidate applications"
        };
      case "reports":
        return {
          title: "Reports & Analytics",
          subtitle: "Generate and manage HR reports"
        };
      case "payroll":
        return {
          title: "Payroll Management",
          subtitle: "Manage payroll runs and employee compensation"
        };
      case "appraisal":
        return {
          title: "Appraisal Management",
          subtitle: "Manage employee performance evaluations"
        };
      case "kpi":
        return {
          title: "KPI Management",
          subtitle: "Track and manage key performance indicators"
        };
      case "holidays":
        return {
          title: "Holiday Management",
          subtitle: "Manage company holidays and non-working days"
        };
      case "time-off":
      case "floating-days":
      case "time-off-banks":
        return {
          title: "Time Off",
          subtitle: "Manage day-off programs and requests"
        };
      case "holiday-duty-roster":
        return {
          title: "Holiday Duty Roster",
          subtitle: "Assign staff to work during holidays"
        };
      case "shiftscheduling":
        return {
          title: "Shift Scheduling",
          subtitle: "Manage employee shift assignments and schedules"
        };
      case "my-shifts":
        return {
          title: "My Shifts",
          subtitle: "View your assigned shifts and upcoming schedule"
        };
      case "usermanagement":
        return {
          title: "User Management",
          subtitle: "Manage system users and their access rights"
        };
      case "rolemanagement":
        return {
          title: "Role Management",
          subtitle: "Manage user roles and permissions"
        };
      case "settings":
        return {
          title: "Settings",
          subtitle: "Configure your TMS preferences"
        };
      case "help":
        return {
          title: "Help & User Guide",
          subtitle: "Learn how to use each module in Femtech TMS"
        };
      case "staff-location-assignments":
        return {
          title: "Staff Location Assignments",
          subtitle: "Assign specific attendance locations to staff members"
        };
      case "audit-trail":
        return {
          title: "Audit Trail",
          subtitle: "View all changes made across the system"
        };
      default:
        return {
          title: "HR Dashboard",
          subtitle: "Welcome back!"
        };
    }
  };

  const pageInfo = getPageTitle();

  const publicCareerMatch = window.location.pathname.match(/^\/careers\/(\d+)\/?$/);
  if (publicCareerMatch) {
    return <PublicJobApplicationPage postingId={Number(publicCareerMatch[1])} />;
  }

  console.log('isSystemInitialized value:', isSystemInitialized);

  // If system initialization status is still being checked, show a loading state
  if (isSystemInitialized === null) {
    return (
      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        height: '100vh',
        backgroundColor: '#f8fafc'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '1.5rem', marginBottom: '1rem', color: '#2563eb' }}>Femtech TMS</div>
          <div style={{ fontSize: '1rem', color: '#64748b' }}>Checking system status...</div>
        </div>
      </div>
    );
  }

  // If system is not initialized, show the SystemInitialization component
  if (isSystemInitialized === false) {
    console.log('Showing SystemInitialization component');
    return (
      <ErrorBoundary>
        <SystemInitialization onSystemInitialized={() => {
          // When system is initialized, refresh the readiness check
          checkSystemInitialization();
        }} />
      </ErrorBoundary>
    );
  } else {
    console.log('System is initialized, proceeding to login check');
  }

  // Only check for login after system is confirmed initialized
  if (!isLoggedIn) {
    if (preAuthView === 'forgot-password') {
      return <ForgotPasswordView onBack={() => setPreAuthView(null)} />;
    }
    if (preAuthView === 'reset-password') {
      return <ResetPasswordView onBack={() => setPreAuthView(null)} />;
    }
    return <Login onLogin={handleLogin} onForgotPassword={() => setPreAuthView('forgot-password')} />;
  }

  return (
    <div className="app-layout">
      <Sidebar activeView={activeView} onNavigate={setActiveView} user={user} />
      <main className="main-content">
        {/* Header */}
        <header style={{ background: T.surface, borderBottom: `1px solid ${T.border}`, position: 'sticky', top: 0, zIndex: 10 }}>
          <div className="flex items-center justify-between px-6 py-4">
            <div className="flex items-center gap-4">
              <button
                className="sidebar-trigger"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '2rem', height: '2rem', border: `1px solid ${T.border}`, borderRadius: '7px', background: 'transparent', cursor: 'pointer', color: T.textSub }}
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="search-container" style={{ position: 'relative', width: '100%', maxWidth: '500px' }}>
                <div style={{ position: 'relative' }}>
                  <Search size={14} color={T.textMuted} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    ref={setSearchInputRef}
                    type="text"
                    placeholder="Search staff, departments, leave types... (Ctrl+K)"
                    value={searchQuery}
                    onChange={(e) => handleSearch(e.target.value)}
                    onFocus={() => searchQuery && searchResults.length > 0 && setShowSearchResults(true)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.875rem 0.55rem 2.2rem', border: `1.5px solid ${T.border}`, borderRadius: '8px', fontSize: '0.85rem', color: T.text, background: T.surfaceAlt, outline: 'none', fontFamily: 'inherit' }}
                  />
                </div>

                {/* Enhanced Search Results Dropdown */}
                {showSearchResults && searchResults.length > 0 && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 0.5rem)',
                    left: 0,
                    right: 0,
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '0.5rem',
                    boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)',
                    maxHeight: '500px',
                    overflowY: 'auto',
                    zIndex: 50
                  }}>
                    {/* Group results by category */}
                    {(() => {
                      const grouped = searchResults.reduce((acc: any, result: any) => {
                        if (!acc[result.category]) {
                          acc[result.category] = [];
                        }
                        acc[result.category].push(result);
                        return acc;
                      }, {});

                      return Object.entries(grouped).map(([category, items]: [string, any]) => (
                        <div key={category}>
                          {/* Category Header */}
                          <div style={{
                            padding: '0.5rem 1rem',
                            backgroundColor: '#f9fafb',
                            borderBottom: '1px solid #e5e7eb',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            color: '#6b7280',
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em'
                          }}>
                            {items[0].categoryIcon} {category}
                          </div>

                          {/* Results in Category */}
                          {items.map((result: any, itemIndex: number) => {
                            const globalIndex = searchResults.indexOf(result);
                            return (
                              <button
                                key={`${category}-${itemIndex}`}
                                onClick={() => handleSearchResultClick(result)}
                                style={{
                                  width: '100%',
                                  padding: '0.875rem 1rem',
                                  borderBottom: '1px solid #f3f4f6',
                                  backgroundColor: selectedResultIndex === globalIndex ? '#f0f9ff' : 'white',
                                  border: 'none',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  transition: 'all 0.15s'
                                }}
                                onMouseEnter={(e) => {
                                  setSelectedResultIndex(globalIndex);
                                  e.currentTarget.style.backgroundColor = '#f0f9ff';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = 'white';
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: 0 }}>
                                    {/* Avatar */}
                                    {result.type === 'staff' && (
                                      <div style={{
                                        width: '2.5rem',
                                        height: '2.5rem',
                                        borderRadius: '50%',
                                        backgroundColor: '#e5e7eb',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '0.8rem',
                                        fontWeight: 600,
                                        color: '#6b7280',
                                        flexShrink: 0
                                      }}>
                                        {result.data.firstName[0] + result.data.lastName[0]}
                                      </div>
                                    )}
                                    {(result.type === 'department' || result.type === 'leave') && (
                                      <div style={{
                                        width: '2.5rem',
                                        height: '2.5rem',
                                        borderRadius: '50%',
                                        backgroundColor: 'rgba(37, 99, 235, 0.1)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        fontSize: '1rem',
                                        flexShrink: 0
                                      }}>
                                        {result.categoryIcon}
                                      </div>
                                    )}

                                    {/* Content */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                      <p style={{ fontWeight: 500, fontSize: '0.875rem', margin: 0, color: '#0f172a' }}>
                                        {result.title}
                                      </p>
                                      <p style={{ fontSize: '0.75rem', color: '#6b7280', margin: 0, marginTop: '0.25rem' }}>
                                        {result.subtitle}
                                      </p>
                                    </div>
                                  </div>

                                  {/* Meta Info */}
                                  <div style={{
                                    padding: '0.25rem 0.75rem',
                                    backgroundColor: result.metaColor + '15',
                                    color: result.metaColor,
                                    borderRadius: '0.25rem',
                                    fontSize: '0.7rem',
                                    fontWeight: 600,
                                    whiteSpace: 'nowrap',
                                    flexShrink: 0
                                  }}>
                                    {result.meta}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      ));
                    })()}

                    {/* Footer Info */}
                    <div style={{
                      padding: '0.75rem 1rem',
                      backgroundColor: '#f9fafb',
                      borderTop: '1px solid #e5e7eb',
                      fontSize: '0.7rem',
                      color: '#6b7280',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}>
                      <span>Found {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}</span>
                      <span>↑↓ Navigate • ↵ Select • ESC Close</span>
                    </div>
                  </div>
                )}

                {/* No Results State */}
                {showSearchResults && searchResults.length === 0 && searchQuery.trim() !== "" && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 0.5rem)',
                    left: 0,
                    right: 0,
                    backgroundColor: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '0.5rem',
                    boxShadow: '0 10px 25px rgba(0, 0, 0, 0.15)',
                    padding: '2rem 1rem',
                    textAlign: 'center',
                    zIndex: 50
                  }}>
                    <p style={{ color: '#6b7280', fontSize: '0.875rem', margin: 0 }}>
                      No results found for "{searchQuery}"
                    </p>
                    <p style={{ color: '#9ca3af', fontSize: '0.75rem', margin: '0.5rem 0 0 0' }}>
                      Try searching by name, ID, department, or leave type
                    </p>
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: T.textSub, marginRight: '0.5rem' }}>{currentTime}</span>
              {/* Notification bell commented out - not functional
              <button className="btn btn-ghost btn-icon" onClick={() => setNotificationPanelOpen(!notificationPanelOpen)} style={{ position: 'relative' }}>
                <Bell className="w-5 h-5" />
                {unreadNotifications > 0 && (
                  <span className="badge badge-sm badge-error">{unreadNotifications}</span>
                )}
              </button>
              */}
              <button
                onClick={handleLogout}
                style={{ fontSize: '0.82rem', fontWeight: 600, padding: '0.5rem 1rem', border: `1px solid ${T.border}`, borderRadius: '8px', background: T.surface, color: T.textSub, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Logout
              </button>
              <div style={{ width: '2.1rem', height: '2.1rem', borderRadius: '50%', background: T.primaryPale, border: `1px solid ${T.primaryBorder}`, color: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.78rem' }}>
                {(() => {
                  const name = user?.displayName || user?.fullName || user?.full_name || user?.name || '';
                  const parts = name.trim().split(/\s+/).filter(Boolean);
                  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
                  if (parts.length === 1) return parts[0][0].toUpperCase();
                  return 'AD';
                })()}
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <div className="px-8 py-10 max-w-7xl mx-auto" style={activeView === 'allstaff' && isStaffProfileOpen ? { padding: '24px 20px 64px' } : undefined}>
          {pageInfo.title && !(activeView === 'allstaff' && isStaffProfileOpen) && (
            <div className="mb-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-primary tracking-tight">{pageInfo.title}</h1>
                <p className="text-secondary mt-2 text-lg font-medium opacity-80">{pageInfo.subtitle}</p>
              </div>
            </div>
          )}

          {renderContent()}
        </div>
      </main>
      {notificationPanelOpen && <NotificationPanel onClose={() => setNotificationPanelOpen(false)} />}
    </div>
  );
}
