import axios from 'axios';
import { API_ENDPOINT } from '../config/config';

const OPENINGS_ENDPOINT = `${API_ENDPOINT}/recruitment/openings`;
const RECRUITMENT_ENDPOINT = `${API_ENDPOINT}/recruitment`;
const JOB_POSTINGS_ENDPOINT = `${API_ENDPOINT}/job-postings`;

export interface JobOpening {
  id: number;
  title: string;
  description: string;
  department_id: number | null;
  department_name?: string | null;
  branch_id: number | null;
  branch_name?: string | null;
  location: string | null;
  salary_range_min?: number | null;
  salary_range_max?: number | null;
  employment_type: 'full_time' | 'part_time' | 'contract' | 'internship' | 'temporary';
  experience_level: 'entry' | 'mid' | 'senior' | 'executive' | null;
  headcount: number;
  hiring_manager_id: number | null;
  hiring_manager_name?: string | null;
  target_start_date: string | null;
  status: 'draft' | 'pending_approval' | 'open' | 'on_hold' | 'filled' | 'cancelled' | 'archived';
  active_postings_count: number;
  latest_active_posting_id?: number | null;
  created_at: string;
  updated_at: string;
  postings?: PublicPosting[];
}

export interface PublicPosting {
  id: number;
  title: string;
  status: string;
  is_active: boolean;
  closing_date: string;
  application_deadline: string;
  salary_range_min?: number | null;
  salary_range_max?: number | null;
  location?: string | null;
  department_name?: string | null;
  employment_type?: string;
  description?: string;
}

export interface RecruitmentStage {
  id: number;
  job_opening_id: number;
  name: string;
  stage_type: string;
  sort_order: number;
  application_count?: number;
}

export interface RecruitmentApplication {
  id: number;
  job_opening_id: number;
  applicant_name: string;
  applicant_email: string;
  applicant_phone?: string;
  applicant_location?: string;
  experience_summary?: string;
  education_summary?: string;
  resume_file_path?: string;
  cover_letter?: string;
  decision: 'pending' | 'passed' | 'rejected' | 'on_hold' | 'hired' | 'withdrawn';
  source: string;
  applied_at: string;
  stage_id: number | null;
  stage_name: string | null;
}

const requestError = (error: any, fallback: string) => error.response?.data?.message || error.message || fallback;

const authenticatedRequest = async <T>(request: () => Promise<any>, fallback: string): Promise<{success: boolean; data?: T; message?: string}> => {
  try {
    if (!authHeaders()) return { success: false, message: 'Your session has expired. Please sign in again.' };
    const response = await request();
    return response.data?.success
      ? { success: true, data: response.data.data }
      : { success: false, message: response.data?.message || fallback };
  } catch (error: any) {
    return { success: false, message: requestError(error, fallback) };
  }
};

export interface CreateJobOpeningInput {
  title: string;
  description: string;
  department_id?: number | null;
  location?: string;
  employment_type: JobOpening['employment_type'];
  experience_level?: JobOpening['experience_level'];
  headcount: number;
  target_start_date?: string | null;
  status: 'draft' | 'open';
}

export interface JobOpeningPage {
  openings: JobOpening[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
  };
}

const authHeaders = () => {
  const token = localStorage.getItem('authToken');
  return token ? { Authorization: `Bearer ${token}` } : null;
};

export const getJobOpenings = async (params: {
  page?: number;
  limit?: number;
  status?: string;
  departmentId?: number;
  search?: string;
} = {}): Promise<{ success: boolean; result?: JobOpeningPage; message?: string }> => {
  try {
    const headers = authHeaders();
    if (!headers) return { success: false, message: 'Your session has expired. Please sign in again.' };
    const response = await axios.get(OPENINGS_ENDPOINT, { headers, params });
    if (!response.data?.success || !Array.isArray(response.data?.data?.openings)) {
      return { success: false, message: response.data?.message || 'Unexpected job openings response' };
    }
    return { success: true, result: response.data.data };
  } catch (error: any) {
    return { success: false, message: error.response?.data?.message || error.message || 'Could not load job openings' };
  }
};

export const createJobOpening = async (input: CreateJobOpeningInput): Promise<{ success: boolean; opening?: JobOpening; message?: string }> => {
  try {
    const headers = authHeaders();
    if (!headers) return { success: false, message: 'Your session has expired. Please sign in again.' };
    const response = await axios.post(OPENINGS_ENDPOINT, input, { headers });
    return {
      success: Boolean(response.data?.success && response.data?.data?.opening),
      opening: response.data?.data?.opening,
      message: response.data?.message,
    };
  } catch (error: any) {
    return { success: false, message: error.response?.data?.message || error.message || 'Could not create job opening' };
  }
};
export const updateJobOpeningStatus = (openingId:number,status:JobOpening['status']) => authenticatedRequest<{opening:JobOpening}>(()=>axios.put(`${OPENINGS_ENDPOINT}/${openingId}`,{status},{headers:authHeaders()}),'Could not update opening status');

export const getOpeningDetails = (id: number) => authenticatedRequest<{opening: JobOpening}>(() => axios.get(`${OPENINGS_ENDPOINT}/${id}`, { headers: authHeaders() }), 'Could not load opening details');
export const getPipeline = (openingId: number) => authenticatedRequest<{stages: RecruitmentStage[]; applications: RecruitmentApplication[]}>(async () => {
  const [stageResponse, applicationResponse] = await Promise.all([
    axios.get(`${RECRUITMENT_ENDPOINT}/openings/${openingId}/stages`, { headers: authHeaders() }),
    axios.get(`${RECRUITMENT_ENDPOINT}/openings/${openingId}/applications`, { headers: authHeaders() }),
  ]);
  if (!stageResponse.data?.success || !applicationResponse.data?.success) throw new Error(stageResponse.data?.message || applicationResponse.data?.message || 'Could not load pipeline');
  return { data: { success: true, data: { stages: stageResponse.data.data.stages, applications: applicationResponse.data.data.applications } } };
}, 'Could not load pipeline');
export const createSourcedCandidate = (openingId: number, input: Record<string, unknown>) => authenticatedRequest<{application_id: number}>(() => axios.post(`${RECRUITMENT_ENDPOINT}/openings/${openingId}/applications`, input, { headers: authHeaders() }), 'Could not add candidate');
export const moveCandidate = (applicationId: number, input: Record<string, unknown>) => authenticatedRequest(() => axios.patch(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}/stage`, input, { headers: authHeaders() }), 'Could not update candidate');
export const getCandidateProfile = (applicationId: number) => authenticatedRequest<any>(() => axios.get(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}`, { headers: authHeaders() }), 'Could not load candidate details');
export const addCandidateNote = (applicationId: number, input: Record<string, unknown>) => authenticatedRequest(() => axios.post(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}/notes`, input, { headers: authHeaders() }), 'Could not save note');
export const emailCandidate = (applicationId: number, input: {subject: string; body: string}) => authenticatedRequest(() => axios.post(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}/email`, input, { headers: authHeaders() }), 'Could not send email');
export const hireCandidate = (applicationId: number, input: {role_id:number;branch_id:number;department_id:number}) => authenticatedRequest<{user_id:number}>(() => axios.post(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}/hire`, input, { headers: authHeaders() }), 'Could not start staff onboarding');
export const downloadCandidateResume = async (applicationId:number) => {
  try {
    const headers=authHeaders();
    if(!headers)return {success:false,message:'Your session has expired. Please sign in again.'};
    const response=await axios.get(`${RECRUITMENT_ENDPOINT}/applications/${applicationId}/resume`,{headers,responseType:'blob'});
    const url=URL.createObjectURL(response.data);const anchor=document.createElement('a');anchor.href=url;anchor.download=`candidate-${applicationId}-resume`;anchor.click();URL.revokeObjectURL(url);
    return {success:true};
  } catch(error:any) { return {success:false,message:requestError(error,'Could not download the CV')}; }
};
export const addPipelineStage = (openingId: number, input: {name: string; stage_type: string}) => authenticatedRequest<{stage: RecruitmentStage}>(() => axios.post(`${RECRUITMENT_ENDPOINT}/openings/${openingId}/stages`, input, { headers: authHeaders() }), 'Could not create stage');
export const createPublicPosting = (input: Record<string, unknown>) => authenticatedRequest<{jobPosting: PublicPosting}>(() => axios.post(JOB_POSTINGS_ENDPOINT, input, { headers: authHeaders() }), 'Could not publish job ad');
export const closePublicPosting = (postingId: number) => authenticatedRequest(() => axios.post(`${JOB_POSTINGS_ENDPOINT}/${postingId}/close`, {}, { headers: authHeaders() }), 'Could not close job ad');
export const getPublicPosting = async (postingId: number) => {
  try {
    const response = await axios.get(`${RECRUITMENT_ENDPOINT}/public/jobs/${postingId}`);
    return response.data?.success ? { success: true, posting: response.data.data.posting } : { success: false, message: response.data?.message };
  } catch (error: any) { return { success: false, message: requestError(error, 'Could not load this job') }; }
};
export const submitPublicApplication = async (postingId: number, input: FormData) => {
  try {
    const response = await axios.post(`${RECRUITMENT_ENDPOINT}/public/jobs/${postingId}/apply`, input);
    return response.data?.success ? { success: true, reference: response.data.data.reference } : { success: false, message: response.data?.message };
  } catch (error: any) { return { success: false, message: requestError(error, 'Could not submit application') }; }
};
export const getPublicJobUrl = (postingId: number) => `${window.location.origin}/careers/${postingId}`;
