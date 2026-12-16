import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { facts, plural } from '../../core/utils/plural';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { FeatureFlag, Hotel, HotelStatus } from '../../core/models/api.models';
import { AdminService, CreatedHotel, HotelInput, NewHotel } from '../../core/services/admin.service';
import { apiFieldErrors } from '../../core/utils/api-error';
import { IconComponent } from '../../shared/components/icon/icon.component';
import {
  Button,
  Control,
  EmptyState,
  ErrorState,
  Field,
  formError,
  friendlyError,
  PageHeader,
  Skeleton,
  StatusPill,
  Table,
  TableCell,
  TableColumn,
  TableRowActions,
  ToastService,
  DISCARD_CHANGES,
  Dialogs,
  HasUnsavedChanges,
  TableCard,
} from '../../shared/ui';

/** fields this form shows API errors next to (see formError) */
const FIELDS = ['name', 'subdomain', 'code', 'status', 'city', 'country', 'currency', 'address', 'theme_color', 'logo_url', 'admin.name', 'admin.email', 'admin.password', 'feature_key'];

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
  imports: [
    NgTemplateOutlet,
    TableCard,
    FormsModule,
    RouterLink,
    IconComponent,
    Button,
    Control,
    EmptyState,
    ErrorState,
    Field,
    PageHeader,
    Skeleton,
    StatusPill,
    Table,
    TableCell,
    TableRowActions,
  ],
  templateUrl: './hotel-admin.html',
  styleUrl: './hotel-admin.scss',
})
export class HotelAdmin implements OnInit, HasUnsavedChanges {
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  protected readonly statuses: HotelStatus[] = ['trial', 'active', 'suspended'];

  protected readonly hotels = signal<Hotel[]>([]);
  protected readonly subtitle = computed(() => {
    const h = this.hotels();
    const by = (s: string) => h.filter((x) => x.status === s).length;
    return facts(plural(h.length, 'hotel'), by('trial') ? `${by('trial')} on trial` : null, by('suspended') ? `${by('suspended')} suspended` : null);
  });
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  /** list failed to load */
  protected readonly loadError = signal<unknown>(null);
  /** save failed */
  protected readonly error = signal<string | null>(null);
  protected readonly fieldErrors = signal<Record<string, string>>({});
  /** Shown after creating a hotel: the first admin's generated login ID. */
  protected readonly notice = signal<string | null>(null);

  /** null = closed, 0 = new hotel */
  protected readonly editingId = signal<number | null>(null);
  protected form: HotelForm = emptyForm();
  /** the form as it was when it was opened */
  private pristine = '';
  private readonly dialogs = inject(Dialogs);

  protected readonly featuresFor = signal<Hotel | null>(null);
  protected readonly features = signal<FeatureFlag[]>([]);
  /** feature key being saved */
  protected readonly featureBusy = signal<string | null>(null);
  protected newFeature = '';

  protected readonly columns: TableColumn<Hotel>[] = [
    { key: 'name', label: 'Hotel', sortable: true },
    { key: 'code', label: 'Code', sortable: true },
    { key: 'subdomain', label: 'Subdomain' },
    { key: 'status', label: 'Status', sortable: true },
  ];

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.admin.hotels().subscribe({
      next: (hotels) => {
        this.hotels.set(hotels);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.loadError.set(err);
        this.loading.set(false);
      },
    });
  }

  protected statusName(s: HotelStatus): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  protected startCreate(): void {
    this.form = emptyForm();
    this.pristine = JSON.stringify(this.form);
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
    this.pristine = JSON.stringify(this.form);
    this.fieldErrors.set({});
    this.notice.set(null);
    this.editingId.set(h.id);
  }

  /** Cancel asks first when the form was changed. */
  protected cancelEdit(): void {
    if (!this.hasUnsavedChanges()) {
      this.editingId.set(null);
      return;
    }
    this.dialogs.confirm(DISCARD_CHANGES).subscribe((discard) => {
      if (discard) this.editingId.set(null);
    });
  }

  hasUnsavedChanges(): boolean {
    return this.editingId() !== null && !this.saving() && JSON.stringify(this.form) !== this.pristine;
  }

  /** Browser close / reload with unsaved edits asks first. */
  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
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
        if (!saved.admin_username) this.toast.success(`${saved.name} saved.`);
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
        this.fieldErrors.set(apiFieldErrors(err));
        this.error.set(formError(err, this.fieldErrors(), FIELDS));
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
      error: (err: unknown) => this.toast.error(friendlyError(err)),
    });
  }

  protected setFeature(key: string, enabled: boolean): void {
    const hotel = this.featuresFor();
    if (!hotel) return;

    this.error.set(null);
    this.fieldErrors.set({});
    this.featureBusy.set(key);
    this.admin.setFeature(hotel.id, key, enabled).subscribe({
      next: (flags) => {
        this.featureBusy.set(null);
        this.features.set(withKnown(flags));
        this.newFeature = '';
        this.toast.success(`${key.replaceAll('_', ' ')} turned ${enabled ? 'on' : 'off'} for ${hotel.name}.`);
      },
      error: (err: unknown) => {
        this.featureBusy.set(null);
        this.toast.error(friendlyError(err));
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
