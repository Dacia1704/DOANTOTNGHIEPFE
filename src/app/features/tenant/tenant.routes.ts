import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes } from '@angular/router';
import { roleGuard } from '@guards/role.guard';
import { RoleCode } from '@model/auth/auth.model';
import { AuthService } from '@services/auth/auth.service';

const profileRedirect: RedirectFunction = ({ queryParams, fragment }) =>
  inject(Router).createUrlTree(['/trang-ca-nhan'], {
    queryParams,
    fragment: fragment ?? undefined,
  });

export const TENANT_ROUTES: Routes = [
  {
    path: 'tim-phong',
    title: 'Tìm phòng với bộ lọc chi tiết | Trọ Tốt',
    loadComponent: () =>
      import('./room-search/room-search.component').then((m) => m.RoomSearchComponent),
  },
  {
    path: 'phong-da-luu',
    title: 'Tin đã lưu | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT, RoleCode.LANDLORD, RoleCode.ADMIN])],
    loadComponent: () =>
      import('./saved-listings/saved-listings-page.component').then(
        (m) => m.SavedListingsPageComponent,
      ),
  },
  {
    path: 'chu-tro/:id',
    title: 'Hồ sơ chủ trọ | Trọ Tốt',
    loadComponent: () =>
      import('./landlord-profile/landlord-profile-page.component').then(
        (m) => m.LandlordProfilePageComponent,
      ),
  },
  {
    path: 'community',
    title: 'Cộng đồng | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/community/community-feed.component').then(
        (m) => m.CommunityFeedComponent,
      ),
  },
  {
    path: 'community/create',
    title: 'Viết bài | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT, RoleCode.LANDLORD, RoleCode.ADMIN])],
    loadComponent: () =>
      import('@shared/pages/community/post-composer.component').then(
        (m) => m.PostComposerComponent,
      ),
  },
  {
    path: 'community/posts/:id',
    title: 'Bài viết cộng đồng | Trọ Tốt',
    loadComponent: () =>
      import('@shared/pages/community/post-detail.component').then((m) => m.PostDetailComponent),
  },
  {
    path: 'danh-gia-cua-toi',
    title: 'Đánh giá của tôi | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT])],
    loadComponent: () =>
      import('@shared/pages/review/review-page.component').then((m) => m.ReviewPageComponent),
  },
  {
    path: 'bao-cao-cua-toi',
    title: 'Báo cáo của tôi | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT])],
    loadComponent: () =>
      import('@shared/pages/report/report-list-page.component').then(
        (m) => m.ReportListPageComponent,
      ),
  },
  {
    path: 'bao-cao-cua-toi/:id',
    title: 'Chi tiết báo cáo | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT])],
    loadComponent: () =>
      import('@shared/pages/report/report-detail-page.component').then(
        (m) => m.ReportDetailPageComponent,
      ),
  },
  {
    path: 'cam-nang',
    title: 'Cẩm nang thuê / cho thuê trọ | Trọ Tốt',
    loadComponent: () =>
      import('./rental-guide/rental-guide-page.component').then((m) => m.RentalGuidePageComponent),
  },
  {
    path: 'yeu-cau-thue',
    canActivate: [roleGuard([RoleCode.TENANT])],
    loadComponent: () =>
      import('@shared/pages/rental/rental-list-page.component').then(
        (m) => m.RentalListPageComponent,
      ),
  },
  {
    path: 'hop-dong/:id',
    canActivate: [roleGuard([RoleCode.TENANT, RoleCode.LANDLORD, RoleCode.ADMIN])],
    loadComponent: () =>
      import('@shared/pages/rental/agreement-page.component').then((m) => m.AgreementPageComponent),
  },
  {
    path: 'tro/:id/dat-phong/:roomId',
    title: 'Gửi yêu cầu thuê phòng | Trọ Tốt',
    canActivate: [roleGuard([RoleCode.TENANT])],
    loadComponent: () =>
      import('./listing/pages/booking-page/booking-page.component').then(
        (m) => m.BookingPageComponent,
      ),
  },
  {
    path: 'tro/:id',
    loadComponent: () =>
      import('@features/tenant/listing/pages/listing-detail-page/listing-detail-page.component').then(
        (m) => m.ListingDetailPageComponent,
      ),
  },
  {
    path: 'tin-nhan',
    canActivate: [
      (route, state) => {
        const auth = inject(AuthService);
        const router = inject(Router);
        if (!auth.isLoggedIn()) {
          return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
        }
        if (auth.hasAnyRole([RoleCode.ADMIN])) {
          return router.createUrlTree(['/admin/messages'], {
            queryParams: route.queryParams,
            fragment: route.fragment ?? undefined,
          });
        }
        return auth.hasAnyRole([RoleCode.TENANT, RoleCode.LANDLORD])
          ? true
          : router.createUrlTree([auth.homeUrl()]);
      },
    ],
    loadComponent: () =>
      import('@shared/pages/chat/chat-page.component').then((m) => m.ChatPageComponent),
  },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('@features/tenant/landing/pages/landing-page/landing-page.component').then(
        (m) => m.LandingPageComponent,
      ),
  },
  {
    path: 'trang-ca-nhan',
    canActivate: [roleGuard([RoleCode.TENANT, RoleCode.LANDLORD, RoleCode.ADMIN])],
    loadComponent: () =>
      import('@shared/pages/profile/pages/profile-page/profile-page.component').then(
        (m) => m.ProfilePageComponent,
      ),
  },
  {
    path: 'quan-ly-loai-phong',
    redirectTo: '/admin/room-types',
    pathMatch: 'full',
  },
  {
    path: 'loai-phong',
    redirectTo: '/admin/room-types',
    pathMatch: 'full',
  },
  {
    path: 'quan-ly-tien-ich',
    redirectTo: '/admin/amenities',
    pathMatch: 'full',
  },
  {
    path: 'tien-ich',
    redirectTo: '/admin/amenities',
    pathMatch: 'full',
  },
  {
    path: 'cai-dat',
    redirectTo: profileRedirect,
    pathMatch: 'full',
  },
  // Compatibility aliases share the same profile page and access rules for every role.
  { path: 'landlord/profile', redirectTo: profileRedirect, pathMatch: 'full' },
  { path: 'admin/profile', redirectTo: profileRedirect, pathMatch: 'full' },
];
