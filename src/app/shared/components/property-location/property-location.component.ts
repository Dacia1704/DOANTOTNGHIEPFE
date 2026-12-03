import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  OnChanges,
  inject,
  signal,
} from '@angular/core';
import { Coordinates, MapPin, MapRoute, TravelVehicle } from '@model/maps/maps.model';
import { GeolocationService } from '@services/maps/geolocation.service';
import { GoongMapService } from '@services/maps/goong-map.service';
import { LocationUtils } from '@shared/utils/location-utils';
import { MapCanvasComponent } from '../map-canvas/map-canvas.component';

@Component({
  selector: 'app-property-location',
  imports: [MapCanvasComponent],
  template: `<section class="property-location" aria-label="Vị trí cơ sở">
    <div class="location-heading">
      <div>
        <h3>Vị trí</h3>
        <p>{{ address || 'Chưa có địa chỉ.' }}</p>
      </div>
      @if (point()) {
        <button type="button" class="btn-secondary" (click)="toggleDirections()">
          {{ directionMode() ? 'Đóng chỉ đường' : 'Chỉ đường' }}
        </button>
      } @else if (address) {
        <a class="btn-secondary" [href]="directions()" target="_blank" rel="noopener noreferrer"
          >Tìm địa chỉ trên bản đồ</a
        >
      }
    </div>
    @if (point()) {
      @if (directionMode()) {
        <div class="directions-panel" role="region" aria-label="Tùy chọn chỉ đường">
          <div class="directions-controls">
            <div class="vehicle-group" role="group" aria-label="Phương tiện di chuyển">
              @for (item of vehicles; track item.id) {
                <button
                  type="button"
                  class="vehicle-btn"
                  [class.active]="vehicle() === item.id"
                  (click)="setVehicle(item.id)"
                >
                  {{ item.label }}
                </button>
              }
            </div>
            <div class="directions-actions">
              <button
                type="button"
                class="btn-secondary"
                [disabled]="locating()"
                (click)="useCurrentLocation()"
              >
                {{ locating() ? 'Đang định vị…' : 'Vị trí hiện tại' }}
              </button>
              @if (origin()) {
                <button type="button" class="btn-secondary" (click)="clearOrigin()">
                  Xóa điểm
                </button>
              }
              <a
                class="btn-secondary"
                [href]="externalDirections()"
                target="_blank"
                rel="noopener noreferrer"
                >Mở Google Maps</a
              >
            </div>
          </div>
          @if (routeLoading()) {
            <p class="route-status" role="status">Đang tính đường đi…</p>
          } @else if (routeError()) {
            <p class="route-error" role="alert">{{ routeError() }}</p>
          } @else if (route(); as activeRoute) {
            <p class="route-summary" role="status">
              <strong>{{ activeRoute.distanceText }}</strong>
              @if (activeRoute.durationText) {
                <span> • Dự kiến {{ activeRoute.durationText }}</span>
              }
            </p>
          } @else {
            <p class="route-status" role="status">
              Chấm một điểm bất kỳ trên bản đồ để chọn điểm xuất phát và vẽ đường đi tới phòng trọ.
            </p>
          }
        </div>
      }
      @if (collapsible) {
        <details [open]="opened()" (toggle)="opened.set($any($event.target).open)">
          <summary>Xem vị trí trên bản đồ</summary>
          @if (opened()) {
            <app-map-canvas
              [pins]="pins()"
              [center]="point()"
              [editable]="directionMode()"
              [pinsDraggable]="false"
              [originPoint]="directionMode() ? origin() : null"
              [routeCoordinates]="directionMode() ? route()?.coordinates ?? [] : []"
              (positionChange)="setOrigin($event)"
            />
          }
        </details>
      } @else {
        <app-map-canvas
          [pins]="pins()"
          [center]="point()"
          [editable]="directionMode()"
          [pinsDraggable]="false"
          [originPoint]="directionMode() ? origin() : null"
          [routeCoordinates]="directionMode() ? route()?.coordinates ?? [] : []"
          (positionChange)="setOrigin($event)"
        />
      }
    } @else {
      <p class="location-note">Cơ sở chưa bổ sung ghim vị trí. Bạn có thể tra cứu bằng địa chỉ.</p>
    }
  </section>`,
  styles: [
    `
      :host {
        display: block;
      }
      .property-location {
        display: grid;
        gap: 16px;
        margin: 20px 0;
      }
      .location-heading {
        display: flex;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        align-items: center;
      }
      .location-heading h3 {
        margin: 0 0 8px;
      }
      .location-heading p,
      .location-note,
      .route-status {
        color: var(--text-secondary);
        font-size: 13px;
        line-height: 1.7;
        margin: 0;
      }
      .location-heading a,
      .directions-actions a {
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      }
      .directions-panel {
        display: grid;
        gap: 10px;
        padding: 12px 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-md, 8px);
        background: var(--bg-surface, #fff);
      }
      .directions-controls {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
      }
      .vehicle-group,
      .directions-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .vehicle-btn {
        padding: 6px 12px;
        border: 1px solid var(--border);
        border-radius: var(--radius-full, 9999px);
        background: transparent;
        color: var(--text-secondary);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }
      .vehicle-btn.active {
        border-color: var(--primary, #006b5e);
        background: var(--primary-subtle, #e6f4f1);
        color: var(--primary, #006b5e);
        font-weight: 600;
      }
      .route-summary {
        margin: 0;
        font-size: 14px;
        color: var(--primary, #006b5e);
      }
      .route-error {
        margin: 0;
        font-size: 13px;
        color: var(--color-error, #b91c1c);
      }
      summary {
        cursor: pointer;
        color: var(--primary);
        margin-bottom: 12px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PropertyLocationComponent implements OnChanges {
  private readonly maps = inject(GoongMapService);
  private readonly geolocation = inject(GeolocationService);
  private readonly destroy = inject(DestroyRef);

  @Input() latitude: number | null | undefined;
  @Input() longitude: number | null | undefined;
  @Input() address = '';
  @Input() collapsible = false;

  readonly opened = signal(false);
  readonly directionMode = signal(false);
  readonly origin = signal<Coordinates | null>(null);
  readonly vehicle = signal<TravelVehicle>('bike');
  readonly route = signal<MapRoute | null>(null);
  readonly routeLoading = signal(false);
  readonly routeError = signal('');
  readonly locating = signal(false);

  readonly vehicles: ReadonlyArray<{ id: TravelVehicle; label: string }> = [
    { id: 'bike', label: 'Xe máy' },
    { id: 'car', label: 'Ô tô' },
    { id: 'taxi', label: 'Taxi' },
  ];

  private controller?: AbortController;
  private requestId = 0;

  constructor() {
    this.destroy.onDestroy(() => this.abortRoute());
  }

  ngOnChanges(): void {
    this.abortRoute();
    this.route.set(null);
    this.routeError.set('');
  }

  point(): Coordinates | null {
    return LocationUtils.point(this.latitude, this.longitude);
  }

  pins(): MapPin[] {
    const point = this.point();
    return point ? [{ ...point, id: 'location', title: this.address || 'Vị trí cơ sở' }] : [];
  }

  directions(): string {
    return LocationUtils.directions(this.latitude, this.longitude, this.address);
  }

  externalDirections(): string {
    const dest = this.point();
    const orig = this.origin();
    if (!dest) return this.directions();
    const url = new URL('https://www.google.com/maps/dir/');
    url.searchParams.set('api', '1');
    url.searchParams.set('destination', `${dest.latitude},${dest.longitude}`);
    if (orig) url.searchParams.set('origin', `${orig.latitude},${orig.longitude}`);
    return url.toString();
  }

  toggleDirections(): void {
    const next = !this.directionMode();
    this.directionMode.set(next);
    if (next) {
      if (this.collapsible) this.opened.set(true);
      if (this.origin()) void this.calculateRoute();
    } else {
      this.abortRoute();
      this.routeError.set('');
    }
  }

  setVehicle(vehicle: TravelVehicle): void {
    if (this.vehicle() === vehicle) return;
    this.vehicle.set(vehicle);
    if (this.origin()) void this.calculateRoute();
  }

  setOrigin(point: Coordinates): void {
    this.origin.set(point);
    void this.calculateRoute();
  }

  clearOrigin(): void {
    this.abortRoute();
    this.origin.set(null);
    this.route.set(null);
    this.routeError.set('');
  }

  async useCurrentLocation(): Promise<void> {
    if (this.locating()) return;
    this.locating.set(true);
    this.routeError.set('');
    try {
      const point = await this.geolocation.locate();
      if (this.destroy.destroyed) return;
      this.setOrigin(point);
    } catch (error) {
      if (!this.destroy.destroyed) {
        this.routeError.set(
          error instanceof Error ? error.message : 'Không lấy được vị trí hiện tại.',
        );
      }
    } finally {
      if (!this.destroy.destroyed) this.locating.set(false);
    }
  }

  private abortRoute(): void {
    this.controller?.abort();
    this.requestId++;
    this.routeLoading.set(false);
  }

  private async calculateRoute(): Promise<void> {
    const orig = this.origin();
    const dest = this.point();
    if (!orig || !dest) return;
    this.abortRoute();
    const request = this.requestId;
    this.controller = new AbortController();
    this.routeLoading.set(true);
    this.routeError.set('');
    try {
      const result = await this.maps.directions(
        orig,
        dest,
        this.vehicle(),
        this.controller.signal,
      );
      if (this.destroy.destroyed || request !== this.requestId) return;
      if (!result) {
        this.route.set(null);
        this.routeError.set('Không tìm thấy tuyến đường phù hợp giữa 2 điểm này.');
        return;
      }
      this.route.set(result);
    } catch (error) {
      if (this.destroy.destroyed || request !== this.requestId) return;
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.route.set(null);
      this.routeError.set(
        error instanceof Error ? error.message : 'Không tính được đường đi. Vui lòng thử lại.',
      );
    } finally {
      if (!this.destroy.destroyed && request === this.requestId) this.routeLoading.set(false);
    }
  }
}
