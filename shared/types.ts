/** Domain types shared by the server and the client. */

export type GiftStatus = 'idea' | 'planned' | 'purchased' | 'wrapped' | 'delivered';
export type PrepStep = 'purchased' | 'paper' | 'wrapped' | 'tag' | 'card' | 'delivered';
export type Prep = Record<PrepStep, boolean>;
export type ReturnStatus = 'none' | 'requested' | 'sent' | 'refunded';

export interface Settings {
  currency: string;
  holidayName: string;
  holidayDate: string;
  budget: number | null;
  shoppingDeadline: string | null;
  deliveryDeadline: string | null;
  categoryBudgets: Record<string, number>;
  theme: 'light' | 'evening' | 'auto';
  useAi: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string;
  isDemo: boolean;
  createdAt: string;
  settings: Settings;
  aiAvailable: boolean;
}

export interface Recipient {
  id: string;
  name: string;
  avatar: string;
  photo: string | null;
  relationship: string;
  /** `YYYY-MM-DD`, or `--MM-DD` when the year is not known. */
  birthday: string | null;
  ageGroup: string | null;
  interests: string[];
  colours: string[];
  brands: string[];
  personality: string[];
  dislikes: string[];
  categories: string[];
  notes: string;
  budget: number | null;
  createdAt: string;
}

export interface Memory {
  id: string;
  recipientId: string;
  text: string;
  category: string | null;
  link: string | null;
  photo: string | null;
  date: string;
  giftId: string | null;
  createdAt: string;
}

export interface Gift {
  id: string;
  recipientId: string | null;
  /** Set when the gift came from a shared planning group. */
  sharedItemId: string | null;
  forLabel: string | null;
  name: string;
  description: string;
  reason: string;
  category: string;
  photo: string | null;
  estimate: number | null;
  actual: number | null;
  link: string | null;
  store: string | null;
  planned: boolean;
  prep: Prep;
  status: GiftStatus;
  purchasedAt: string | null;
  deliveryMethod: string | null;
  trackingRef: string | null;
  expectedDate: string | null;
  returnStatus: ReturnStatus;
  returnBy: string | null;
  wrapNotes: string;
  cardMessage: string;
  personalNotes: string;
  deliveryNotes: string;
  createdAt: string;
}

export interface PlannerEvent {
  id: string;
  title: string;
  date: string;
  kind: string;
}

export interface Activity {
  id: string;
  kind: string;
  text: string;
  createdAt: string;
}

export interface RejectedIdea {
  id: string;
  recipientId: string;
  name: string;
}

export interface Planner {
  recipients: Recipient[];
  memories: Memory[];
  gifts: Gift[];
  events: PlannerEvent[];
  activity: Activity[];
  rejected: RejectedIdea[];
  santaDates: { id: string; title: string; date: string }[];
}

export interface Suggestion {
  name: string;
  description: string;
  estimate: number | null;
  reason: string;
  category: string;
  link: string | null;
  linkLabel: string | null;
}

export interface SuggestionResult {
  source: 'library' | 'claude';
  notice: string | null;
  suggestions: Suggestion[];
  exhausted: boolean;
}

// --- Secret Santa ---------------------------------------------------------

export interface SantaParticipant {
  id: string;
  name: string;
  avatar: string;
  wishlist: string;
  claimed: boolean;
  revealed: boolean;
  isMe: boolean;
}

export interface SantaGroup {
  id: string;
  name: string;
  exchangeDate: string | null;
  spendLimit: number | null;
  currency: string;
  note: string;
  inviteCode: string;
  drawnAt: string | null;
  isOwner: boolean;
  /** The signed-in user's own private reveal token, when they take part. */
  myToken: string | null;
  participants: SantaParticipant[];
  exclusions: { id: string; a: string; b: string }[];
}

export interface SantaInvite {
  groupName: string;
  hostName: string;
  exchangeDate: string | null;
  spendLimit: number | null;
  currency: string;
  drawn: boolean;
  participants: { id: string; name: string; avatar: string; claimed: boolean }[];
}

export interface SantaReveal {
  groupName: string;
  exchangeDate: string | null;
  spendLimit: number | null;
  currency: string;
  note: string;
  drawn: boolean;
  revealed: boolean;
  me: { name: string; avatar: string; wishlist: string };
  match: { name: string; avatar: string; wishlist: string } | null;
}

// --- Shared planning ------------------------------------------------------

export type ClaimStatus = 'open' | 'claimed' | 'purchased';

export interface SharedMember {
  userId: string;
  name: string;
  avatar: string;
  isOwner: boolean;
}

export interface SharedPerson {
  id: string;
  name: string;
  avatar: string;
  photo: string | null;
  relationship: string;
  birthday: string | null;
  details: Partial<Record<ShareableField, string[]>>;
  wishlist: string;
  sharedBy: string;
  hiddenFrom: string[];
}

export type ShareableField = 'interests' | 'colours' | 'brands' | 'personality' | 'dislikes' | 'categories';

export interface SharedItem {
  id: string;
  personId: string;
  name: string;
  note: string;
  link: string | null;
  category: string;
  estimate: number | null;
  addedBy: string;
  assignedTo: string | null;
  claimedBy: string | null;
  status: ClaimStatus;
}

export interface SharedComment {
  id: string;
  personId: string | null;
  itemId: string | null;
  userId: string;
  text: string;
  createdAt: string;
}

export interface SharedGroupSummary {
  id: string;
  name: string;
  description: string;
  isOwner: boolean;
  members: SharedMember[];
  people: number;
  total: number;
  claimed: number;
  purchased: number;
}

export interface SharedGroup {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  isOwner: boolean;
  members: SharedMember[];
  people: SharedPerson[];
  items: SharedItem[];
  comments: SharedComment[];
}
