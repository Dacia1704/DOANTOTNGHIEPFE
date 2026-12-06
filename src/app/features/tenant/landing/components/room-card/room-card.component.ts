import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SavedListingService } from '@services/listing/saved-listing.service';
import { ImageUtils } from '@shared/utils/image-utils';
import { TextUtils } from '@shared/utils/text-utils';
import { RoomCard } from '../../data/room-card.model';
import { PublicListing } from '@model/public-listing/public-listing.model';

export type RoomCardData = RoomCard | PublicListing;

/**
 * Card hiển thị một phòng — dùng cho cả section "Gợi ý AI" và danh sách phòng chính.
 * Vì cả 2 section ở landing page dùng cùng layout card (chỉ khác badge match-percent),
 * nên component này nhận `RoomCard` mock làm input chung.
 *
 * Action: emit `wishlistToggle` và `cardClick` để landing-page xử lý (hiện không cần
 * routing thật — chỉ stub).
 */
@Component({
  selector: 'app-room-card',
  imports: [RouterLink],
  templateUrl: './room-card.component.html',
  styleUrl: './room-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoomCardComponent {
  @Input({ required: true }) room!: RoomCardData;
  @Input() preferredAmenityIds: ReadonlySet<string> = new Set();

  @Output() wishlistToggle = new EventEmitter<RoomCard>();
  @Output() cardClick = new EventEmitter<RoomCard>();
  @Output() apiRoomSelected = new EventEmitter<PublicListing>();

  private readonly savedService = inject(SavedListingService);

  readonly imageUtils = ImageUtils;
  readonly textUtils = TextUtils;

  formatPrice(price: number): string {
    return price.toLocaleString('vi-VN');
  }

  get pricePrefix(): string {
    return 'listingId' in this.room && this.room.rentalMode === 'BY_ROOM' ? 'Từ ' : '';
  }
  get aiDifferences(): string[] {
    return 'listingId' in this.room ? this.room.aiDifferences || [] : [];
  }
  get image(): string {
    return 'thumbnail' in this.room ? this.room.thumbnail : this.room.image;
  }
  get imageAlt(): string {
    return 'imageAlt' in this.room ? this.room.imageAlt : this.room.fullAddress;
  }
  get title(): string {
    return 'listingId' in this.room ? this.room.listingTitle : this.room.title;
  }
  get address(): string {
    return 'fullAddress' in this.room ? this.room.fullAddress : this.room.address;
  }
  get categoryLabel(): string {
    return 'listingId' in this.room ? this.room.categoryLabel : this.room.categoryLabel;
  }
  get categoryIcon(): string {
    return 'listingId' in this.room ? 'apartment' : this.room.categoryIcon;
  }
  get tags(): string[] {
    return 'listingId' in this.room ? this.room.amenities.map((a) => a.name) : this.room.tags;
  }
  get tagItems(): { name: string; matched: boolean }[] {
    if ('listingId' in this.room) {
      return this.room.amenities.map((a) => ({
        name: a.name,
        matched: this.preferredAmenityIds.has(a.id),
      }));
    }
    return this.room.tags.map((name) => ({ name, matched: false }));
  }
  get extraLabel(): string {
    return 'listingId' in this.room ? this.room.extraLabel : this.room.extraLabel;
  }
  get priceUnit(): string {
    return 'listingId' in this.room ? '/ tháng' : this.room.priceUnit;
  }
  get isVerified(): boolean {
    return 'listingId' in this.room ? false : !!this.room.isVerified;
  }
  get isPriority(): boolean {
    return 'listingId' in this.room ? this.room.priorityLevel > 0 : !!this.room.isPriority;
  }
  get hasMatchBadge(): boolean {
    return 'listingId' in this.room ? false : !!this.room.matchBadge;
  }
  get matchBadge(): string {
    return 'listingId' in this.room ? '' : this.room.matchBadge || '';
  }
  get badgeIcon(): string | undefined {
    return 'listingId' in this.room ? undefined : this.room.badgeIcon;
  }
  get badgeLabel(): string | undefined {
    return 'listingId' in this.room ? undefined : this.room.badgeLabel;
  }
  get isArea(): boolean {
    return 'listingId' in this.room ? true : !!this.room.isArea;
  }
  get rating(): number {
    return 'listingId' in this.room ? 0 : this.room.rating;
  }
  get reviewCount(): number {
    return 'listingId' in this.room ? 0 : this.room.reviewCount;
  }
  get distance(): string {
    return 'listingId' in this.room ? '' : this.room.distance;
  }
  get hostInitials(): string {
    return 'listingId' in this.room ? 'CH' : this.room.hostInitials;
  }
  get hostName(): string {
    return 'listingId' in this.room ? this.room.landlordName : this.room.hostName;
  }
  get hostId(): string {
    return 'listingId' in this.room
      ? this.room.landlordId || this.room.property?.landlordId || ''
      : this.room.hostId || '';
  }
  get isApiRoom(): boolean {
    return 'listingId' in this.room;
  }
  get listingLink(): string[] {
    return ['/tro', String(this.room.id)];
  }
  get statusLabel(): string {
    if (!('listingId' in this.room)) return '';
    const property = this.room.property;
    if (property.availableCount > 0) {
      return this.room.rentalMode === 'WHOLE' ? 'Còn trống' : `${property.availableCount} phòng trống`;
    }
    return property.rooms.some(
      (room) => room.bookingAvailability === 'PENDING_APPROVAL' || room.bookingAvailability === 'HELD',
    )
      ? 'Đã có người đặt chỗ'
      : 'Chưa sẵn sàng';
  }
  get roomAvailable(): boolean {
    return 'listingId' in this.room && this.room.property.availableCount > 0;
  }
  get subtitle(): string {
    return 'fullAddress' in this.room
      ? this.room.fullAddress
      : `${this.room.address} • ${this.room.distance}`;
  }

  get isSaved(): boolean {
    return 'listingId' in this.room ? this.savedService.isSaved(this.room.id) : false;
  }

  onWishlist(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if ('listingId' in this.room) {
      this.savedService.toggle(this.room.id);
    } else {
      this.wishlistToggle.emit(this.room);
    }
  }

  onClick(): void {
    if ('listingId' in this.room) this.apiRoomSelected.emit(this.room);
    else this.cardClick.emit(this.room);
  }
}
