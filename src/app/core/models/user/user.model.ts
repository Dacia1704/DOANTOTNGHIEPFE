import { RoleCode, UserStatus } from '../auth/auth.model';

export interface UserProfile {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  avatarUrl: string;
  citizenId: string;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  phoneVerifiedAt: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  roles: RoleCode[];
}

export interface UserList {
  items: UserProfile[];
  page: number;
  totalPages: number;
  total: number;
}

export const ROLE_LABELS: Record<RoleCode, string> = {
  TENANT: 'Người thuê',
  LANDLORD: 'Chủ trọ',
  ADMIN: 'Quản trị viên',
};

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Chưa hoạt động',
  BLOCKED: 'Đã bị khóa',
};

export interface UserOverview {
  agreements: Array<{
    id: string;
    agreementCode: string;
    roomNumber: string;
    propertyName: string;
    roleInAgreement: 'TENANT' | 'LANDLORD' | string;
    counterpartyId: string;
    counterpartyName: string;
    price: number;
    startDate: string | null;
    endDate: string | null;
    status: string;
  }>;
  listings: Array<{
    id: string;
    title: string;
    propertyName: string | null;
    status: string;
    createdAt: string | null;
  }>;
  reviews: {
    avgRating: number;
    totalCount: number;
    items: Array<{
      id: string;
      targetType: 'LANDLORD' | 'TENANT' | string;
      reviewerId: string;
      reviewerName: string;
      rating: number;
      comment: string | null;
      hidden: boolean;
      createdAt: string | null;
    }>;
  };
  reports: Array<{
    id: string;
    roleInReport: 'REPORTED' | 'REPORTER' | string;
    reasonCode: string;
    status: string;
    warningLevel: number;
    createdAt: string | null;
  }>;
}
