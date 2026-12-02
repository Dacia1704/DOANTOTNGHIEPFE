import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AiListingItem } from '@model/ai/ai.model';

@Component({
  selector: 'app-ai-listing-cards',
  imports: [DecimalPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="cards">
      @for (item of items; track item.id) {
        <a [routerLink]="['/tro', item.id]" (click)="selected.emit(item.id)" class="card">
          <span class="type">{{ item.room_type_name || 'Phòng cho thuê' }}</span>
          <strong>{{ item.title }}</strong>
          <span>{{ item.ward_name }} · {{ item.area_m2 | number:'1.0-1' }} m²</span>
          <span class="price">{{ item.price | number:'1.0-0' }} đ/tháng</span>
          <div class="amenities">
            @for (amenity of item.amenities; track amenity) {
              <span
                class="amenity-tag"
                [class.amenity-tag--matched]="isMatched(amenity)"
                [attr.title]="isMatched(amenity) ? 'Phù hợp với hồ sơ gợi ý của bạn' : null"
              >
                {{ amenity }}
                @if (isMatched(amenity)) {
                  <span class="material-symbols-outlined amenity-tag__icon" aria-hidden="true"
                    >thumb_up</span
                  >
                }
              </span>
            }
          </div>
          @if (item.differences?.length) {
            <span class="alternative">Gợi ý gần phù hợp: {{ item.differences!.join(' · ') }}</span>
          }
          <span class="details">Xem tin đăng →</span>
        </a>
      }
    </div>
  `,
  styles: [`
    .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr)); gap:12px; }
    .card { display:flex; flex-direction:column; gap:8px; padding:18px; border:1px solid var(--outline-variant,#ddd);
      border-radius:16px; text-decoration:none; color:var(--on-surface,#202523); background:var(--surface,#fff); }
    .card:hover,.card:focus-visible { border-color:var(--primary,#297454); }
    .type { font-size:12px; color:var(--on-surface-variant,#56635c); }
    .amenities { display:flex; flex-wrap:wrap; gap:8px 6px; font-size:12px; color:var(--on-surface-variant,#56635c); }
    .amenity-tag { position:relative; display:inline-flex; align-items:center; padding:2px 8px;
      border-radius:var(--radius-sm,6px); background:var(--surface-container-low,#f1f5f9); }
    .amenity-tag--matched { background:var(--secondary-container,#fea619); color:var(--on-secondary-container,#452900); font-weight:600;
      transition:transform 0.2s ease, box-shadow 0.2s ease; animation:matchedTagGlow 2.2s ease-out infinite; }
    .amenity-tag--matched:hover { transform:translateY(-1px); }
    .amenity-tag__icon { position:absolute; top:-6px; right:-6px; width:15px; height:15px; border-radius:9999px;
      background:#10b981; color:#fff; border:1.5px solid var(--surface,#fff);
      font-size:9px; line-height:1; display:inline-flex; align-items:center; justify-content:center;
      box-shadow:0 1px 2px rgba(0,0,0,0.18); font-variation-settings:'FILL' 1; animation:likeBounce 2.2s ease-in-out infinite; }
    @keyframes matchedTagGlow { 0% { box-shadow:0 0 0 0 rgba(254,166,25,0.55); } 65%,100% { box-shadow:0 0 0 5px rgba(254,166,25,0); } }
    @keyframes likeBounce { 0%,60%,100% { transform:scale(1) rotate(0deg); } 70% { transform:scale(1.3) rotate(-12deg) translateY(-1px); } 80% { transform:scale(1.15) rotate(8deg); } 90% { transform:scale(1.22) rotate(-4deg); } }
    @media (prefers-reduced-motion: reduce) { .amenity-tag--matched, .amenity-tag__icon { animation:none; } }
    .price,.details { color:var(--primary,#297454); font-weight:600; }
    .details { font-size:13px; margin-top:auto; }
    .alternative { padding:8px; border-radius:8px; background:#fff7e6; color:#79551d; font-size:12px; line-height:1.6; }
  `],
})
export class AiListingCardsComponent {
  @Input() items: AiListingItem[] = [];
  @Input() preferredAmenityNames: ReadonlySet<string> = new Set();
  @Output() selected = new EventEmitter<string>();

  isMatched(amenity: string): boolean {
    return this.preferredAmenityNames.has(amenity.trim().toLowerCase());
  }
}
