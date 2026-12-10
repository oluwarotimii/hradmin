import axios from 'axios';
import { API_ENDPOINT } from '../config/config';

const base = `${API_ENDPOINT}/offboarding`;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('authToken') || ''}` });
const errorMessage = (error: any, fallback: string) => error?.response?.data?.message || error?.message || fallback;

export type OffboardingQuestion = {
  id: number;
  question_text: string;
  response_type: 'short_text' | 'long_text' | 'yes_no' | 'date' | 'dropdown' | 'single_choice' | 'multiple_choice' | 'rating' | 'acknowledgement' | 'number';
  options?: string[];
  is_required: number | boolean;
  sort_order: number;
  answer_text?: string | null;
};
export type ResignationRequest = {
  id: number;
  user_id: number;
  staff_id: number;
  full_name?: string;
  email?: string;
  employee_id?: string;
  department?: string;
  designation?: string;
  branch_id?: number | null;
  branch_name?: string | null;
  letter_text: string;
  letter_file_name?: string;
  proposed_last_working_date: string;
  reason_for_leaving?: string;
  status: 'submitted' | 'under_review' | 'rejected' | 'withdrawn' | 'offboarding' | 'completed';
  employee_submitted_at: string;
  hr_notes?: string;
  offboarding_answers?: Array<{ question_id?: number; question_text: string; answer_text: string; answered_at: string }>;
};

export const getMyOffboarding = async () => {
  try { const { data } = await axios.get(`${base}/mine`, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not load your resignation request') }; }
};

export const submitResignation = async (form: FormData) => {
  try { const { data } = await axios.post(`${base}/mine`, form, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not submit resignation') }; }
};

export const saveOffboardingAnswers = async (requestId: number, answers: Record<number, string>) => {
  try { const { data } = await axios.post(`${base}/mine/answers`, { request_id: requestId, answers }, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not save offboarding answers') }; }
};

export const getOffboardingRequests = async () => {
  try { const { data } = await axios.get(`${base}/requests`, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not load offboarding requests') }; }
};

export const getOffboardingQuestions = async () => {
  try { const { data } = await axios.get(`${base}/questions`, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not load offboarding questions') }; }
};

export const reviewResignation = async (id: number, decision: 'review' | 'approve' | 'reject', hr_notes: string) => {
  try { const { data } = await axios.patch(`${base}/requests/${id}/review`, { decision, hr_notes }, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not update resignation request') }; }
};

export const completeOffboarding = async (id: number) => {
  try { const { data } = await axios.post(`${base}/requests/${id}/complete`, {}, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not complete offboarding') }; }
};

export const addOffboardingQuestion = async (question: { question_text: string; response_type: OffboardingQuestion['response_type']; options?: string[]; is_required: boolean; sort_order: number }) => {
  try { const { data } = await axios.post(`${base}/questions`, question, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not add offboarding question') }; }
};

export const archiveOffboardingQuestion = async (id: number) => {
  try { const { data } = await axios.delete(`${base}/questions/${id}`, { headers: headers() }); return data; }
  catch (error) { return { success: false, message: errorMessage(error, 'Could not archive offboarding question') }; }
};

export const downloadResignationLetter = async (id: number) => {
  const { data } = await axios.get(`${base}/requests/${id}/letter`, { headers: headers(), responseType: 'blob' });
  return data as Blob;
};
