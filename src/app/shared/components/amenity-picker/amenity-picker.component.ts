import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RoomAmenity } from '@model/room/room.model';

@Component({
  selector: 'app-amenity-picker',
  templateUrl: './amenity-picker.component.html',
  styleUrl: './amenity-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AmenityPickerComponent {
  readonly amenities = input.required<readonly RoomAmenity[]>();
  readonly selectedIds = input.required<readonly string[] | ReadonlySet<string>>();
  readonly disabled = input(false);
  readonly amenityToggled = output<string>();

  protected readonly selection = computed(() => new Set(this.selectedIds()));
}
