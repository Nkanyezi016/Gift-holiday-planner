import { addDays, today } from '../shared/dates.ts';
import { emptyPrep, setStep } from '../shared/status.ts';
import type { Gift, PrepStep, Recipient, Settings } from '../shared/types.ts';
import type { Db } from './db.ts';

/** Invented people and gifts, dated around today so the app looks lived in. */
export function addSampleData(db: Db, userId: string): void {
  const t = today();
  const at = (daysAgo: number, hour = 12) => `${addDays(t, -daysAgo)}T${String(hour).padStart(2, '0')}:00:00.000Z`;
  const bornOn = (age: number, inDays: number) => `${Number(addDays(t, inDays).slice(0, 4)) - age}${addDays(t, inDays).slice(4)}`;

  const person = (p: Partial<Recipient> & { name: string }) =>
    db.insert('recipients', {
      avatar: 'puffs', relationship: 'Friend', interests: [], colours: [], brands: [], personality: [], dislikes: [], categories: [], notes: '', createdAt: at(60), userId, ...p,
    });
  const lerato = person({
    name: 'Lerato', avatar: 'braids', relationship: 'Sister', birthday: bornOn(28, 19), interests: ['Reading', 'Skincare', 'Travelling'],
    colours: ['Sage green', 'Cream'], brands: ['Woolworths', 'Exclusive Books'], personality: ['Homebody', 'Curious', 'Sentimental'], dislikes: ['Strong perfume'], categories: ['Books & stationery', 'Beauty & self-care'], budget: 900,
    notes: 'Opens presents slowly and keeps the paper. Worth wrapping properly.',
  });
  const gogo = person({
    name: 'Gogo Nomsa', avatar: 'wrap', relationship: 'Grandmother', birthday: '--03-08', ageGroup: 'Senior (60+)', interests: ['Gardening', 'Tea', 'Faith'], colours: ['Burgundy', 'Mustard'],
    personality: ['Nurturing', 'Calm'], categories: ['Home & kitchen', 'Handmade & personal'], budget: 600, notes: 'Small hands: size S gloves.',
  });
  const papa = person({
    name: 'Papa', avatar: 'grandpa', relationship: 'Father', birthday: '--09-14', ageGroup: 'Senior (60+)', interests: ['Braaiing', 'Music', 'DIY'], colours: ['Navy'], brands: ['Builders'],
    personality: ['Practical', 'Social'], dislikes: ['Novelty socks'], budget: 800,
  });
  const thabo = person({
    name: 'Thabo', avatar: 'fade', relationship: 'Partner', birthday: '--06-30', ageGroup: 'Young adult (20–35)', interests: ['Football', 'Coffee', 'Photography'], colours: ['Black', 'Teal'],
    personality: ['Adventurous', 'Creative'], categories: ['Experiences', 'Hobbies & crafts'], budget: 1500,
  });
  const zoe = person({
    name: 'Zoë', avatar: 'bob', relationship: 'Niece', birthday: bornOn(9, 41), interests: ['Art', 'Dancing', 'Science'], colours: ['Lavender'], personality: ['Playful', 'Creative'], budget: 350,
  });
  const kea = person({ name: 'Kea', avatar: 'curly', relationship: 'Friend', ageGroup: 'Young adult (20–35)', interests: ['Hiking', 'Coffee', 'Board games'], personality: ['Social', 'Adventurous'], budget: 400 });

  const memory = (recipientId: string, text: string, daysAgo: number, category: string | null, giftId?: string) =>
    db.insert('memories', { userId, recipientId, text, category, date: addDays(t, -daysAgo), giftId, createdAt: at(daysAgo) });

  const gift = (g: Partial<Gift> & { name: string; category: string }, steps: PrepStep[] | 'idea', daysAgo: number) => {
    let p = { planned: steps !== 'idea', prep: emptyPrep() };
    if (steps !== 'idea') for (const s of steps) p = setStep(p, s, true);
    return db.insert('gifts', { ...g, ...p, userId, purchasedAt: p.prep.purchased ? addDays(t, -Math.max(0, daysAgo - 2)) : null, createdAt: at(daysAgo) });
  };
  const kindle = gift({ name: 'Kindle cover in sage green', category: 'Tech & gadgets', recipientId: lerato, estimate: 420, reason: 'She wants to read more on the train.', store: 'Takealot' }, [], 6);
  gift({ name: 'Hydrating skincare trio', category: 'Beauty & self-care', recipientId: lerato, estimate: 450, actual: 429, store: 'Clicks', returnBy: addDays(t, 24) }, ['wrapped', 'tag'], 12);
  gift({ name: 'Gardener’s tool set with gloves', category: 'Hobbies & crafts', recipientId: gogo, estimate: 480, actual: 515, store: 'Garden centre', cardMessage: 'For every spinach leaf you ever made me pick.' }, ['wrapped', 'tag', 'card'], 15);
  gift({ name: 'Braai master toolkit', category: 'Home & kitchen', recipientId: papa, estimate: 700, actual: 680, store: 'Builders', expectedDate: addDays(t, 3), deliveryMethod: 'Courier', trackingRef: 'DEMO-4821' }, ['purchased'], 8);
  const camera = gift({ name: 'Beginner’s photography workshop', category: 'Experiences', recipientId: thabo, estimate: 1150, reason: 'He keeps borrowing your phone for the good light.' }, [], 5);
  gift({ name: 'Pour-over coffee set', category: 'Food & drink', recipientId: thabo, estimate: 520 }, 'idea', 4);
  gift({ name: 'Watercolour set with cotton paper', category: 'Hobbies & crafts', recipientId: zoe, estimate: 320, actual: 299, store: 'Art shop' }, ['purchased', 'paper'], 9);
  gift({ name: 'Board game for game night', category: 'Toys & games', recipientId: kea, estimate: 390 }, [], 3);
  gift({ name: 'Insulated travel cup', category: 'Home & kitchen', recipientId: kea, estimate: 280 }, 'idea', 3);

  memory(lerato, 'She mentioned wanting a Kindle.', 48, 'Wants', kindle);
  memory(lerato, 'Saved a photo of a linen robe. “One day.”', 20, 'Loves');
  memory(lerato, 'Wants to try that rose face oil her friend uses.', 9, 'Would like to try');
  memory(gogo, 'Her old secateurs are rusted shut.', 70, 'Needs');
  memory(gogo, 'Still talks about the honeybush tea from the farm stall.', 31, 'Loves');
  memory(papa, 'Humming along to Hugh Masekela the whole drive home.', 26, 'Loves');
  memory(thabo, 'He has been wanting to learn photography.', 40, 'Would like to try', camera);
  memory(thabo, 'He loves Arsenal. Never schedule anything on match day.', 90, 'Loves');
  memory(zoe, 'Asked me why the sky is blue, then why not purple.', 14, 'Said in passing');

  db.insert('events', { userId, title: 'Family lunch at Gogo’s', date: addDays(t, 6), kind: 'Celebration' });

  const log: [string, string, number, number][] = [
    ['recipient', 'Added Kea to your recipients', 9, 9], ['purchased', 'Purchased Braai master toolkit for Papa', 6, 11], ['planned', 'Planned Beginner’s photography workshop for Thabo', 5, 16],
    ['memory', 'Saved a memory about Lerato', 4, 8], ['ready', 'Gardener’s tool set with gloves is ready to give', 2, 18], ['idea', 'Saved an idea for Kea: Insulated travel cup', 1, 10],
  ];
  for (const [kind, text, days, hour] of log) db.insert('activity', { userId, kind, text, createdAt: at(days, hour) });

  const row = db.get<{ settings: Settings }>('SELECT settings FROM users WHERE id = ?', userId)!;
  db.update('users', userId, { settings: { ...row.settings, budget: row.settings.budget ?? 5000, categoryBudgets: { Experiences: 1200, 'Home & kitchen': 1100, ...row.settings.categoryBudgets } } });
}
