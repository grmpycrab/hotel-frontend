import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { FeatureFlag, Hotel, HotelStatus } from '../../core/models/api.models';
import { AdminService, CreatedHotel, HotelInput, NewHotel } from '../../core/services/admin.service';
import { apiErrorMessage, apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PageHeader } from '../../shared/ui';

/** Feature switches the platform knows about; any other key can be typed in. */
const KNOWN_FEATURES = ['online_payments'];

interface HotelForm {
  name: string;
  subdomain: string;
  /** create only */
  code: string;
  city: string;
  country: string;
  currency: string;
  address: string;
  theme_color: string;
  logo_url: string;
  status: HotelStatus;
  withAdmin: boolean;
  admin: { name: string; email: string; password: string };
}

/**
 * super_admin: tenants (create with first hotel_admin, edit, suspend) and
 * each hotel's feature switches. Per-hotel differences go through these
 * switches, never through code forks.
 */
@Component({
  selector: 'app-hotel-admin',
  imports: [FormsModule, RouterLink, IconComponent, PageHeader],
  templateUrl: './hotel-admin.html',
})
export class HotelAdmin implements OnInit {
  private readonly admin = inject(AdminService);

  protected readonly statuses: HotelStatus[] = ['trial', 'active', 'suspended'];

  protected readonly hotels = signal<Hotel[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  /** Shown after creating a hotel: the first admin's generated login ID. */
  protected readonly notice = signal<string | null>(null);

  /** null = closed, 0 = new hotel */
  protected readonly editingId = signal<number | null>(null);
  protected form: HotelForm = emptyForm();

  protected readonly featuresFor = signal<Hotel | null>(null);
  protected readonly features = signal<FeatureFlag[]>([]);
  protected newFeature = '';

  ngOnInit(): void {
    this.admin.hotels().subscribe({
      next: (hotels) => {
        this.hotels.set(hotels);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not load hotels.'));
        this.loading.set(false);
      },
    });
  }

  protected startCreate(): void {
    this.form = emptyForm();
    this.fieldErrors.set({});
    this.notice.set(null);
    this.editingId.set(0);
  }

  protected startEdit(h: Hotel): void {
    this.form = {
      ...emptyForm(),
      name: h.name,
      subdomain: h.subdomain,
      city: h.city ?? '',
      country: h.country ?? '',
      currency: h.currency,
      address: h.address ?? '',
      theme_color: h.theme_color ?? '',
      logo_url: h.logo_url ?? '',
      status: h.status,
    };
    this.fieldErrors.set({});
    this.notice.set(null);
    this.editingId.set(h.id);
  }

  protected save(): void {
    const id = this.editingId();
    if (id === null) return;

    const f = this.form;
    const hotel: HotelInput = {
      name: f.name.trim(),
      subdomain: f.subdomain.trim().toLowerCase(),
      city: f.city.trim(),
      country: f.country.trim(),
      currency: f.currency.trim().toUpperCase(),
      address: f.address.trim(),
      theme_color: f.theme_color.trim(),
      logo_url: f.logo_url.trim(),
      status: f.status,
    };

    this.saving.set(true);
    this.error.set(null);
    this.fieldErrors.set({});

    let request;
    if (id === 0) {
      const body: NewHotel = { ...hotel, code: f.code.trim().toUpperCase() };
      if (f.withAdmin) {
        body.admin = {
          name: f.admin.name.trim(),
          email: f.admin.email.trim() || undefined,
          password: f.admin.password,
        };
      }
      request = this.admin.createHotel(body);
    } else {
      request = this.admin.updateHotel(id, hotel);
    }

    request.subscribe({
      next: (saved: CreatedHotel) => {
        if (saved.admin_username) {
          this.notice.set(
            `${saved.name} created. Admin login ID: ${saved.admin_username}. They must change the temporary password on first sign-in.`,
          );
        }
        this.hotels.update((list) =>
          (id === 0 ? [...list, saved] : list.map((h) => (h.id === saved.id ? saved : h))).sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
        this.saving.set(false);
        this.editingId.set(null);
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not save the hotel.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.saving.set(false);
      },
    });
  }

  protected showFeatures(h: Hotel): void {
    this.featuresFor.set(h);
    this.features.set([]);
    this.newFeature = '';
    this.admin.features(h.id).subscribe({
      next: (flags) => this.features.set(withKnown(flags)),
      error: (err: unknown) => this.error.set(apiErrorMessage(err, 'Could not load features.')),
    });
  }

  protected setFeature(key: string, enabled: boolean): void {
    const hotel = this.featuresFor();
    if (!hotel) return;

    this.error.set(null);
    this.fieldErrors.set({});
    this.admin.setFeature(hotel.id, key, enabled).subscribe({
      next: (flags) => {
        this.features.set(withKnown(flags));
        this.newFeature = '';
      },
      error: (err: unknown) => {
        this.error.set(apiErrorMessage(err, 'Could not update the feature.'));
        this.fieldErrors.set(apiFieldErrors(err));
        this.features.update((list) => [...list]); // re-render: undo the checkbox flip
      },
    });
  }
}

/** Show known switches even before a hotel has a row for them (off by default). */
function withKnown(flags: FeatureFlag[]): FeatureFlag[] {
  const missing = KNOWN_FEATURES.filter((k) => !flags.some((f) => f.feature_key === k)).map(
    (k): FeatureFlag => ({ feature_key: k, is_enabled: false, updated_at: '' }),
  );
  return [...flags, ...missing].sort((a, b) => a.feature_key.localeCompare(b.feature_key));
}

function emptyForm(): HotelForm {
  return {
    name: '',
    subdomain: '',
    code: '',
    city: '',
    country: '',
    currency: 'PHP',
    address: '',
    theme_color: '',
    logo_url: '',
    status: 'trial',
    withAdmin: true,
    admin: { name: '', email: '', password: '' },
  };
}
