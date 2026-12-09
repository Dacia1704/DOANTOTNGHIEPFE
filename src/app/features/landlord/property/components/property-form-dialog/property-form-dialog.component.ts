import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import {
  catchError,
  finalize,
  forkJoin,
  from,
  map,
  merge,
  mergeMap,
  of,
  switchMap,
  tap,
  toArray,
} from 'rxjs';
import { PropertyService } from '@services/property/property.service';
import { PropertyTypeService } from '@services/property/property-type.service';
import { RoomTypeService } from '@services/room/room-type.service';
import { RoomService } from '@services/room/room.service';
import { AmenityService } from '@services/room/amenity.service';
import { AddressService } from '@services/address/address.service';
import { Property } from '@model/property/property.model';
import {
  PropertyRentalMode,
  CreateFloorRequest,
} from '@model/property/request/create-property-request';
import { PropertyType } from '@model/property-type/property-type.model';
import { RoomType } from '@model/room-type/room-type.model';
import { Amenity } from '@model/amenity/amenity.model';
import { Province } from '@model/address/province.model';
import { Ward } from '@model/address/ward.model';
import { TextUtils } from '@shared/utils/text-utils';
import { RoomUtils } from '@shared/utils/room-utils';
import { createPropertyUnitForm, PropertyUnitForm } from '../../models/property-unit-form';
import {
  PropertyPhotoDraft,
  PropertyPhotoPickerComponent,
  revokeRemovedPhotoPreviews,
} from '../property-photo-picker/property-photo-picker.component';
import { PropertyUnitEditorComponent } from '../property-unit-editor/property-unit-editor.component';
import { LocationPickerComponent } from '@shared/components/location-picker/location-picker.component';
import { LocationUtils } from '@shared/utils/location-utils';
import { Coordinates, MapPlace } from '@model/maps/maps.model';

interface PhotoUpload {
  roomNumber: string | null;
  files: File[];
  error?: string;
  canRetry: boolean;
}

@Component({
  selector: 'app-property-form-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    PropertyUnitEditorComponent,
    PropertyPhotoPickerComponent,
    LocationPickerComponent,
  ],
  templateUrl: './property-form-dialog.component.html',
  styleUrl: './property-form-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyFormDialogComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(PropertyService);
  private readonly roomService = inject(RoomService);
  private readonly propertyTypesService = inject(PropertyTypeService);
  private readonly roomTypesService = inject(RoomTypeService);
  private readonly amenitiesService = inject(AmenityService);
  private readonly address = inject(AddressService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ref = inject(MatDialogRef<PropertyFormDialogComponent, Property>);
  readonly step = signal(0);
  readonly busy = signal(false);
  readonly createdProperty = signal<Property | null>(null);
  readonly unitPhotos = signal(new Map<PropertyUnitForm, PropertyPhotoDraft[]>());
  readonly housePhotos = signal<PropertyPhotoDraft[]>([]);
  readonly pendingUploads = signal<PhotoUpload[]>([]);
  readonly totalPhotoUploads = signal(0);
  readonly canRetryPhotos = computed(() => this.pendingUploads().some((item) => item.canRetry));
  readonly loading = signal(true);
  readonly error = signal('');
  readonly wardError = signal('');
  readonly wardsLoading = signal(false);
  readonly propertyTypes = signal<PropertyType[]>([]);
  readonly roomTypes = signal<RoomType[]>([]);
  readonly amenities = signal<Amenity[]>([]);
  readonly provinces = signal<Province[]>([]);
  readonly wards = signal<Ward[]>([]);
  readonly pinCleared = signal(false);
  readonly money = TextUtils.toVnd;
  readonly fee = RoomUtils.formatFee;
  readonly info = this.fb.nonNullable.group(
    {
      name: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/\S/)]],
      propertyTypeId: ['', Validators.required],
      rentalMode: ['BY_ROOM' as PropertyRentalMode, Validators.required],
      totalFloors: this.fb.control<number | null>(null, [
        Validators.min(0),
        Validators.pattern(/^\d+$/),
      ]),
      provinceId: ['', Validators.required],
      wardId: ['', Validators.required],
      addressLine: ['', [Validators.required, Validators.maxLength(255), Validators.pattern(/\S/)]],
      latitude: this.fb.control<number | null>(null, [Validators.min(-90), Validators.max(90)]),
      longitude: this.fb.control<number | null>(null, [Validators.min(-180), Validators.max(180)]),
      amenityIds: this.fb.nonNullable.control<string[]>([]),
    },
    { validators: LocationUtils.coordinatePair },
  );
  readonly defaults = this.fb.group({
    roomTypeId: this.fb.nonNullable.control('', Validators.required),
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    areaM2: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.01)]),
    maxOccupants: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.pattern(/^\d+$/),
    ]),
    electricityPrice: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0),
    ]),
    waterPrice: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    serviceFee: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
    defaultDeposit: this.fb.control<number | null>(null, [Validators.required, Validators.min(0)]),
  });
  readonly units = this.fb.array([createPropertyUnitForm(this.fb)]);

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      for (const photos of this.unitPhotos().values()) {
        revokeRemovedPhotoPreviews(photos);
      }
      revokeRemovedPhotoPreviews(this.housePhotos());
    });
    merge(
      this.info.controls.provinceId.valueChanges,
      this.info.controls.wardId.valueChanges,
      this.info.controls.addressLine.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (
          this.info.controls.latitude.value != null ||
          this.info.controls.longitude.value != null
        ) {
          this.setLocation(null);
          this.pinCleared.set(true);
        }
      });
    this.loadCatalogs();
    this.info.controls.provinceId.valueChanges
      .pipe(
        switchMap((id) => {
          this.info.controls.wardId.setValue('');
          this.wards.set([]);
          this.wardError.set('');
          if (!id) return of([] as Ward[]);
          this.wardsLoading.set(true);
          return this.address.getAllWards(id).pipe(
            catchError(() => {
              this.wardError.set('Không tải được phường/xã. Hãy chọn lại tỉnh để thử lại.');
              return of([] as Ward[]);
            }),
            finalize(() => this.wardsLoading.set(false)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((wards) => this.wards.set(wards));
  }
  setLocation(point: Coordinates | null): void {
    this.info.patchValue({
      latitude: point?.latitude ?? null,
      longitude: point?.longitude ?? null,
    });
    if (point) this.pinCleared.set(false);
  }

  usePlaceAddress(place: MapPlace): void {
    if (place.addressLine?.trim())
      this.info.controls.addressLine.setValue(place.addressLine.trim());
  }

  loadCatalogs(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      propertyTypes: this.propertyTypesService.getAll(),
      roomTypes: this.roomTypesService.getAllRoomTypes(),
      amenities: this.amenitiesService.getAllAmenities(),
      provinces: this.address.getProvinces(),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          this.propertyTypes.set(
            data.propertyTypes.filter((type) => type.id !== '00000000-0000-0000-0000-000000000011'),
          );
          this.roomTypes.set(data.roomTypes);
          this.amenities.set(data.amenities);
          this.provinces.set(data.provinces);
        },
        error: (err) =>
          this.error.set(
            err.error?.message || 'Không tải được danh mục và địa chỉ. Vui lòng thử lại.',
          ),
      });
  }
  toggleAmenity(id: string): void {
    const control = this.info.controls.amenityIds;
    control.setValue(
      control.value.includes(id)
        ? control.value.filter((value) => value !== id)
        : [...control.value, id],
    );
  }
  addUnit(): void {
    if (this.info.controls.rentalMode.value === 'BY_ROOM')
      this.units.push(createPropertyUnitForm(this.fb));
  }
  removeUnit(index: number): void {
    if (this.units.length <= 1) return;
    this.setUnitPhotos(this.units.at(index), []);
    this.units.removeAt(index);
  }

  setUnitPhotos(unit: PropertyUnitForm, photos: PropertyPhotoDraft[]): void {
    this.unitPhotos.update((current) => {
      revokeRemovedPhotoPreviews(current.get(unit) ?? [], photos);
      const updated = new Map(current);
      if (photos.length) updated.set(unit, photos);
      else updated.delete(unit);
      return updated;
    });
  }

  setHousePhotos(photos: PropertyPhotoDraft[]): void {
    revokeRemovedPhotoPreviews(this.housePhotos(), photos);
    this.housePhotos.set(photos);
  }

  close(): void {
    if (!this.busy()) this.ref.close(this.createdProperty() ?? undefined);
  }
  next(): void {
    this.error.set('');
    if (this.step() === 0) {
      this.info.markAllAsTouched();
      if (this.info.invalid || this.wardsLoading() || this.wardError()) {
        this.error.set('Kiểm tra thông tin cơ sở và địa chỉ trước khi tiếp tục.');
        return;
      }
    } else if (!this.validateUnits()) return;
    this.step.update((step) => Math.min(2, step + 1));
  }
  private validateUnits(): boolean {
    this.defaults.markAllAsTouched();
    if (this.defaults.invalid) {
      this.error.set(
        'Điền đầy đủ giá thuê, thông số, giá điện, giá nước, phí dịch vụ và tiền cọc.',
      );
      return false;
    }
    if (this.isWhole()) return true;

    this.units.markAllAsTouched();
    if (this.units.invalid) {
      this.error.set('Kiểm tra mã phòng, tầng và các thông số đã chỉnh riêng của từng phòng.');
      return false;
    }
    const numbers = this.units.controls.map((unit) =>
      unit.controls.roomNumber.value.trim().toLocaleLowerCase('vi'),
    );
    if (new Set(numbers).size !== numbers.length) {
      this.error.set('Số phòng bị trùng trong cùng cơ sở. Vui lòng sửa trước khi tiếp tục.');
      return false;
    }
    return true;
  }
  isWhole(): boolean {
    return this.info.controls.rentalMode.value === 'WHOLE';
  }
  amenityNames(ids: string[]): string {
    return (
      this.amenities()
        .filter((a) => ids.includes(a.id))
        .map((a) => a.name)
        .join(', ') || 'Chưa chọn'
    );
  }
  addressLabel(): string {
    return [
      this.info.controls.addressLine.value,
      this.wards().find((w) => w.id === this.info.controls.wardId.value)?.name,
      this.provinces().find((p) => p.id === this.info.controls.provinceId.value)?.name,
    ]
      .filter(Boolean)
      .join(', ');
  }
  roomTypeName(id: string | null | undefined): string {
    return this.roomTypes().find((type) => type.id === id)?.name ?? 'Chưa chọn';
  }
  submit(): void {
    if (this.busy() || this.loading()) return;
    this.error.set('');
    const created = this.createdProperty();
    if (created) {
      this.save(of(created));
      return;
    }
    if (this.info.invalid) {
      this.step.set(0);
      this.info.markAllAsTouched();
      return;
    }
    if (!this.validateUnits()) {
      this.step.set(1);
      return;
    }
    const floors = new Map<number | null, CreateFloorRequest>();
    const uploads: PhotoUpload[] = [];
    for (const unit of this.isWhole() ? [] : this.units.controls) {
      const { floorNumber, ...values } = unit.getRawValue();
      const roomNumber = values.roomNumber.trim();
      const floor = floors.get(floorNumber) ?? { floorNumber, rooms: [] };
      floor.rooms.push({ ...values, roomNumber });
      floors.set(floorNumber, floor);
      const photos = this.unitPhotos().get(unit);
      if (photos?.length) {
        uploads.push({ roomNumber, files: photos.map((photo) => photo.file), canRetry: true });
      }
    }
    if (this.isWhole()) {
      floors.set(null, { floorNumber: null, rooms: [{ roomNumber: 'WHOLE', amenityIds: [] }] });
      if (this.housePhotos().length) {
        uploads.push({
          roomNumber: null,
          files: this.housePhotos().map((photo) => photo.file),
          canRetry: true,
        });
      }
    }
    const info = this.info.getRawValue();
    this.pendingUploads.set(uploads);
    this.totalPhotoUploads.set(uploads.length);
    this.save(
      this.service.create({
        ...info,
        name: info.name.trim(),
        addressLine: info.addressLine.trim(),
        defaultRoom: this.defaults.getRawValue(),
        floors: [...floors.values()],
      }),
    );
  }

  private save(propertyRequest: ReturnType<PropertyService['create']>): void {
    this.busy.set(true);
    this.ref.disableClose = true;
    propertyRequest
      .pipe(
        switchMap((property) => {
          this.createdProperty.set(property);
          return this.uploadPhotos(property);
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = this.createdProperty() !== null;
        }),
      )
      .subscribe({
        next: (property) => {
          if (!this.pendingUploads().length) this.ref.close(property);
        },
        error: (err) =>
          this.error.set(
            err.error?.message ||
              'Chưa lưu được cơ sở. Thông tin bạn nhập vẫn được giữ lại để thử lại.',
          ),
      });
  }

  private uploadPhotos(property: Property) {
    const roomIds = new Map(property.rooms.map((room) => [room.roomNumber, room.id]));
    return from(this.pendingUploads().filter((item) => item.canRetry)).pipe(
      mergeMap((item) => {
        const roomId = item.roomNumber === null ? undefined : roomIds.get(item.roomNumber);
        if (item.roomNumber !== null && !roomId) {
          this.updateUpload(item, 'Không tìm thấy phòng trong dữ liệu vừa lưu.', false);
          return of(null);
        }
        const upload = roomId
          ? this.roomService.uploadImages(roomId, item.files)
          : this.service.uploadImages(property.id, item.files);
        return upload.pipe(
          tap(() => this.updateUpload(item)),
          catchError((error: unknown) => {
            const response = error instanceof HttpErrorResponse ? error : null;
            const message = response?.error?.message;
            if (response && typeof message === 'string' && message) {
              const canRetry =
                response.error.code === response.status &&
                [429, 502, 503].includes(response.status);
              this.updateUpload(item, message, canRetry);
            } else {
              this.updateUpload(
                item,
                'Chưa xác nhận được kết quả. Hãy kiểm tra ảnh trước khi tải lại.',
                false,
              );
            }
            return of(null);
          }),
        );
      }, 2),
      toArray(),
      map(() => property),
    );
  }

  private updateUpload(item: PhotoUpload, error?: string, canRetry = false): void {
    this.pendingUploads.update((uploads) =>
      error
        ? uploads.map((upload) => (upload === item ? { ...upload, error, canRetry } : upload))
        : uploads.filter((upload) => upload !== item),
    );
  }
}
