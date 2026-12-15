import type { Category } from './options.ts';

/**
 * MPHO's own gift library. Prices are rough guides in rand, not quotes.
 * `tags` are matched against a recipient's interests, memories and dislikes.
 */
export interface LibraryGift {
  name: string;
  description: string;
  price: [number, number];
  category: Category;
  tags: string[];
  traits: string[];
  /** Indexes into AGE_GROUPS. */
  ages: number[];
  /** Only suggested for these relationships, when set. */
  only?: string[];
  /** Comes in different colours, so a favourite colour is worth mentioning. */
  colour?: boolean;
}

const GROWN = [3, 4, 5];
const TEEN_UP = [2, 3, 4, 5];
const KID = [1];
const ALL = [1, 2, 3, 4, 5];

type Row = [string, string, number, number, Category, string, string, number[], Partial<LibraryGift>?];

const ROWS: Row[] = [
  // Reading and writing
  ['Kindle e-reader', 'A light, glare-free reader that holds a whole bookshelf.', 2400, 3800, 'Tech & gadgets', 'reading books kindle e-reader ereader travelling', 'Homebody Curious', TEEN_UP],
  ['Book-lover’s evening box', 'A novel picked for them, a candle, good tea and a page marker, boxed together.', 380, 620, 'Books & stationery', 'reading books tea novels wellness', 'Homebody Calm Sentimental', TEEN_UP],
  ['Signed or first-edition copy of a favourite', 'Hunt down a special edition of the book they always go back to.', 450, 1500, 'Books & stationery', 'reading books novels writing literature', 'Sentimental Curious', GROWN],
  ['Clip-on reading light and linen book sleeve', 'Warm light for late chapters and a sleeve to keep the cover safe in a bag.', 250, 420, 'Books & stationery', 'reading books travelling novels', 'Practical Homebody', TEEN_UP, { colour: true }],
  ['Leather-bound journal with a good pen', 'Heavy paper and a pen that makes them want to write.', 320, 750, 'Books & stationery', 'writing journaling journal faith reading stationery', 'Sentimental Organised Creative Calm', TEEN_UP, { colour: true }],
  ['Undated planner set', 'A planner, tabs and fine-liners for someone who loves a fresh start.', 280, 520, 'Books & stationery', 'stationery planning studying journaling', 'Organised Ambitious', TEEN_UP, { colour: true }],
  ['Audiobook subscription, three months', 'Stories for the commute, the kitchen and long drives.', 350, 600, 'Gift vouchers', 'reading books audiobooks podcasts travelling', 'Curious Practical', TEEN_UP],
  ['Illustrated storybook with their name in it', 'A personalised adventure where they are the main character.', 280, 450, 'Books & stationery', 'reading books stories', 'Curious Playful', [0, 1]],

  // Beauty, skincare, wellness
  ['Hydrating skincare trio', 'Cleanser, serum and moisturiser in one considered routine.', 350, 850, 'Beauty & self-care', 'skincare beauty wellness self-care', 'Stylish Calm', TEEN_UP],
  ['Travel-size skincare pouch', 'Their routine in cabin-friendly bottles, in a pouch worth keeping.', 280, 490, 'Beauty & self-care', 'skincare travelling beauty self-care', 'Organised Adventurous Stylish', TEEN_UP, { colour: true }],
  ['Discovery set of perfumes', 'Small vials of several scents, so they choose the one they love.', 400, 950, 'Beauty & self-care', 'perfume fragrance scent cologne beauty', 'Stylish Curious', TEEN_UP],
  ['Silk pillowcase and sleep mask', 'Kinder to skin and hair, and very hard to give back.', 350, 800, 'Beauty & self-care', 'skincare wellness sleep self-care hair beauty', 'Calm Homebody Stylish', GROWN, { colour: true }],
  ['Satin-lined bonnet and hair oil set', 'Protects braids, curls and locs overnight.', 220, 420, 'Beauty & self-care', 'hair haircare beauty self-care natural', 'Stylish Practical', TEEN_UP, { colour: true }],
  ['Bath soak and rooibos body set', 'Salts, body butter and a brush for a proper evening off.', 260, 480, 'Beauty & self-care', 'wellness self-care skincare bath spa', 'Calm Nurturing', GROWN],
  ['Massage or spa voucher', 'An hour where nobody needs anything from them.', 600, 1400, 'Experiences', 'wellness spa massage self-care relaxation', 'Nurturing Calm Ambitious', GROWN],
  ['Grooming kit in a canvas roll', 'Beard oil, comb, balm and a razor that will last.', 380, 780, 'Beauty & self-care', 'grooming beard shaving self-care', 'Stylish Practical', GROWN, { only: ['Partner', 'Father', 'Brother', 'Son', 'Grandfather', 'Uncle', 'Friend', 'Cousin', 'Nephew', 'Colleague', 'Other'] }],

  // Travel
  ['Scratch-off world map', 'A print they fill in one trip at a time.', 280, 480, 'Travel', 'travelling travel maps adventure', 'Adventurous Curious Sentimental', TEEN_UP],
  ['Packing cubes and passport wallet', 'Neat luggage, and one place for every document.', 350, 650, 'Travel', 'travelling travel packing', 'Organised Practical Adventurous', TEEN_UP, { colour: true }],
  ['Weekender bag', 'The right size for two nights away and the overhead locker.', 700, 1800, 'Travel', 'travelling travel weekend fashion', 'Adventurous Stylish', GROWN, { colour: true }],
  ['Travel journal with a pocket for tickets', 'Space for the story, and for the boarding pass that goes with it.', 220, 400, 'Travel', 'travelling writing travel journaling photography', 'Sentimental Adventurous Creative', TEEN_UP],
  ['Night away for two', 'A guesthouse within driving distance, dates left open.', 1400, 3500, 'Experiences', 'travelling weekend getaway hiking nature', 'Adventurous Calm', GROWN, { only: ['Partner', 'Mother', 'Father', 'Grandmother', 'Grandfather', 'Sister', 'Brother', 'Daughter', 'Son'] }],
  ['Power bank and universal adaptor', 'For airports, load-shedding and long days out.', 400, 900, 'Tech & gadgets', 'travelling technology travel gadgets hiking', 'Practical Adventurous Organised', TEEN_UP],

  // Cooking, baking, braai, food
  ['Cast-iron skillet', 'Heavy, honest and better every year.', 450, 1100, 'Home & kitchen', 'cooking kitchen braaiing food', 'Practical Homebody Nurturing', GROWN],
  ['Regional cookbook and a spice collection', 'New recipes, with the spices to start tonight.', 420, 780, 'Food & drink', 'cooking food spices kitchen recipes', 'Curious Nurturing Homebody', GROWN],
  ['Cooking class for two', 'Pasta, sushi or Cape Malay: an evening they eat at the end of.', 900, 1900, 'Experiences', 'cooking food baking classes', 'Social Curious Creative', GROWN],
  ['Baker’s upgrade set', 'A proper whisk, silicone mats, piping tips and good vanilla.', 350, 700, 'Home & kitchen', 'baking cakes kitchen cooking', 'Creative Nurturing', TEEN_UP, { colour: true }],
  ['Decorating kit and edible sprinkles', 'Everything for a very serious biscuit afternoon.', 180, 350, 'Food & drink', 'baking cakes sweets crafts', 'Playful Creative', [1, 2]],
  ['Braai master toolkit', 'Long tongs, a good grid brush and a thermometer, in a roll.', 450, 950, 'Home & kitchen', 'braaiing braai grilling meat cooking outdoors', 'Social Practical', GROWN],
  ['Hand-labelled braai rubs and sauces', 'A box of small-batch rubs, chutneys and hot sauce.', 220, 450, 'Food & drink', 'braaiing braai food spicy cooking sauces', 'Social Playful', GROWN],
  ['Recipe book of family dishes', 'Collect recipes from relatives and print them in one book.', 250, 700, 'Handmade & personal', 'cooking baking family recipes food', 'Sentimental Nurturing Homebody', GROWN],
  ['Engraved wooden serving board', 'Their name or a family saying on a board made to be used.', 350, 750, 'Home & kitchen', 'cooking hosting kitchen entertaining braaiing', 'Social Practical Sentimental', GROWN],
  ['Artisan chocolate selection', 'Single-origin bars to taste side by side.', 180, 420, 'Food & drink', 'chocolate sweets food', 'Playful Curious', ALL],
  ['Local preserves and shortbread hamper', 'Jams, honey and something buttery in a basket they will reuse.', 320, 680, 'Food & drink', 'food tea baking honey', 'Nurturing Homebody', GROWN],

  // Coffee, tea, wine
  ['Pour-over coffee set', 'Glass dripper, filters and a bag of fresh local beans.', 420, 900, 'Food & drink', 'coffee kitchen', 'Curious Calm Creative', GROWN],
  ['Coffee subscription, three months', 'A different roastery at the door each month.', 550, 950, 'Food & drink', 'coffee', 'Curious Practical Ambitious', GROWN],
  ['Hand-thrown mug pair', 'Made by a local potter, no two the same.', 280, 520, 'Home & kitchen', 'coffee tea pottery home ceramics', 'Homebody Sentimental Calm', TEEN_UP, { colour: true }],
  ['Loose-leaf tea chest', 'Rooibos, honeybush and a few from further away, with an infuser.', 260, 540, 'Food & drink', 'tea rooibos wellness', 'Calm Homebody Curious', GROWN],
  ['Insulated travel cup', 'Still hot at the other end of the commute.', 280, 600, 'Home & kitchen', 'coffee tea travelling commuting hiking', 'Practical Ambitious', TEEN_UP, { colour: true }],
  ['Wine tasting for two', 'A booked afternoon, cheese board included.', 500, 1200, 'Experiences', 'wine food hosting', 'Social Curious', GROWN],
  ['Case of three estate wines', 'A red, a white and a wildcard from smaller estates.', 450, 1100, 'Food & drink', 'wine hosting food', 'Social', GROWN],

  // Garden and home
  ['Indoor herb garden', 'Basil, mint and thyme for a sunny windowsill.', 250, 480, 'Home & kitchen', 'gardening cooking plants herbs', 'Nurturing Practical Homebody', TEEN_UP],
  ['Gardener’s tool set with gloves', 'Solid hand tools, and gloves that actually fit.', 350, 750, 'Hobbies & crafts', 'gardening plants outdoors garden', 'Practical Nurturing', GROWN],
  ['Statement plant in a ceramic pot', 'Something sculptural and hard to kill.', 320, 700, 'Home & kitchen', 'gardening plants home decor', 'Homebody Calm Stylish', GROWN, { colour: true }],
  ['Fynbos seed and bulb collection', 'Indigenous flowers they will think of you for every spring.', 180, 380, 'Hobbies & crafts', 'gardening plants flowers nature', 'Nurturing Sentimental Calm', GROWN],
  ['Chunky knitted throw', 'The blanket everyone fights over.', 400, 950, 'Home & kitchen', 'home decor reading movies cosy', 'Homebody Calm Nurturing', TEEN_UP, { colour: true }],
  ['Soy candle trio', 'Three quiet scents for three moods.', 250, 520, 'Home & kitchen', 'candles home wellness decor scent', 'Homebody Calm', TEEN_UP],
  ['Framed family photo print', 'One good photograph, printed large and properly framed.', 300, 800, 'Handmade & personal', 'family photography home memories photos', 'Sentimental Nurturing', GROWN],
  ['Digital photo frame', 'The family sends photos from their phones and they simply appear.', 1200, 2600, 'Tech & gadgets', 'family photos photography technology memories', 'Sentimental Nurturing', [4, 5]],
  ['Rechargeable lamp and lantern set', 'Warm light that does not care about load-shedding.', 350, 800, 'Home & kitchen', 'home diy camping reading', 'Practical Homebody', GROWN],

  // Photography, art, crafts
  ['Beginner’s photography workshop', 'A guided morning of learning to see light, camera in hand.', 750, 1600, 'Experiences', 'photography camera art classes', 'Creative Curious Adventurous', TEEN_UP],
  ['Instant camera with film', 'Click, wait, and there it is in your hand.', 1400, 2300, 'Tech & gadgets', 'photography camera travelling memories', 'Playful Creative Social', [2, 3, 4], { colour: true }],
  ['Camera strap and lens-care kit', 'A comfortable strap, cloths and a blower for the bag.', 320, 680, 'Hobbies & crafts', 'photography camera', 'Practical Creative', TEEN_UP, { colour: true }],
  ['Watercolour set with cotton paper', 'Real pigment and real paper make all the difference.', 350, 850, 'Hobbies & crafts', 'art painting drawing crafts', 'Creative Calm', ALL],
  ['Pottery class', 'Clay, a wheel and a slightly wonky bowl to bring home.', 450, 950, 'Experiences', 'art crafts pottery ceramics classes', 'Creative Social Calm', TEEN_UP],
  ['Beading and jewellery kit', 'Glass beads, wire and patterns to start with.', 220, 460, 'Hobbies & crafts', 'crafts jewellery beading art', 'Creative Playful', ALL, { colour: true }],
  ['Crochet or knitting starter basket', 'Soft yarn, hooks and a first project that looks good.', 280, 560, 'Hobbies & crafts', 'crafts knitting crochet sewing', 'Creative Calm Homebody', TEEN_UP, { colour: true }],
  ['Big box of art supplies', 'Paint, pastels, paper and permission to make a mess.', 250, 500, 'Hobbies & crafts', 'art drawing painting crafts colouring', 'Creative Playful', KID],

  // Music and film
  ['Concert or live-show tickets', 'Two seats for something they have been playing on repeat.', 600, 2000, 'Experiences', 'music concerts theatre live dancing', 'Social Playful', TEEN_UP],
  ['Record by an artist they love', 'Vinyl for the turntable, or for the wall.', 350, 750, 'Music & film', 'music vinyl records jazz', 'Sentimental Stylish Calm', TEEN_UP],
  ['Portable Bluetooth speaker', 'Small enough for a bag, loud enough for a garden.', 500, 1600, 'Tech & gadgets', 'music technology braaiing dancing travelling', 'Social Playful Practical', TEEN_UP, { colour: true }],
  ['Noise-cancelling headphones', 'Their own quiet, wherever they are.', 1300, 4500, 'Tech & gadgets', 'music technology travelling podcasts gaming studying', 'Ambitious Calm Homebody', TEEN_UP],
  ['Film night box', 'Cinema vouchers, gourmet popcorn and a blanket.', 280, 550, 'Music & film', 'movies film series cinema', 'Homebody Social Playful', ALL],
  ['Kalimba thumb piano', 'Sounds lovely from the first minute.', 250, 520, 'Music & film', 'music instruments singing', 'Creative Calm Curious', ALL],

  // Sport and outdoors
  ['Arsenal supporter’s scarf and mug', 'For match days, and for every day after a good one.', 350, 650, 'Sport & outdoors', 'arsenal gunners', 'Social Playful', ALL],
  ['Team jersey with their name', 'This season’s shirt for the club they never stop talking about.', 700, 1700, 'Sport & outdoors', 'football soccer rugby cricket sport chiefs pirates springboks liverpool chelsea arsenal sundowns', 'Social Playful', ALL],
  ['Match tickets for two', 'The noise, the anthem and the cold drink at half-time.', 250, 900, 'Experiences', 'football soccer rugby cricket sport chiefs pirates springboks sundowns', 'Social Playful Adventurous', ALL],
  ['Good match ball and pump', 'A proper ball for proper Saturday games.', 280, 650, 'Sport & outdoors', 'football soccer rugby sport', 'Playful Social', [1, 2, 3]],
  ['Running belt and reflective set', 'Phone, keys and safety sorted before sunrise.', 250, 520, 'Sport & outdoors', 'running fitness jogging parkrun sport', 'Ambitious Practical', TEEN_UP],
  ['Fitness tracker', 'Steps, sleep and a gentle nudge to move.', 800, 2400, 'Tech & gadgets', 'running fitness gym technology wellness sport', 'Ambitious Organised', TEEN_UP, { colour: true }],
  ['Cork yoga mat and block', 'Good grip and natural materials.', 450, 950, 'Sport & outdoors', 'yoga pilates wellness fitness meditation', 'Calm Ambitious', TEEN_UP, { colour: true }],
  ['Daypack with a water bladder', 'For the trail that starts too early.', 500, 1200, 'Sport & outdoors', 'hiking outdoors running nature camping', 'Adventurous Practical', TEEN_UP, { colour: true }],
  ['Wild Card for national parks', 'A year of gates opening for them.', 800, 1500, 'Experiences', 'hiking nature outdoors wildlife camping birding travelling', 'Adventurous Curious Calm', GROWN],
  ['Two-person hammock', 'Folds to nothing and hangs almost anywhere.', 380, 750, 'Sport & outdoors', 'camping outdoors hiking nature relaxation', 'Adventurous Calm', TEEN_UP, { colour: true }],
  ['Binoculars and a bird guide', 'A reason to sit very still in the garden.', 650, 1600, 'Sport & outdoors', 'birding nature wildlife hiking outdoors gardening', 'Curious Calm', GROWN],

  // Tech, gaming, DIY, cars
  ['Game store voucher', 'They already know exactly which one.', 200, 800, 'Gift vouchers', 'gaming games playstation xbox technology', 'Playful', [1, 2, 3]],
  ['Wireless controller', 'For the second player who always gets the broken one.', 900, 1600, 'Tech & gadgets', 'gaming games playstation xbox', 'Playful Social', [2, 3, 4], { colour: true }],
  ['Desk light bar and cable kit', 'Tidy cables and better light for long evenings.', 350, 800, 'Tech & gadgets', 'gaming technology studying work gadgets', 'Organised Practical Ambitious', TEEN_UP],
  ['Smart plug and bulb starter set', 'Lights that listen, and a few hours of tinkering.', 400, 900, 'Tech & gadgets', 'technology gadgets home diy', 'Curious Practical', GROWN],
  ['Compact cordless screwdriver set', 'The tool every drawer is missing.', 450, 950, 'Hobbies & crafts', 'diy tools woodwork fixing cars', 'Practical', GROWN],
  ['Car care kit in a bucket', 'Shampoo, wax and microfibre for a slow Sunday.', 320, 650, 'Hobbies & crafts', 'cars motoring driving', 'Practical Organised', GROWN],
  ['Model kit to build', 'Hours of quiet concentration and something to show for it.', 350, 1100, 'Hobbies & crafts', 'cars models building diy crafts planes', 'Curious Calm Organised', ALL],

  // Fashion
  ['Soft wool-blend scarf', 'The one they reach for from May to August.', 250, 600, 'Fashion & accessories', 'fashion style clothes', 'Stylish Practical', TEEN_UP, { colour: true }],
  ['Leather card holder with initials', 'Slim, useful and theirs.', 280, 620, 'Fashion & accessories', 'fashion style accessories', 'Practical Stylish Organised', GROWN, { colour: true }],
  ['Fine initial necklace', 'Small enough to wear every day.', 350, 1200, 'Fashion & accessories', 'jewellery fashion style', 'Sentimental Stylish', TEEN_UP, { only: ['Partner', 'Mother', 'Sister', 'Daughter', 'Grandmother', 'Aunt', 'Cousin', 'Niece', 'Friend', 'Other'] }],
  ['Shweshwe tote bag', 'Locally sewn in a bold print, and strong enough for groceries.', 220, 450, 'Fashion & accessories', 'fashion style crafts shopping', 'Stylish Practical', TEEN_UP, { colour: true }],
  ['Cosy pyjamas and slippers', 'Christmas morning, sorted.', 350, 800, 'Fashion & accessories', 'home cosy sleep movies', 'Homebody Calm Nurturing', ALL, { colour: true }],
  ['Sunglasses with a hard case', 'Good lenses and a shape that suits their face.', 350, 1300, 'Fashion & accessories', 'fashion style travelling driving', 'Stylish Adventurous', TEEN_UP],

  // Games and children
  ['Board game for game night', 'Easy to teach and hard to stop.', 350, 850, 'Toys & games', 'board games puzzles family', 'Social Playful Curious', ALL],
  ['Thousand-piece puzzle', 'A picture worth a week at the dining table.', 220, 450, 'Toys & games', 'puzzles board games art', 'Calm Homebody Curious', TEEN_UP],
  ['Wooden building blocks', 'Simple shapes, endless towers.', 250, 550, 'Toys & games', 'toys building blocks', 'Playful Curious', [0, 1]],
  ['Soft toy and bedtime book', 'A friend, and a story for the friend.', 220, 450, 'Toys & games', 'toys reading stories animals', 'Playful Nurturing', [0, 1]],
  ['Sensory play set', 'Textures, rattles and things safe to chew.', 200, 420, 'Toys & games', 'toys baby', 'Curious Playful', [0]],
  ['Science experiment kit', 'Volcanoes and crystals, with adult supervision.', 280, 600, 'Toys & games', 'science technology toys experiments space', 'Curious Creative', [1, 2]],
  ['Building-brick set', 'Click, click, wow.', 300, 1200, 'Toys & games', 'lego building toys cars space', 'Creative Curious Playful', [1, 2]],
  ['Dress-up box', 'Capes, crowns and at least one hat.', 250, 500, 'Toys & games', 'toys pretend dancing fashion stories', 'Playful Creative', [0, 1]],
  ['Scooter or roller skates', 'Fresh air disguised as fun.', 600, 1400, 'Sport & outdoors', 'outdoors sport toys skating', 'Adventurous Playful', KID, { colour: true }],

  // Faith, personal, meaningful
  ['Devotional journal', 'Daily readings with room to write back.', 220, 420, 'Books & stationery', 'faith church prayer bible writing', 'Calm Sentimental', TEEN_UP, { colour: true }],
  ['Jar of fifty-two reasons', 'One handwritten note for every week of the coming year.', 60, 180, 'Handmade & personal', 'family memories letters love', 'Sentimental Nurturing', ALL],
  ['Custom star map', 'The sky as it was on a night that mattered.', 300, 650, 'Handmade & personal', 'memories art love space astronomy home', 'Sentimental Curious', GROWN],
  ['Photo book of your year together', 'The photos that never leave your phones, finally on paper.', 350, 800, 'Handmade & personal', 'memories photography family photos travelling', 'Sentimental Nurturing', ALL],
  ['Donation in their name', 'To a cause they care about, with a note about why you chose it.', 100, 1000, 'Handmade & personal', 'charity volunteering community animals faith', 'Nurturing Calm', GROWN],
  ['Letter and a planned day together', 'Write it down, pick a date and bring the picnic.', 100, 400, 'Handmade & personal', 'family nature picnic love memories', 'Sentimental Social Calm', ALL],

  // Easy to like
  ['Voucher for their favourite shop', 'Presented beautifully, with a note about what you imagine them choosing.', 200, 1000, 'Gift vouchers', 'shopping fashion home', 'Practical Stylish', TEEN_UP],
  ['Thank-you treat box', 'Nice biscuits, a small plant and a proper card.', 180, 350, 'Food & drink', 'tea coffee plants stationery', 'Social Practical', GROWN, { only: ['Colleague', 'Teacher', 'Neighbour', 'Friend', 'Aunt', 'Uncle', 'Other'] }],

  // Pets
  ['Durable chew toy and treats', 'Tested by someone with strong opinions and stronger teeth.', 150, 380, 'Toys & games', 'dog cat walks pets animals', 'Playful Adventurous', ALL, { only: ['Pet'] }],
  ['Embroidered pet blanket', 'Their name, their spot, not your couch.', 250, 480, 'Handmade & personal', 'dog cat pets animals sleep', 'Homebody Calm', ALL, { only: ['Pet'], colour: true }],
  ['Walk kit with a new lead', 'Lead, treat pouch and a light for evening walks.', 220, 450, 'Sport & outdoors', 'dog walks pets outdoors', 'Adventurous Playful', ALL, { only: ['Pet'], colour: true }],
];

export const LIBRARY: LibraryGift[] = ROWS.map(([name, description, lo, hi, category, tags, traits, ages, extra]) => ({
  name, description, price: [lo, hi], category,
  tags: tags.split(' '), traits: traits.split(' '), ages, ...extra,
}));
