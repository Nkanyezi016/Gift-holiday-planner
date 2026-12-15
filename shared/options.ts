/** Fixed vocabularies. Kept in one place so forms, filters and the idea engine agree. */

export const RELATIONSHIPS = [
  'Partner', 'Mother', 'Father', 'Sister', 'Brother', 'Daughter', 'Son', 'Grandmother', 'Grandfather',
  'Aunt', 'Uncle', 'Cousin', 'Niece', 'Nephew', 'Friend', 'Colleague', 'Teacher', 'Neighbour', 'Pet', 'Other',
] as const;

export const AGE_GROUPS = ['Baby (0–3)', 'Child (4–12)', 'Teen (13–19)', 'Young adult (20–35)', 'Adult (36–59)', 'Senior (60+)'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export const CATEGORIES = [
  'Books & stationery', 'Beauty & self-care', 'Fashion & accessories', 'Tech & gadgets', 'Home & kitchen',
  'Food & drink', 'Experiences', 'Hobbies & crafts', 'Sport & outdoors', 'Toys & games', 'Music & film',
  'Travel', 'Handmade & personal', 'Gift vouchers', 'Other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_ART: Record<string, string> = {
  'Books & stationery': 'books', 'Beauty & self-care': 'beauty', 'Fashion & accessories': 'fashion',
  'Tech & gadgets': 'tech', 'Home & kitchen': 'home', 'Food & drink': 'food', Experiences: 'ticket',
  'Hobbies & crafts': 'hobby', 'Sport & outdoors': 'sport', 'Toys & games': 'toys', 'Music & film': 'music',
  Travel: 'travel', 'Handmade & personal': 'handmade', 'Gift vouchers': 'voucher', Other: 'gift_lavender',
};

export const PERSONALITIES = [
  'Homebody', 'Adventurous', 'Creative', 'Practical', 'Sentimental', 'Playful', 'Curious', 'Organised',
  'Social', 'Calm', 'Stylish', 'Nurturing', 'Ambitious',
] as const;

export const INTEREST_IDEAS = [
  'Reading', 'Cooking', 'Baking', 'Gardening', 'Skincare', 'Travelling', 'Football', 'Running', 'Yoga',
  'Photography', 'Music', 'Gaming', 'Coffee', 'Tea', 'Wine', 'Braaiing', 'Fashion', 'Art', 'Crafts',
  'Hiking', 'Technology', 'Movies', 'Board games', 'Faith', 'DIY', 'Writing', 'Wellness', 'Cars',
] as const;

export const COLOUR_IDEAS = ['Lavender', 'Blush pink', 'Sage green', 'Navy', 'Powder blue', 'Cream', 'Mustard', 'Burgundy', 'Black', 'White', 'Teal', 'Red'] as const;

export const MEMORY_CATEGORIES = ['Wants', 'Loves', 'Would like to try', 'Needs', 'Size or fit', 'Said in passing'] as const;

export const DELIVERY_METHODS = ['In person', 'Courier', 'Post', 'Collect in store', 'Someone else is taking it', 'Digital'] as const;

export const EVENT_KINDS = ['Celebration', 'Birthday', 'Shopping', 'Delivery', 'Other'] as const;

export const USER_AVATARS = ['puffs', 'fade', 'braids', 'beard', 'wrap', 'long', 'curly', 'bob', 'beanie', 'gran', 'grandpa', 'dog'] as const;

export const AVATAR_LABELS: Record<string, string> = {
  puffs: 'Afro puffs', fade: 'Short fade', braids: 'Braids', beard: 'Beard', wrap: 'Headwrap', long: 'Long hair',
  curly: 'Curls', bob: 'Ginger bob', beanie: 'Beanie', gran: 'Silver bun and glasses', grandpa: 'Silver beard and glasses', dog: 'Dog',
};
