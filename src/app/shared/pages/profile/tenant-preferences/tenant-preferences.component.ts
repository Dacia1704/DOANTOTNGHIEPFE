import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatSnackBar } from '@angular/material/snack-bar';
import {
  finalize,
  forkJoin,
  switchMap,
  catchError,
  of,
} from 'rxjs';
import {
  TenantPreferencesService,
  TenantPreferences,
} from '@services/identity/tenant-preferences.service';
import { AddressService } from '@services/address/address.service';
import { AmenityService } from '@services/room/amenity.service';
import { RoomTypeService } from '@services/room/room-type.service';
import { Province } from '@model/address/province.model';
import { Ward } from '@model/address/ward.model';
import { Amenity } from '@model/amenity/amenity.model';
import { RoomType } from '@model/room-type/room-type.model';
import { Coordinates, MapPlace } from '@model/maps/maps.model';
import { MapCanvasComponent } from '@shared/components/map-canvas/map-canvas.component';
import { MapPlaceSearchComponent } from '@shared/components/map-place-search/map-place-search.component';

export type WardSortMode = 'nearest' | 'name' | 'selected';

@Component({
  selector: 'app-tenant-preferences',
  imports: [ReactiveFormsModule, DecimalPipe, MapCanvasComponent, MapPlaceSearchComponent],
  templateUrl: './tenant-preferences.component.html',
  styleUrl: './tenant-preferences.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TenantPreferencesComponent {
  private readonly api = inject(TenantPreferencesService);
  private readonly address = inject(AddressService);
  private readonly amenitiesApi = inject(AmenityService);
  private readonly typesApi = inject(RoomTypeService);
  private readonly destroy = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(MatSnackBar);
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly loadError = signal('');
  readonly wardError = signal('');
  readonly saved = signal(false);
  readonly provinces = signal<Province[]>([]);
  readonly wards = signal<Ward[]>([]);
  readonly amenities = signal<Amenity[]>([]);
  readonly types = signal<RoomType[]>([]);
  readonly provinceDropdownOpen = signal(false);
  readonly wardSortDropdownOpen = signal(false);
  readonly provinceQuery = signal('');
  readonly wardQuery = signal('');
  readonly wardSort = signal<WardSortMode>('nearest');
  readonly wardSortLabel = computed(() => {
    switch (this.effectiveWardSort()) {
      case 'nearest':
        return 'Gần điểm đã chọn nhất';
      case 'selected':
        return 'Đã chọn trước';
      default:
        return 'Tên A → Z';
    }
  });
  readonly selectedProvinceId = signal<string | null>(null);
  readonly selectedWardIds = signal<string[]>([]);
  readonly selectedProvinceLabel = computed(() => {
    const id = this.selectedProvinceId();
    if (!id) return 'Không giới hạn';
    return this.provinces().find((p) => p.id === id)?.name || 'Không giới hạn';
  });
  readonly filteredProvinces = computed(() => {
    const q = this.normalizeSearch(this.provinceQuery());
    const list = this.provinces();
    return q ? list.filter((p) => this.normalizeSearch(p.name).includes(q)) : list;
  });
  readonly point = signal<Coordinates | null>(null);
  readonly effectiveWardSort = computed<WardSortMode>(() => {
    const mode = this.wardSort();
    if (mode === 'nearest' && !this.point()) return 'name';
    return mode;
  });
  readonly filteredWards = computed(() => {
    const q = this.normalizeSearch(this.wardQuery());
    const anchor = this.point();
    const selectedSet = new Set(this.selectedWardIds());
    const mode = this.effectiveWardSort();

    const mapped = this.wards()
      .filter((w) => !q || this.normalizeSearch(w.name).includes(q))
      .map((ward) => ({
        ward,
        distanceKm:
          anchor && ward.centroidLat != null && ward.centroidLng != null
            ? this.haversineKm(
                anchor.latitude,
                anchor.longitude,
                Number(ward.centroidLat),
                Number(ward.centroidLng),
              )
            : null,
      }));

    mapped.sort((a, b) => {
      if (mode === 'selected') {
        const aSel = selectedSet.has(a.ward.id) ? 0 : 1;
        const bSel = selectedSet.has(b.ward.id) ? 0 : 1;
        if (aSel !== bSel) return aSel - bSel;
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        return a.ward.name.localeCompare(b.ward.name, 'vi');
      }
      if (mode === 'nearest' && anchor) {
        if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm != null) return -1;
        if (b.distanceKm != null) return 1;
      }
      return a.ward.name.localeCompare(b.ward.name, 'vi');
    });

    return mapped;
  });
  readonly pins = computed(() =>
    this.point() ? [{ ...this.point()!, id: 'location', title: 'Địa điểm muốn ở gần' }] : [],
  );
  readonly form = this.fb.group(
    {
      tenantType: this.fb.control<string | null>(null),
      occupants: this.fb.control<number | null>(1, [
        Validators.min(1),
        Validators.max(50),
        Validators.pattern(/^\d+$/),
      ]),
      moveInDate: this.fb.control<string | null>(null),
      desiredProvinceId: this.fb.control<string | null>(null),
      wardIds: this.fb.nonNullable.control<string[]>([], Validators.maxLength(5)),
      desiredRoomTypeId: this.fb.control<string | null>(null),
      priceMin: this.fb.control<number | null>(null, [
        Validators.min(0),
        Validators.max(9999999999.99),
      ]),
      priceMax: this.fb.control<number | null>(null, [
        Validators.min(0),
        Validators.max(9999999999.99),
      ]),
      areaMin: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(999999.99)]),
      areaMax: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(999999.99)]),
      anchorLabel: this.fb.control<string | null>(null, Validators.maxLength(255)),
      anchorLatitude: this.fb.control<number | null>(null, [
        Validators.min(-90),
        Validators.max(90),
      ]),
      anchorLongitude: this.fb.control<number | null>(null, [
        Validators.min(-180),
        Validators.max(180),
      ]),
      maxDistanceKm: this.fb.control<number | null>(3.5, [
        Validators.min(0.1),
        Validators.max(100),
      ]),
      priceTolerancePct: this.fb.nonNullable.control(20, [
        Validators.min(0),
        Validators.max(50),
        Validators.pattern(/^\d+$/),
      ]),
      topPriority: this.fb.control<string | null>('PRICE'),
      note: this.fb.control<string | null>(null, Validators.maxLength(500)),
      allowPersonalization: this.fb.nonNullable.control(true),
      amenityIds: this.fb.nonNullable.control<string[]>([]),
      requiredAmenityIds: this.fb.nonNullable.control<string[]>([]),
    },
    {
      validators: (control) => {
        const v = control.value;
        if (v.priceMin != null && v.priceMax != null && v.priceMin > v.priceMax)
          return { priceRange: true };
        if (v.areaMin != null && v.areaMax != null && v.areaMin > v.areaMax)
          return { areaRange: true };
        if ((v.anchorLatitude == null) !== (v.anchorLongitude == null))
          return { coordinates: true };
        return null;
      },
    },
  );

  constructor() {
    this.form.controls.desiredProvinceId.valueChanges
      .pipe(
        switchMap((id) => {
          this.selectedProvinceId.set(id);
          this.wardQuery.set('');
          this.selectedWardIds.set([]);
          this.form.controls.wardIds.setValue([]);
          this.wards.set([]);
          this.wardError.set('');
          return id
            ? this.address.getAllWards(id).pipe(
                catchError(() => {
                  this.wardError.set(
                    'Không tải được phường/xã. Hãy chọn lại tỉnh/thành để thử lại.',
                  );
                  return of([]);
                }),
              )
            : of([]);
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe((wards) => this.wards.set(wards));
    this.load();
  }
  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({
      profile: this.api.get(),
      provinces: this.address.getProvinces(),
      amenities: this.amenitiesApi.getAllAmenities(),
      types: this.typesApi.getAllRoomTypes(),
    })
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.provinces.set(data.provinces);
          this.amenities.set(data.amenities);
          this.types.set(data.types);
          if (data.profile) this.apply(data.profile);
        },
        error: () => this.loadError.set('Không tải được hồ sơ tìm trọ. Vui lòng thử lại.'),
      });
  }
  mapPosition(point: Coordinates): void {
    if (this.busy()) return;
    this.form.patchValue({
      anchorLabel: null,
      anchorLatitude: point.latitude,
      anchorLongitude: point.longitude,
    });
    this.point.set(point);
    this.wardSort.set('nearest');
    this.selectClosestProvince(point);
    this.changed();
  }
  searchedPlace(place: MapPlace): void {
    this.mapPosition(place);
    this.form.controls.anchorLabel.setValue(place.name || place.address);
  }
  clearPlace(): void {
    this.form.patchValue({
      anchorLabel: null,
      anchorLatitude: null,
      anchorLongitude: null,
    });
    this.point.set(null);
    if (this.wardSort() === 'nearest') {
      this.wardSort.set('name');
    }
    this.changed();
  }

  setWardSort(mode: WardSortMode): void {
    this.wardSortDropdownOpen.set(false);
    if (mode === 'nearest' && !this.point()) return;
    this.wardSort.set(mode);
  }

  formatDistance(km: number | null): string {
    if (km == null) return '';
    return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
  }

  private selectClosestProvince(point: Coordinates): void {
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const p of this.provinces()) {
      if (p.centroidLat == null || p.centroidLng == null) continue;
      const dist = this.haversineKm(
        point.latitude,
        point.longitude,
        Number(p.centroidLat),
        Number(p.centroidLng),
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestId = p.id;
      }
    }
    if (bestId && this.form.controls.desiredProvinceId.value !== bestId) {
      this.form.controls.desiredProvinceId.setValue(bestId);
    }
  }

  private haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.provinceDropdownOpen()) {
      const provinceEl = this.host.nativeElement.querySelector('.province-select');
      if (provinceEl && !provinceEl.contains(target)) {
        this.provinceDropdownOpen.set(false);
      }
    }
    if (this.wardSortDropdownOpen()) {
      const sortEl = this.host.nativeElement.querySelector('.ward-sort-select');
      if (sortEl && !sortEl.contains(target)) {
        this.wardSortDropdownOpen.set(false);
      }
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.provinceDropdownOpen.set(false);
    this.wardSortDropdownOpen.set(false);
  }

  toggleProvinceDropdown(): void {
    if (this.busy()) return;
    const next = !this.provinceDropdownOpen();
    this.provinceDropdownOpen.set(next);
    if (next) {
      this.wardSortDropdownOpen.set(false);
      this.provinceQuery.set('');
    }
  }

  toggleWardSortDropdown(): void {
    if (this.busy()) return;
    const next = !this.wardSortDropdownOpen();
    this.wardSortDropdownOpen.set(next);
    if (next) this.provinceDropdownOpen.set(false);
  }

  selectProvince(id: string | null): void {
    if (this.busy()) return;
    this.provinceDropdownOpen.set(false);
    this.provinceQuery.set('');
    if (this.form.controls.desiredProvinceId.value !== id) {
      this.form.controls.desiredProvinceId.setValue(id);
      this.changed();
    }
  }

  private normalizeSearch(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  toggleWard(id: string): void {
    const control = this.form.controls.wardIds;
    const ids = control.value;
    if (!ids.includes(id) && ids.length >= 5) {
      this.toast.open('Chọn tối đa 5 phường/xã.', 'Đóng', { duration: 3000 });
      return;
    }
    const next = ids.includes(id) ? ids.filter((v) => v !== id) : [...ids, id];
    control.setValue(next);
    this.selectedWardIds.set(next);
    this.changed();
  }
  toggleAmenity(id: string): void {
    const control = this.form.controls.amenityIds;
    const selected = control.value.includes(id);
    control.setValue(selected ? control.value.filter((v) => v !== id) : [...control.value, id]);
    if (selected)
      this.form.controls.requiredAmenityIds.setValue(
        this.form.controls.requiredAmenityIds.value.filter((v) => v !== id),
      );
    this.changed();
  }
  toggleRequired(id: string): void {
    const control = this.form.controls.requiredAmenityIds;
    control.setValue(
      control.value.includes(id) ? control.value.filter((v) => v !== id) : [...control.value, id],
    );
    this.changed();
  }
  budget(min: number, max: number | null): void {
    this.form.patchValue({ priceMin: min, priceMax: max });
    this.changed();
  }
  changed(): void {
    this.form.markAsDirty();
    this.saved.set(false);
  }
  save(): void {
    if (this.busy() || this.loading() || this.loadError()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.busy.set(true);
    this.saved.set(false);
    const value = this.form.getRawValue();
    for (const key of [
      'tenantType',
      'moveInDate',
      'desiredProvinceId',
      'desiredRoomTypeId',
      'topPriority',
    ] as const)
      if (value[key] === '') value[key] = null;
    this.api
      .save(value)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (profile) => {
          this.apply(profile);
          this.saved.set(true);
          this.toast.open('Đã lưu hồ sơ tìm trọ.', 'Đóng', { duration: 3500 });
        },
        error: (err) =>
          this.toast.open(err.error?.message || 'Không lưu được hồ sơ. Vui lòng thử lại.', 'Đóng', {
            duration: 5000,
          }),
      });
  }
  private apply(profile: TenantPreferences): void {
    this.form.reset(profile, { emitEvent: false });
    this.selectedProvinceId.set(profile.desiredProvinceId ?? null);
    this.selectedWardIds.set(profile.wardIds ?? []);
    this.wardQuery.set('');
    const hasPoint = profile.anchorLatitude != null && profile.anchorLongitude != null;
    this.wardSort.set(hasPoint ? 'nearest' : 'name');
    this.point.set(
      profile.anchorLatitude != null && profile.anchorLongitude != null
        ? {
            latitude: Number(profile.anchorLatitude),
            longitude: Number(profile.anchorLongitude),
          }
        : null,
    );
    this.wardError.set('');
    if (profile.desiredProvinceId)
      this.address
        .getAllWards(profile.desiredProvinceId)
        .pipe(takeUntilDestroyed(this.destroy))
        .subscribe({
          next: (wards) => this.wards.set(wards),
          error: () =>
            this.wardError.set('Không tải được phường/xã. Hãy chọn lại tỉnh/thành để thử lại.'),
        });
    else this.wards.set([]);
  }
}
