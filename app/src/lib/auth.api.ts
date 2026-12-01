import api from "./api";

export interface AuthUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: "CUSTOMER" | "PROVIDER" | "ADMIN";
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
  lastLoginAt?: string | null;
  /** Returned by GET /me only */
  hasPassword?: boolean;
  hasGoogle?: boolean;
  provider?: {
    id: string;
    businessName: string;
    description?: string | null;
    serviceArea?: string | null;
    verificationStatus: string;
    ratingAvg: number;
    ratingCount: number;
    isAvailable: boolean;
  } | null;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  /** Only set by Google sign-in: true when the account was just created */
  isNewUser?: boolean;
}

export interface IdentifyResult {
  exists: boolean;
  hasPassword: boolean;
  hasGoogle: boolean;
  firstName: string | null;
}

export interface BecomeProviderPayload {
  businessName: string;
  description?: string;
  serviceArea: string;
  serviceRadiusKm?: number;
  latitude: number;
  longitude: number;
  pricingMin?: number;
  pricingMax?: number;
  categoryIds: string[];
  phone?: string;
  /** Confirms the user accepts that an active paid customer plan ends */
  acknowledgePlanLoss?: boolean;
}

export interface RegisterPayload {
  name: string;
  email?: string;
  phone?: string;
  password: string;
}

export interface RegisterProviderPayload {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  businessName: string;
  description?: string;
  serviceArea: string;
  serviceRadiusKm?: number;
  latitude?: number | null;
  longitude?: number | null;
  pricingMin?: number;
  pricingMax?: number;
  categoryIds?: string[];
}

export interface LoginPayload {
  email?: string;
  phone?: string;
  password: string;
}

export interface CreateUserPayload {
  name: string;
  email?: string;
  phone?: string;
  password: string;
  role: "CUSTOMER" | "PROVIDER" | "ADMIN";
  businessName?: string;
  description?: string;
  serviceArea?: string;
}

export interface AdminUserListItem {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  provider?: { businessName: string; verificationStatus: string } | null;
}

export interface AdminUsersResponse {
  users: AdminUserListItem[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
}

export const authApi = {
  register: async (payload: RegisterPayload): Promise<AuthResponse> => {
    const { data } = await api.post("/api/auth/register", payload);
    return data.data;
  },

  registerProvider: async (payload: RegisterProviderPayload): Promise<AuthResponse> => {
    const { data } = await api.post("/api/auth/register-provider", payload);
    return data.data;
  },

  login: async (payload: LoginPayload): Promise<AuthResponse> => {
    const { data } = await api.post("/api/auth/login", payload);
    return data.data;
  },

  identify: async (payload: { email?: string; phone?: string }): Promise<IdentifyResult> => {
    const { data } = await api.post("/api/auth/identify", payload);
    return data.data;
  },

  becomeProvider: async (payload: BecomeProviderPayload): Promise<AuthResponse> => {
    const { data } = await api.post("/api/auth/become-provider", payload);
    return data.data;
  },

  logout: async (refreshToken: string): Promise<void> => {
    await api.post("/api/auth/logout", { refreshToken });
  },

  googleSignIn: async (idToken: string): Promise<AuthResponse> => {
    const { data } = await api.post("/api/auth/google", { idToken });
    return data.data;
  },

  createUser: async (payload: CreateUserPayload): Promise<{ user: AuthUser }> => {
    const { data } = await api.post("/api/auth/admin/create-user", payload);
    return data.data;
  },

  getMe: async (): Promise<AuthUser> => {
    const { data } = await api.get("/api/users/me");
    return data.data;
  },

  updateMe: async (payload: { name?: string; email?: string; phone?: string | null }): Promise<AuthUser> => {
    const { data } = await api.patch("/api/users/me", payload);
    return data.data;
  },

  changePassword: async (currentPassword: string | undefined, newPassword: string): Promise<void> => {
    await api.patch("/api/users/me/password", { currentPassword, newPassword });
  },
};

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count: {
    providers: number;
    eventServices: number;
  };
}

export interface EventTypeCatalogItem {
  type: string;
  label: string;
  icon: string;
  color: string;
}

export interface AdminCategoriesResponse {
  categories: AdminCategoryItem[];
  eventTypes: EventTypeCatalogItem[];
}

export const adminApi = {
  getStats: async (): Promise<AdminDashboardStats> => {
    const { data } = await api.get("/api/admin/stats");
    return data.data;
  },

  listUsers: async (params?: {
    role?: string;
    status?: string;
    search?: string;
    page?: number;
  }): Promise<AdminUsersResponse> => {
    const { data } = await api.get("/api/admin/users", { params });
    return data.data;
  },

  updateStatus: async (
    id: string,
    status: "ACTIVE" | "INACTIVE" | "SUSPENDED"
  ): Promise<AdminUserListItem> => {
    const { data } = await api.patch(`/api/admin/users/${id}/status`, { status });
    return data.data;
  },

  deleteUser: async (id: string): Promise<void> => {
    await api.delete(`/api/admin/users/${id}`);
  },

  listCategories: async (): Promise<AdminCategoriesResponse> => {
    const { data } = await api.get("/api/admin/categories");
    return data.data;
  },

  createCategory: async (payload: {
    name: string;
    slug?: string;
    icon?: string;
    isActive?: boolean;
  }): Promise<AdminCategoryItem> => {
    const { data } = await api.post("/api/admin/categories", payload);
    return data.data;
  },

  updateCategory: async (
    id: string,
    payload: {
      name?: string;
      slug?: string;
      icon?: string | null;
      isActive?: boolean;
    }
  ): Promise<AdminCategoryItem> => {
    const { data } = await api.patch(`/api/admin/categories/${id}`, payload);
    return data.data;
  },

  deleteCategory: async (id: string): Promise<{ success: boolean; message: string; deactivated?: boolean }> => {
    const { data } = await api.delete(`/api/admin/categories/${id}`);
    return data;
  },

  listPlans: async (): Promise<AdminPlansResponse> => {
    const { data } = await api.get("/api/admin/plans");
    return data.data;
  },

  createPlan: async (payload: {
    name: string;
    slug?: string;
    description?: string;
    price: number;
    currency?: string;
    interval: "MONTHLY" | "YEARLY";
    isActive?: boolean;
    targetRole?: "PROVIDER" | "CUSTOMER";
  }): Promise<AdminPlanItem> => {
    const { data } = await api.post("/api/admin/plans", payload);
    return data.data;
  },

  updatePlan: async (
    id: string,
    payload: {
      name?: string;
      slug?: string;
      description?: string | null;
      price?: number;
      currency?: string;
      interval?: "MONTHLY" | "YEARLY";
      isActive?: boolean;
    }
  ): Promise<AdminPlanItem> => {
    const { data } = await api.patch(`/api/admin/plans/${id}`, payload);
    return data.data;
  },

  deletePlan: async (id: string): Promise<{ success: boolean; message: string; deactivated?: boolean }> => {
    const { data } = await api.delete(`/api/admin/plans/${id}`);
    return data;
  },
};

export interface AdminPlanItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
  currency: string;
  interval: "MONTHLY" | "YEARLY";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  activeSubscribers: number;
  targetRole: "PROVIDER" | "CUSTOMER";
  _count: {
    subscriptions: number;
  };
}

export interface AdminPlansResponse {
  plans: AdminPlanItem[];
  stats: {
    totalPlans: number;
    activePlans: number;
    totalSubscribers: number;
    estimatedMRR: number;
  };
}

export interface AdminDashboardStats {
  totalUsers: number;
  providersCount: number;
  customersCount: number;
  adminsCount: number;
  totalEvents: number;
  activeEvents: number;
  totalLeads: number;
  acceptedLeads: number;
  leadConversionRate: number;
  totalBookings: number;
  completedBookings: number;
  activeSubscriptions: number;
  pendingVerifications: number;
  grossMerchandiseValue: number;
  totalCommissions: number;
  mrr: number;
}

