import axios from 'axios';

const API_BASE = 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach auth token to every request if present
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Auth
export const registerUser = (data) => api.post('/auth/register', data);
export const loginUser = (data) => api.post('/auth/login', data);
export const getProfile = () => api.get('/auth/profile');

// KYC
export const submitKYC = (data) => api.post('/kyc', data);
export const getMyKYC = () => api.get('/kyc/me');

// Properties
export const createProperty = (data) => api.post('/properties', data);
export const getMyProperties = () => api.get('/properties/mine');
export const getPropertyByInviteCode = (code) => api.get(`/properties/invite/${code}`);
export const updateProperty = (id, data) => api.put(`/properties/${id}`, data);
export const deleteProperty = (id) => api.delete(`/properties/${id}`);

// Risk
export const assessRisk = (data) => api.post('/risk/assess', data);
export const getMyRisk = () => api.get('/risk/me');

// Policies
export const getPolicyQuote = (propertyId) => api.get(`/policies/quote/${propertyId}`);
export const createPolicy = (data) => api.post('/policies', data);
export const getMyPolicies = () => api.get('/policies/me');
export const getLandlordPolicies = () => api.get('/policies/landlord');

// Payments
export const makePayment = (data) => api.post('/payments', data);
export const getMyPayments = () => api.get('/payments/me');
export const getPaymentsByPolicy = (policyId) => api.get(`/payments/policy/${policyId}`);

// Claims
export const getMyClaims = () => api.get('/claims/me');

// File a claim with an optional image (multipart/form-data)
export const fileClaimWithImage = (formData) => {
  const token = localStorage.getItem('token');
  return axios.post(`${API_BASE}/claims`, formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      // Do NOT set Content-Type here — axios/browser sets it with the boundary
    },
  });
};

export default api;
