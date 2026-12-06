import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';

export const ADMIN_ROUTES: Routes = [
  {
    path: 'dashboard',
    title: 'Tổng quan hệ thống | Trọ Tốt',
    loadComponent: () =>
      import('./dashboard/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
  },
  {
    path: 'ai-service',
    title: 'Quản lý AI Service | Trọ Tốt',
    loadComponent: () =>
      import('./ai-management/ai-management.component').then((m) => m.AiManagementComponent),
  },
  {
    path: 'moderation',
    title: 'Kiểm duyệt cộng đồng | Trọ Tốt',
    loadComponent: () =>
      import('./community-moderation/community-moderation.component').then(
        (m) => m.CommunityModerationComponent,
      ),
  },
  {
    path: 'moderation/:id',
    title: 'Chi tiết kiểm duyệt | Trọ Tốt',
    loadComponent: () =>
      import('./community-moderation/moderation-detail-page.component').then(
        (m) => m.ModerationDetailPageComponent,
      ),
  },
  {
    path: 'roles',
    title: 'Phân quyền & vai trò | Trọ Tốt',
    loadComponent: () =>
      import('./role-management/role-management').then((m) => m.RoleManagementComponent),
  },
  {
    path: 'reviews',
    title: 'Quản lý đánh giá | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/review/review-page.component').then((m) => m.ReviewPageComponent),
  },
  {
    path: 'reviews/:targetId',
    title: 'Chi tiết đánh giá | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/review/review-page.component').then((m) => m.ReviewPageComponent),
  },
  {
    path: 'reports',
    title: 'Quản lý báo cáo | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/report/report-list-page.component').then(
        (m) => m.ReportListPageComponent,
      ),
  },
  {
    path: 'reports/:id',
    title: 'Chi tiết báo cáo | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/report/report-detail-page.component').then(
        (m) => m.ReportDetailPageComponent,
      ),
  },
  {
    path: 'messages',
    loadComponent: () =>
      import('@shared/pages/chat/chat-page.component').then((m) => m.ChatPageComponent),
  },
  {
    path: 'property-types',
    loadComponent: () =>
      import('./property-type-management/property-type-management.component').then(
        (m) => m.PropertyTypeManagementComponent,
      ),
  },
  {
    path: 'service-packages',
    data: { catalog: 'service' },
    loadComponent: () =>
      import('./billing-catalog/billing-catalog.component').then((m) => m.BillingCatalogComponent),
  },
  {
    path: 'boost-packages',
    pathMatch: 'full',
    redirectTo: ({ queryParams, fragment }) =>
      inject(Router).createUrlTree(['/admin/service-packages'], {
        queryParams: { ...queryParams, tab: 'boost' },
        fragment: fragment ?? undefined,
      }),
  },
  {
    path: 'subscription-orders',
    loadComponent: () =>
      import('./billing-operations/billing-operations.component').then(
        (m) => m.BillingOperationsComponent,
      ),
  },
  {
    path: 'payments',
    pathMatch: 'full',
    loadComponent: () =>
      import('./payment-management/payment-management.component').then(
        (m) => m.PaymentManagementComponent,
      ),
  },
  {
    path: 'payment-review',
    pathMatch: 'full',
    redirectTo: () =>
      inject(Router).createUrlTree(['/admin/payments'], { queryParams: { tab: 'review' } }),
  },
  {
    path: 'payments/:paymentId',
    loadComponent: () =>
      import('../landlord/payment/pages/payment-result-page/payment-result-page.component').then(
        (m) => m.PaymentResultPageComponent,
      ),
  },
  {
    path: 'listings',
    data: { admin: true },
    loadComponent: () =>
      import('../landlord/listing/pages/listing-page/listing-page.component').then(
        (m) => m.ListingPageComponent,
      ),
  },
  {
    path: 'listings/:id',
    title: 'Chi tiết tin đăng | Trọ Tốt',
    loadComponent: () =>
      import('./listing-detail/admin-listing-detail-page.component').then(
        (m) => m.AdminListingDetailPageComponent,
      ),
  },
  {
    path: 'wards',
    loadComponent: () =>
      import('./ward-management/ward-management.component').then((m) => m.WardManagementComponent),
  },
  {
    path: 'users',
    loadComponent: () =>
      import('./user-management/user-management.component').then((m) => m.UserManagementComponent),
  },
  {
    path: 'users/:id',
    title: 'Chi tiết người dùng | Trọ Tốt',
    loadComponent: () =>
      import('./user-management/user-detail-page.component').then((m) => m.UserDetailPageComponent),
  },
  { path: 'rooms', redirectTo: 'listings', pathMatch: 'full' },
  {
    path: 'room-types',
    loadComponent: () =>
      import('./room-type-management/room-type-management.component').then(
        (m) => m.RoomTypeManagementComponent,
      ),
  },
  {
    path: 'amenities',
    loadComponent: () =>
      import('./amenity-management/amenity-management.component').then(
        (m) => m.AmenityManagementComponent,
      ),
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
];
