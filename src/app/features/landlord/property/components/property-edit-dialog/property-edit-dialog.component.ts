import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import {
  Observable,
  catchError,
  concatMap,
  finalize,
  forkJoin,
  from,
  map,
  of,
  switchMap,
  tap,
  throwError,
  toArray,
} from 'rxjs';
import { Property } from '@model/property/property.model';
import { PropertyType } from '@model/property-type/property-type.model';
import { RoomType } from '@model/room-type/room-type.model';
import {
  Room,
  RoomAmenity,
  RoomImage,
  RoomRentalStatus,
  ROOM_STATUS_LABELS,
} from '@model/room/room.model';
import { PropertyService } from '@services/property/property.service';
import { PropertyTypeService } from '@services/property/property-type.service';
import { AmenityService } from '@services/room/amenity.service';
import { RoomService } from '@services/room/room.service';
import { RoomTypeService } from '@services/room/room-type.service';
import { AmenityPickerComponent } from '@shared/components/amenity-picker/amenity-picker.component';
import { ImageUtils } from '@shared/utils/image-utils';
import {
  PropertyPhotoDraft,
  PropertyPhotoPickerComponent,
  revokeRemovedPhotoPreviews,
} from '../property-photo-picker/property-photo-picker.component';
import {
  PropertyLocationFieldsComponent,
  createPropertyLocationForm,
} from '../property-location-fields/property-location-fields.component';

type SavedPhoto = RoomImage & { key: string; roomId?: string };

@Component({
  selector: 'app-property-edit-dialog',
  imports: [
    MatDialogModule,
    ReactiveFormsModule,
    AmenityPickerComponent,
    PropertyPhotoPickerComponent,
    PropertyLocationFieldsComponent,
  ],
  templateUrl: './property-edit-dialog.component.html',
  styleUrl: './property-edit-dialog.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyEditDialogComponent implements OnInit {
  private readonly property = inject<Property>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<PropertyEditDialogComponent, Property>);
  private readonly properties = inject(PropertyService);
  private readonly types = inject(PropertyTypeService);
  private readonly rooms = inject(RoomService);
  private readonly roomTypesService = inject(RoomTypeService);
  private readonly amenityService = inject(AmenityService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(FormBuilder);
  private readonly locationFields = viewChild.required(PropertyLocationFieldsComponent);

  readonly loading = signal(true);
  readonly catalogError = signal('');
  readonly saving = signal(false);
  readonly saveError = signal('');
  readonly photos = signal<PropertyPhotoDraft[]>([]);
  readonly removedPhotos = signal(new Map<string, SavedPhoto>());
  readonly currentProperty = signal(this.property);
  readonly imageSrc = ImageUtils.toImageSrc;
  readonly propertyTypes = signal<PropertyType[]>([]);
  readonly roomTypes = signal<RoomType[]>([]);
  readonly amenities = signal<RoomAmenity[]>([]);
  readonly wholeHouse = this.property.rentalMode === 'WHOLE';
  readonly house = this.wholeHouse ? this.property.rooms[0] : undefined;
  readonly legacyHouseType = computed(
    () => this.house && !this.roomTypes().some((type) => type.id === this.house?.roomTypeId),
  );
  readonly rentalModeLabel = this.property.rentalModeLabel;
  readonly statusLabels = ROOM_STATUS_LABELS;
  readonly statuses = Object.values(RoomRentalStatus);
  readonly houseStatusLocked =
    this.house?.bookingAvailability === 'HELD' || this.house?.bookingAvailability === 'RENTED';
  readonly savedChanges = signal(false);
  readonly amenityOptions = computed(() => this.withAssignedAmenities(this.property.amenities));
  readonly houseAmenityOptions = computed(() =>
    this.withAssignedAmenities(this.house?.amenities ?? []),
  );
  readonly savedPhotos = computed<SavedPhoto[]>(() => {
    const property = this.currentProperty();
    const house = this.house && property.rooms.find((room) => room.id === this.house?.id);
    return [
      ...property.images.map((image) => ({ ...image, key: 'property:' + image.id })),
      ...(house?.images ?? []).map((image) => ({
        ...image,
        key: 'room:' + image.id,
        roomId: house?.id,
      })),
    ];
  });

  readonly form = this.fb.nonNullable.group({
    name: [
      this.property.storedName ?? this.property.name,
      [Validators.required, Validators.maxLength(100), Validators.pattern(/[^\s\p{White_Space}]/u)],
    ],
    propertyTypeId: [this.property.propertyTypeId, Validators.required],
    totalFloors: [
      this.property.totalFloors?.toString() ?? '',
      [Validators.pattern(/^\d+$/), Validators.max(2_147_483_647)],
    ],
    amenityIds: this.fb.nonNullable.control(this.property.amenities.map((amenity) => amenity.id)),
  });
  readonly location = createPropertyLocationForm(this.fb, this.property);
  readonly houseForm = this.fb.nonNullable.group({
    roomTypeId: [this.house?.roomTypeId ?? '', Validators.required],
    price: this.fb.control(this.house?.price ?? null, [Validators.required, Validators.min(0.01)]),
    areaM2: this.fb.control(this.house?.areaM2 ?? null, [
      Validators.required,
      Validators.min(0.01),
    ]),
    maxOccupants: this.fb.control(this.house?.maxOccupants ?? null, [
      Validators.required,
      Validators.min(1),
      Validators.max(2_147_483_647),
      Validators.pattern(/^\d+$/),
    ]),
    defaultDeposit: this.fb.control(this.house?.defaultDeposit ?? null, [
      Validators.required,
      Validators.min(0),
    ]),
    electricityPrice: this.fb.control(this.house?.electricityPrice ?? null, [
      Validators.required,
      Validators.min(0),
    ]),
    waterPrice: this.fb.control(this.house?.waterPrice ?? null, [
      Validators.required,
      Validators.min(0),
    ]),
    serviceFee: this.fb.control(this.house?.serviceFee ?? null, [
      Validators.required,
      Validators.min(0),
    ]),
    rentalStatus: this.fb.nonNullable.control(
      this.house?.rentalStatus ?? RoomRentalStatus.AVAILABLE,
    ),
    amenityIds: this.fb.nonNullable.control(
      this.house?.amenities.map((amenity) => amenity.id) ?? [],
    ),
  });

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => revokeRemovedPhotoPreviews(this.photos()));
    this.loadCatalogs();
  }

  loadCatalogs(): void {
    this.loading.set(true);
    this.catalogError.set('');
    forkJoin({
      types: this.types.getAll(),
      amenities: this.amenityService.getAllAmenities(),
      roomTypes: this.house ? this.roomTypesService.getAllRoomTypes() : of([]),
    })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: ({ types, amenities, roomTypes }) => {
          this.propertyTypes.set(
            types.filter(
              (type) =>
                type.id === this.property.propertyTypeId ||
                type.id !== '00000000-0000-0000-0000-000000000011',
            ),
          );
          this.amenities.set(amenities);
          this.roomTypes.set(roomTypes);
        },
        error: () => this.catalogError.set('Không tải được danh mục cho thuê và tiện ích.'),
      });
  }

  toggleAmenity(id: string, control = this.form.controls.amenityIds): void {
    control.setValue(
      control.value.includes(id)
        ? control.value.filter((value) => value !== id)
        : [...control.value, id],
    );
    control.markAsDirty();
  }

  setPhotos(photos: PropertyPhotoDraft[]): void {
    revokeRemovedPhotoPreviews(this.photos(), photos);
    this.photos.set(photos);
  }

  togglePhotoRemoval(photo: SavedPhoto): void {
    if (this.saving()) return;
    this.removedPhotos.update((current) => {
      const updated = new Map(current);
      if (updated.has(photo.key)) updated.delete(photo.key);
      else updated.set(photo.key, photo);
      return updated;
    });
  }

  close(): void {
    if (!this.saving()) this.ref.close(this.savedChanges() ? this.currentProperty() : undefined);
  }

  save(): void {
    if (this.saving() || this.loading() || this.catalogError()) return;

    this.saveError.set('');
    this.form.markAllAsTouched();
    const controls = this.form.controls;
    if (
      controls.propertyTypeId.valid &&
      !this.propertyTypes().some((type) => type.id === controls.propertyTypeId.value)
    ) {
      controls.propertyTypeId.setErrors({ unknownType: true });
    }
    this.validateAmenities(controls.amenityIds, this.amenityOptions());
    if (this.form.invalid) return;
    if (this.location.dirty && !this.locationFields().canSave()) {
      this.location.markAllAsTouched();
      this.saveError.set('Kiểm tra lại địa chỉ, tỉnh/thành phố và phường/xã trước khi lưu.');
      return;
    }
    if (this.house && this.houseForm.dirty) {
      this.houseForm.markAllAsTouched();
      this.validateAmenities(this.houseForm.controls.amenityIds, this.houseAmenityOptions());
      if (this.houseForm.invalid) {
        this.saveError.set('Kiểm tra loại căn, giá thuê, diện tích, số người và các khoản phí.');
        return;
      }
    }

    this.saving.set(true);
    this.ref.disableClose = true;
    this.saveGeneralInfo()
      .pipe(
        switchMap(() => this.saveLocation()),
        switchMap(() => this.saveHouse()),
        switchMap(() => this.savePhotoChanges()),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.saving.set(false);
          this.ref.disableClose = this.savedChanges();
        }),
      )
      .subscribe({
        next: (property) => this.ref.close(property),
        error: (error) =>
          this.saveError.set(
            error?.error?.message || 'Chưa lưu được tất cả thay đổi. Vui lòng thử lại.',
          ),
      });
  }

  private withAssignedAmenities(assigned: RoomAmenity[]): RoomAmenity[] {
    const available = this.amenities();
    return [
      ...available,
      ...assigned.filter((amenity) => !available.some((item) => item.id === amenity.id)),
    ];
  }

  private validateAmenities(control: FormControl<string[]>, options: RoomAmenity[]): void {
    const known = new Set(options.map(({ id }) => id));
    control.setErrors(
      control.value.some((id) => !id.trim() || !known.has(id)) ? { unknownAmenity: true } : null,
    );
  }

  private saveGeneralInfo(): Observable<Property | undefined> {
    if (!this.form.dirty) return of(undefined);
    const { name, propertyTypeId, totalFloors, amenityIds } = this.form.getRawValue();
    return this.properties
      .update(this.property.id, {
        name: name.trim(),
        propertyTypeId,
        totalFloors: totalFloors === '' ? null : Number(totalFloors),
        amenityIds,
      })
      .pipe(
        tap((property) => {
          this.currentProperty.set(property);
          this.savedChanges.set(true);
          this.form.markAsPristine();
        }),
      );
  }

  private saveLocation(): Observable<Property | undefined> {
    if (!this.location.dirty) return of(undefined);
    const location = this.location.getRawValue();
    return this.properties
      .updateLocation(this.property.id, {
        ...location,
        addressLine: location.addressLine.trim(),
      })
      .pipe(
        tap((property) => {
          this.currentProperty.set(property);
          this.savedChanges.set(true);
          this.location.markAsPristine();
        }),
      );
  }

  private saveHouse(): Observable<Room | undefined> {
    const house = this.house;
    if (!house || !this.houseForm.dirty) return of(undefined);
    const form = this.houseForm.getRawValue();
    return this.rooms
      .updateRoom(house.id, {
        roomTypeId: form.roomTypeId,
        price: form.price!,
        areaM2: form.areaM2!,
        maxOccupants: form.maxOccupants!,
        defaultDeposit: form.defaultDeposit!,
        electricityPrice: form.electricityPrice!,
        waterPrice: form.waterPrice!,
        serviceFee: form.serviceFee!,
        rentalStatus: form.rentalStatus,
        amenityIds: form.amenityIds,
        propertyId: this.property.id,
        roomNumber: house.roomNumber,
        floorNumber: house.floorNumber,
      })
      .pipe(
        tap((updated) => {
          this.replaceRoom(updated);
          this.savedChanges.set(true);
          this.houseForm.markAsPristine();
        }),
      );
  }

  private replaceRoom(room: Room): void {
    this.currentProperty.update((property) => ({
      ...property,
      rooms: property.rooms.map((current) => (current.id === room.id ? room : current)),
    }));
  }

  private savePhotoChanges() {
    const files = this.photos().map(({ file }) => file);
    const upload = files.length ? this.properties.uploadImages(this.property.id, files) : of([]);
    return upload.pipe(
      tap((images) => {
        if (files.length) {
          this.currentProperty.update((property) => ({
            ...property,
            images: [...property.images, ...images],
          }));
          this.setPhotos([]);
          this.savedChanges.set(true);
        }
      }),
      switchMap(() =>
        from(this.removedPhotos().values()).pipe(
          concatMap((photo) => this.deletePhoto(photo)),
          toArray(),
        ),
      ),
      map(() => this.currentProperty()),
    );
  }

  private deletePhoto(photo: SavedPhoto) {
    const request = photo.roomId
      ? this.rooms.deleteImage(photo.roomId, photo.id)
      : this.properties.deleteImage(this.property.id, photo.id);
    const missingCode = photo.roomId ? 'ROOM_IMAGE_NOT_FOUND' : 'PROPERTY_IMAGE_NOT_FOUND';
    return request.pipe(
      catchError((error: unknown) =>
        error instanceof HttpErrorResponse && error.error?.errorCode === missingCode
          ? of(undefined)
          : throwError(() => error),
      ),
      tap(() => {
        if (photo.roomId) {
          const room = this.currentProperty().rooms.find(({ id }) => id === photo.roomId);
          if (room) {
            const images = room.images.filter(({ id }) => id !== photo.id);
            this.replaceRoom({ ...room, images, thumbnail: images[0]?.url ?? '' });
          }
        } else {
          this.currentProperty.update((property) => ({
            ...property,
            images: property.images.filter(({ id }) => id !== photo.id),
          }));
        }
        this.removedPhotos.update((photos) => {
          const remaining = new Map(photos);
          remaining.delete(photo.key);
          return remaining;
        });
        this.savedChanges.set(true);
      }),
    );
  }
}
