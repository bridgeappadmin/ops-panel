// Request and response shapes of the server's Ops API, mirroring its views. Dates arrive as ISO strings.
// `api()` returns the `data` of the `/admin/*` envelope, so these are the shapes inside it.

/** The staff levels the Team page hands out. */
export type StaffRole = 'superadmin' | 'ops' | 'intern';
/** Staff, plus 'scout': a field-team member's own sign-in, which sees the field view (/field) only. */
export type AdminRole = StaffRole | 'scout';
export interface Session { token: string; role: AdminRole; name: string }

// --- Offers: models/offer.model.ts, repository/offer.repository.ts, services/venue/offer.service.ts

export type OfferStatus = 'active' | 'paused' | 'ended';
export type OfferFundedBy = 'brand' | 'tazmify';
export type RequirementPlatform = 'instagram' | 'youtube';
export type RequirementMetric = 'followers' | 'engagementRate';
/** services/venue/eligibility.ts. `min` is a follower count or an engagement rate in percent. */
export interface OfferRequirement { platform: RequirementPlatform; metric: RequirementMetric; min: number }
/** GeoJSON point: `coordinates` is [lng, lat]. */
export interface GeoPoint { type: 'Point'; coordinates: [number, number] }
/** The brand, as the list (populated `name city`) and `GET /admin/offers/:id` attach it. A brand without a name has none. */
export interface OfferVenue { _id: string; name?: string; city?: string }

/** An offer as `POST /admin/offers` and `PATCH /admin/offers/:id` return it: the stored document, no `venue`. */
export interface SavedOffer {
  _id: string;
  brandId: string;
  title: string;
  description: string;
  terms: string;
  deliverables: string;
  address: string;
  location: GeoPoint;
  discountInr: number;
  connectsCost: number;
  totalCoupons: number;
  remainingCoupons: number;
  requirements: OfferRequirement[];
  fundedBy: OfferFundedBy;
  voucherValidityDays: number;
  startsAt: string;
  endsAt: string;
  /** Nothing moves an offer to `ended` when `endsAt` passes: an `active` offer can be past its end. */
  status: OfferStatus;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}
/** An offer as the list and `GET /admin/offers/:id` return it. */
export interface Offer extends SavedOffer { venue: OfferVenue }

/** `GET /admin/offers?status=&page=&limit=`. `limit` defaults to 50; `status` is optional. */
export interface OfferPage { results: Offer[]; total: number; page: number; totalPages: number }
/** `GET /admin/offers/:id` */
export interface OfferResponse { offer: Offer }
/** `POST /admin/offers` (201) and `PATCH /admin/offers/:id` */
export interface SavedOfferResponse { offer: SavedOffer }

/**
 * `POST /admin/offers` body (routes/admin.route.ts createValidator). Dates are ISO strings; `lat`/`lng` become the
 * offer's `location`. Lengths: title 3-80, description 1-1000, terms 1-1000, deliverables up to 500, address 5-200.
 * Whole numbers: discountInr 1-100000, connectsCost 1-100000, totalCoupons 1-10000, voucherValidityDays 1-60.
 * requirements: up to 4, each `min` 0 or more. `endsAt` must be after `startsAt`.
 */
export interface CreateOfferInput {
  brandId: string;
  title: string;
  description: string;
  terms: string;
  deliverables?: string;
  address: string;
  lat: number;
  lng: number;
  discountInr: number;
  connectsCost: number;
  totalCoupons: number;
  requirements: OfferRequirement[];
  fundedBy: OfferFundedBy;
  voucherValidityDays?: number;
  startsAt: string;
  endsAt: string;
}
/**
 * `PATCH /admin/offers/:id` body: any of these. `lat` and `lng` go together; `startsAt`, the money and the funder
 * can't change; `addCoupons` is 1-10000. An ended offer refuses every PATCH ('This offer has ended').
 */
export type UpdateOfferInput = Partial<Pick<CreateOfferInput,
  'title' | 'description' | 'terms' | 'deliverables' | 'address' | 'lat' | 'lng' | 'requirements' | 'endsAt' | 'voucherValidityDays'>>
  & { status?: OfferStatus; addCoupons?: number };

/** `GET /admin/budget`: Tazmify-funded Connects used in the IST month `month` ('YYYY-MM'), against the cap. */
export interface Budget { month: string; usedConnects: number; capConnects: number }

/** `GET /admin/brands?q=` (q: 2-100 characters, matched against name, username, phone and email; up to 20). */
export interface Venue {
  _id: string;
  name?: string;
  username?: string;
  city?: string;
  phoneNumber?: string;
  location: { lat: number; lng: number } | null;
}
export interface VenueSearchResponse { brands: Venue[] }

// --- Vouchers: services/venue/voucher.service.ts AdminVoucherView

export type VoucherStatus = 'active' | 'redeemed' | 'expired' | 'cancelled';
export interface AdminVoucher {
  _id: string;
  /** 'TV' + 8 characters */
  number: string;
  status: VoucherStatus;
  offerId: string;
  offerTitle: string;
  venueName: string;
  connectsCost: number;
  discountInr: number;
  fundedBy: OfferFundedBy;
  /** When it was claimed. */
  createdAt: string;
  expiresAt: string;
  redeemedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  /** `name` is '' when the creator is gone. */
  creator: { _id: string; name: string; username?: string };
}
/** `GET /admin/offers/:id/vouchers` */
export interface OfferVouchersResponse { vouchers: AdminVoucher[] }
/**
 * `GET /admin/vouchers?number=` (the server trims and uppercases it) and `POST /admin/vouchers/:id/cancel`.
 * Cancel takes `{ reason }` (3-300 characters) and works on `active` and `redeemed` vouchers. A 500 'Voucher cancelled
 * but not fully refunded — see the server log' means it IS cancelled.
 */
export interface VoucherResponse { voucher: AdminVoucher }
export interface CancelVoucherInput { reason: string }

// --- Reports: services/venue/report.service.ts

export interface ReportRow { venueId: string; venueName: string; city: string; fundedBy: OfferFundedBy; vouchers: number; connects: number; valueInr: number }
/** `GET /admin/reports/redemptions?month=YYYY-MM`. Add `&format=csv` for the CSV (a Blob, via `apiBlob`). */
export interface RedemptionReport { month: string; rows: ReportRow[] }

// --- Admin accounts (superadmin only): services/admin-accounts.service.ts AdminView

export interface AdminAccount { _id: string; name: string; email: string; role: AdminRole; disabled: boolean; createdAt: string }
/** `GET /admin/admins` */
export interface AdminListResponse { admins: AdminAccount[] }
/** `POST /admin/admins` body: name 2-80, a valid email, password 12-200. Answers 201 `AdminResponse`. */
export interface CreateAdminInput { name: string; email: string; role: AdminRole; password: string }
/** `PATCH /admin/admins/:id` body. Refused on yourself: 'You can't change your own role or disable yourself'. */
export interface UpdateAdminInput { role?: AdminRole; disabled?: boolean }
export interface AdminResponse { admin: AdminAccount }
/** `POST /admin/admins/:id/reset-password` body (12-200). Answers an empty `data`. */
export interface ResetPasswordInput { password: string }

// --- Creators and brands: services/admin/accounts.service.ts

export type AccountStatus = 'active' | 'suspended' | 'deleted';
export interface AccountRow { _id: string; name?: string; username?: string; email?: string; phoneNumber?: string; createdAt: string; status: AccountStatus }
export interface CreatorRow extends AccountRow { profilePicture?: string; totalFollowers?: number; connectsBalance?: number }
export interface BrandRow extends AccountRow { city?: string; verified?: boolean }
/** `GET /admin/accounts/{creators|brands}?q=&status=&page=&limit=` */
export interface AccountPage<T> { results: T[]; total: number; page: number; totalPages: number }

export interface SocialView { platform: string; username?: string; profileLink?: string; followers: number; engagementRate: number; tokenExpired: boolean }
export interface SuspensionView { admin: { by: { _id: string; name: string } | null; reason: string; at: string } | null; reportId: string | null }
export interface AccountReportRow { _id: string; reason: string; status: string; resolution?: string; targetType: string; createdAt: string }
/** services/admin/admin-actions.service.ts. `admin` is null when that admin is gone. */
export interface AdminActionView { _id: string; action: string; details?: string | null; createdAt: string; admin: { _id: string; name: string } | null }
export interface AccountProfile {
  _id: string; name?: string; username?: string; email?: string; phoneNumber?: string; profilePicture?: string; bio?: string; city?: string;
  niches?: string[]; verified?: boolean; onboardingComplete?: boolean; createdAt: string; deletedAccount?: boolean; moderationSuspended?: boolean;
}
export interface CreatorProfile extends AccountProfile { totalFollowers?: number; connectsBalance?: number }
export interface CreatorDetail {
  creator: CreatorProfile; socials: SocialView[]; counts: { applications: number; jobs: number };
  reports: AccountReportRow[]; history: AdminActionView[]; suspension: SuspensionView;
}
export interface BrandDetail {
  brand: AccountProfile;
  campaigns: { _id: string; title: string; status: string; createdAt: string }[];
  reviews: { count: number; average: number; latest: { _id: string; overallRating: number; comment?: string; reviewerRole?: string; createdAt: string }[] };
  reports: AccountReportRow[]; history: AdminActionView[]; suspension: SuspensionView;
}
export interface LedgerRow { _id: string; type: string; amount: number; balanceAfter: number; reason?: string; createdAt: string }
/** `POST …/connects` body: `amount` is a whole number from -100000 to 100000, not 0; reason 3-200; note up to 1000. */
export interface AdjustConnectsInput { amount: number; reason: string; note?: string }

export type CampaignStatus = 'draft' | 'active' | 'closed' | 'completed';
export type JobStatus = 'hired' | 'in_progress' | 'completion_pending' | 'completed' | 'cancelled';
export interface AdminClosed { reason: string; at: string }
/** `GET /admin/campaigns`. `brand` is null when that brand is deleted. */
export interface CampaignRow { _id: string; title: string; status: CampaignStatus; brand: { _id: string; name: string } | null; applications: number; createdAt: string; adminClosed: AdminClosed | null; applicationsClosed?: boolean }
/** `GET /admin/jobs`, and `jobs` of a campaign. Each party is null when deleted. */
export interface JobRow { _id: string; status: JobStatus; campaign: { _id: string; title: string } | null; creator: { _id: string; name: string } | null; brand: { _id: string; name: string } | null; createdAt: string; tracker?: TrackerSummary | null }

// ---- Work tracker (read-only here: the creator plans it in the app, the brand approves it) ----

export type TrackerStatus = 'draft' | 'pending_approval' | 'changes_requested' | 'active' | 'completed' | 'archived';
export type TrackerHealth = 'completed' | 'on_track' | 'due_soon' | 'overdue';
export type MilestoneStatus = 'upcoming' | 'in_progress' | 'submitted' | 'changes_requested' | 'approved';
/** A job's tracker in brief, on each job row. `health` is null until the brand approves the plan. */
export interface TrackerSummary {
  status: TrackerStatus; progressPct: number; health: TrackerHealth | null; total: number;
  awaitingReview: number; pendingExtensions?: number; overdue: number; nextTitle: string | null; nextDueDay: string | null;
}
export interface TrackerMilestone {
  _id: string; order: number; title: string; description: string | null; deliverableRef: string | null;
  /** 'YYYY-MM-DD' IST days. `originalDueDay` is the day the brand first agreed to. */
  dueDay: string; originalDueDay: string; status: MilestoneStatus;
  health: 'done' | 'on_track' | 'due_soon' | 'overdue'; daysLeft: number; beyondCampaignEnd: boolean;
  submission: { note: string | null; links: string[]; submittedAt: string } | null;
  brandComment: string | null; approvedAt: string | null;
  extensionRequest: {
    proposedDay: string; previousDueDay: string; reason: string; requestedAt: string;
    status: 'pending' | 'accepted' | 'declined' | 'withdrawn'; respondedAt: string | null; responseNote: string | null;
  } | null;
}
export interface TrackerActivity { at: string; actorRole: 'brand' | 'creator' | 'system'; action: string; milestoneId?: string; note?: string }
export interface TrackerView {
  _id: string; status: TrackerStatus; brandFeedback: string | null; submittedAt: string | null; approvedAt: string | null;
  milestones: TrackerMilestone[]; progressPct: number; health: TrackerHealth | null; campaignEndDay: string | null;
  /** Newest first. */
  activity: TrackerActivity[];
}
/** A creator's on-time record across their agreed plans. Internal to ops: never shown to brands or creators. */
export interface DeliveryStats {
  plans: number; steps: number; delivered: number; onTime: number; late: number; overdueNow: number; moved: number;
  onTimePct: number | null; avgDaysLate: number | null;
}
/** `GET /admin/jobs/:id` */
export interface JobDetail {
  job: JobRow & { completedAt: string | null; cancelledAt: string | null; cancelledBy: 'brand' | 'creator' | null; cancellationReason: string | null };
  tracker: TrackerView | null;
  creatorDelivery: DeliveryStats;
}
export interface CampaignDetail {
  campaign: { _id: string; title: string; niche?: string; about?: string; budgetMin?: number; budgetMax?: number; startDate?: string; endDate?: string; deliverables?: string[]; city?: string; pincode?: string; status: CampaignStatus; moderationHidden?: boolean; createdAt: string; adminClosed: AdminClosed | null; applicationsClosed?: boolean };
  brand: { _id: string; name: string } | null;
  applicationCounts: { pending: number; accepted: number; rejected: number; hired: number };
  jobs: JobRow[]; reports: AccountReportRow[]; history: AdminActionView[];
}

export type ReportStatus = 'pending' | 'reviewing' | 'resolved' | 'dismissed';
export type ReportResolution = 'none' | 'hidden' | 'account_suspended' | 'warning';
export type ReportTargetType = 'profile' | 'campaign' | 'media' | 'review' | 'message';
export type ModerationAction = 'reviewing' | 'dismiss' | 'warn' | 'hide' | 'restore' | 'suspend' | 'unsuspend';
/** `reporter` / `subject` are null when that account is deleted. */
export interface ReportPerson { _id: string; role: 'creator' | 'brand'; name: string }
/** `GET /moderation/reports` (enveloped). `snapshot` is user-written text: render it as text only. */
export interface ModerationReport {
  _id: string; reason: string; details?: string; snapshot?: string; status: ReportStatus; resolution: ReportResolution;
  targetType: ReportTargetType; targetId: string; mediaUrl?: string; createdAt: string;
  reporter: ReportPerson | null; subject: ReportPerson | null;
}

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
/** `GET /admin/tickets`. `user` is null when that account is deleted. */
export interface TicketRow { _id: string; subject: string; status: TicketStatus; userRole: 'creator' | 'brand'; user: { _id: string; name: string } | null; createdAt: string; updatedAt: string }
export interface TicketView {
  _id: string; subject: string; description: string; attachments?: string[]; status: TicketStatus; userRole: 'creator' | 'brand'; createdAt: string;
  notes: { text: string; at: string; admin: { _id: string; name: string } | null }[];
}
/** `GET /admin/tickets/:id`. */
export interface TicketDetail {
  ticket: TicketView;
  user: { _id: string; role: 'creator' | 'brand'; name: string; email?: string; phoneNumber?: string } | null;
  history: AdminActionView[];
}

/** `GET /admin/settings/connects`: whole numbers 0-10000 (applicationCost and applicationCostFirst at least 1). */
export interface ConnectsConfig {
  applicationCost: number; applicationCostFirst: number; applicationCostFirstCount: number; signupGrant: number;
  instagramGrant: number; youtubeGrant: number; monthlyRefill: number; balanceCeiling: number;
}
/** `GET /admin/settings/profile-photo`: when on, onboarding cannot finish without a profile photo or brand logo. */
export type ProfilePhotoPrompt = 'off' | 'soft' | 'hard';
/** `GET/PATCH /admin/settings/tracker`. `serverEnabled` is the TRACKER_ENABLED env switch, which overrides both. */
export interface TrackerSettings { showInApp: boolean; sendReminders: boolean }
export interface TrackerSettingsResponse { config: TrackerSettings; serverEnabled: boolean }
export interface ProfilePhotoPolicy {
  enforceOnboarding: boolean;
  /** Onboarded accounts without a picture: off, soft (once a day, can be put off) or hard (until they add one). */
  existingUsersPrompt: ProfilePhotoPrompt;
  /** ISO date shown in the soft prompt ("required from …"), or null. */
  hardFrom: string | null;
  /** Applying (creators) and publishing or reopening campaigns (brands) need a picture. */
  requireForActions: boolean;
}
export interface Niche { _id: string; name: string }
export type BroadcastAudience = 'everyone' | 'creators' | 'brands' | 'creatorsWithoutPhoto' | 'brandsWithoutPhoto';
export type BroadcastStatus = 'queued' | 'sending' | 'sent' | 'failed';
/** `GET /admin/broadcasts`. `admin` is null when the sender is deleted. */
export interface BroadcastRow {
  _id: string; admin: { _id: string; name: string } | null; audience: BroadcastAudience; title: string; body: string;
  status: BroadcastStatus; recipients: number; delivered: number; createdAt: string;
}
/** `POST /admin/broadcasts` body: title up to 100, body up to 300, `clientKey` a UUID (one per form). */
export interface SendBroadcastInput { audience: BroadcastAudience; title: string; body: string; clientKey: string }

/** `GET /admin/stats`. `signupsByDay` is 30 IST days, oldest first. */
export interface Stats {
  creators: { total: number; new30d: number };
  brands: { total: number; new30d: number };
  signupsByDay: { day: string; creators: number; brands: number }[];
  campaigns: { draft: number; active: number; closed: number; completed: number };
  applications30d: number;
  jobs: { hired: number; in_progress: number; completion_pending: number; completed: number; cancelled: number };
  connects30d: { earned: number; spent: number };
  vouchersRedeemed30d: number;
  openTickets: number;
  pendingReports: number;
}

// ---- Scouts (field team) ----
export type ScoutStatus = 'active' | 'disabled';
/** How far a scout's brands got. `deleted` brands are counted apart and kept out of the rest. */
export interface ScoutCounts { signedUp: number; onboarded: number; firstCampaign: number; firstJob: number; deleted: number }
export interface Scout { _id: string; name: string; phone: string; email: string | null; city: string | null; code: string; status: ScoutStatus; createdAt: string }
export interface ScoutWithCounts extends Scout { counts: ScoutCounts }
export interface ScoutListResponse { scouts: ScoutWithCounts[]; month: string | null }
export interface ScoutResponse { scout: ScoutWithCounts; month: string | null }
export interface CreateScoutInput { name: string; phone: string; email?: string; city?: string }
export interface UpdateScoutInput { name?: string; phone?: string; email?: string | null; city?: string | null; status?: ScoutStatus }
export type ScoutSource = 'onboarding' | 'settings' | 'ops';
export interface ScoutBrandRow {
  _id: string; name?: string; username?: string; city?: string; phoneNumber?: string;
  onboardingComplete?: boolean; deletedAccount?: boolean; createdAt: string;
  attributedAt: string; source: ScoutSource; hasCampaign: boolean; hasJob: boolean;
}
export interface ScoutBrandsPage { brands: ScoutBrandRow[]; total: number; page: number; limit: number }
export interface ScoutChange {
  _id: string; createdAt: string; reason?: string;
  fromScoutId: { _id: string; name: string; code: string } | null;
  toScoutId: { _id: string; name: string; code: string } | null;
  adminId: { _id: string; name: string } | null;
}
export interface BrandScoutResponse {
  scout: Scout | null;
  attribution: { code: string; source: ScoutSource; attributedAt: string } | null;
  history: ScoutChange[];
}

// ---- Scout attendance (Start day / End day): services/scout-shift.service.ts ----
export interface Shift {
  _id: string; startedAt: string; endedAt: string | null; open: boolean;
  endedBy: 'scout' | 'auto' | 'admin' | null; edited: boolean; note: string | null; minutes: number;
}
/** `GET /scout/me`'s `today`, and the answer of `POST /scout/shift/start` and `/end` (as `today`). */
export interface ShiftToday { day: string; open: Shift | null; shifts: Shift[]; workedMinutes: number }
export interface FieldMe { scout: { _id: string; name: string; phone: string; city: string | null; code: string }; today: ShiftToday; work: { visits: number; calls: number } }
export interface AttendanceDay { day: string; firstStart: string; lastEnd: string | null; minutes: number; open: boolean; autoClosed: boolean; shifts: Shift[] }
/** `GET /scout/shifts?month=` and `GET /admin/scouts/:id/shifts?month=` */
export interface ShiftMonth { month: string; days: AttendanceDay[]; daysWorked: number; totalMinutes: number }
export interface ScoutBrief { _id: string; name: string; code: string; city: string | null; phone: string; status: ScoutStatus }
export type LiveState = 'on_shift' | 'ended' | 'not_started';
/** `GET /admin/scouts/live` */
export interface LiveBoard {
  day: string;
  rows: {
    scout: ScoutBrief; canSignIn: boolean; state: LiveState; onShiftSince: string | null; firstStart: string | null; lastEnd: string | null;
    workedMinutes: number; shifts: number; work: TodayWork;
  }[];
  counts: { onShift: number; ended: number; notStarted: number; visits: number; calls: number };
}
/** `GET /admin/scouts/attendance?month=` */
export interface AttendanceReport {
  month: string;
  scouts: {
    scout: ScoutBrief; daysWorked: number; totalMinutes: number; avgMinutes: number; autoClosedDays: number;
    visits: number; calls: number; converted: number; outcomes: Partial<Record<ActivityOutcome, number>>;
  }[];
}
/** `PATCH /admin/scouts/shifts/:id`: ISO times inside the shift's own IST day. */
export interface EditShiftInput { startedAt?: string; endedAt?: string; note?: string | null }
export interface ScoutAccount { _id: string; email: string; disabled: boolean; createdAt: string }
/** `GET /admin/scouts/:id/account` */
export interface ScoutAccountResponse { account: ScoutAccount | null }

// ---- Field leads ----

export type LeadKind = 'brand' | 'location';
export type LeadAction = 'visit' | 'call';
export type LeadPriority = 'normal' | 'high';
export type LeadStatus = 'new' | 'in_progress' | 'follow_up' | 'converted' | 'not_interested' | 'dropped';
export type ActivityKind = 'visit' | 'call';
export type ActivityOutcome = 'interested' | 'follow_up' | 'converted' | 'not_interested' | 'not_reachable' | 'wrong_details';
export type LeadBucket = 'todo' | 'follow_up' | 'done';

export interface Lead {
  _id: string;
  name: string;
  kind: LeadKind;
  action: LeadAction;
  priority: LeadPriority;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  dueDate: string | null;
  assignedTo: { _id: string; name: string; code: string } | null;
  assignedAt: string | null;
  status: LeadStatus;
  followUpAt: string | null;
  convertedAt: string | null;
  convertedBy: 'scout' | 'admin' | 'auto' | null;
  brandId: string | null;
  activityCount: number;
  lastActivityAt: string | null;
  lastOutcome: ActivityOutcome | null;
  source: 'manual' | 'import' | 'scout';
  /** The scout who added it, for source 'scout'. Admin answers only. */
  addedBy: { _id: string; name: string; code: string } | null;
  importId: string | null;
  createdAt: string;
}
export interface LeadActivity {
  _id: string;
  leadId: string;
  scout: { _id: string; name: string; code: string } | null;
  kind: ActivityKind;
  outcome: ActivityOutcome;
  note: string | null;
  followUpAt: string | null;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  photoUrl: string | null;
  createdAt: string;
}
/** `GET /admin/scout-leads` */
export interface LeadListResponse { leads: Lead[]; total: number; page: number; limit: number; counts: Partial<Record<LeadStatus, number>> }
/** `GET /admin/scout-leads/:id` and `GET /scout/leads/:id` */
export interface LeadDetail { lead: Lead; activities: LeadActivity[]; /** Scout's own view: they may still edit it. */ canEdit?: boolean; brand?: { _id: string; name: string | null; username: string | null } | null }
/** `POST` and `PATCH /admin/scout-leads`: '' or null clears an optional field on edit. */
export interface LeadInput {
  name?: string;
  kind?: LeadKind;
  action?: LeadAction;
  priority?: LeadPriority;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  area?: string | null;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  notes?: string | null;
  dueDate?: string | null;
  status?: LeadStatus;
  followUpAt?: string | null;
  assignedTo?: string;
}
/** `POST /scout/leads`: the new lead, or the one already on the scout's list for the same place. */
export interface AddedLead { lead: Lead | null; duplicate: { _id: string; name: string } | null }
/** `GET /scout/leads?list=` */
export interface MyLeads { bucket: LeadBucket; leads: Lead[]; counts: Record<LeadBucket, number> }
/** `POST /scout/leads/:id/activity` */
export interface ActivityInput {
  kind: ActivityKind;
  outcome: ActivityOutcome;
  note?: string;
  followUpAt?: string;
  lat?: number;
  lng?: number;
  accuracyM?: number;
  photoUrl?: string;
}

// ---- Lead import ----

/** One spreadsheet row as sent to the server: text cells under the template's keys, and its sheet row number. */
export interface ImportRow {
  row: number;
  name?: string; kind?: string; action?: string; priority?: string; contactName?: string; phone?: string; email?: string;
  address?: string; area?: string; city?: string; lat?: string; lng?: string; notes?: string; dueDate?: string; scout?: string;
}
export type ImportDuplicate = { of: 'file'; row: number } | { of: 'lead'; leadId: string; name: string; status: LeadStatus };
export interface CheckedImportRow {
  row: number;
  errors: string[];
  duplicate: ImportDuplicate | null;
  lead: {
    name: string; kind: LeadKind; action: LeadAction; priority: LeadPriority; phone: string | null; area: string | null; city: string | null;
    hasPin: boolean; dueDate: string | null; scout: { _id: string; name: string; code: string } | null;
  } | null;
}
/** `POST /admin/scout-leads/import/preview` */
export interface ImportPreview { rows: CheckedImportRow[]; counts: { total: number; ready: number; errors: number; duplicates: number } }
export interface LeadImport {
  _id: string; fileName: string | null; createdAt: string; createdBy: string | null; rows: number; created: number;
  skippedErrors: number; skippedDuplicates: number; undoneAt: string | null; removed: number | null; kept: number | null;
}

// ---- Field tracking ----

/** A scout's visits and calls today, on the live board. */
export interface TodayWork {
  visits: number;
  calls: number;
  last: { at: string; kind: ActivityKind; outcome: ActivityOutcome; leadId: string; leadName: string | null } | null;
  /** Today's visits in order on Google Maps, or null with none located. */
  routeUrl: string | null;
}
/** `GET /admin/scouts/activity?day=` */
export interface ActivityFeed {
  day: string;
  activities: {
    _id: string; at: string; kind: ActivityKind; outcome: ActivityOutcome; note: string | null;
    scout: { _id: string; name: string; code: string } | null; lead: { _id: string; name: string | null };
    lat: number | null; lng: number | null; distanceM: number | null; photoUrl: string | null;
  }[];
}
/** `GET /admin/scouts/:id/performance?month=` */
export interface ScoutPerformance {
  month: string; daysWorked: number; totalMinutes: number; visits: number; calls: number; converted: number;
  outcomes: Partial<Record<ActivityOutcome, number>>; openLeads: number; overdueFollowUps: number;
}
