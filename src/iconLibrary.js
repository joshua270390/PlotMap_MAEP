// Icons for lists and feature cards: symbols and emoji, in groups, each with search words (English + common Tamil-English).
const G = (name, items) => ({ name, items: items.map(([icon, words]) => ({ icon, words })) });

export const ICON_GROUPS = [
  G('Ticks & bullets', [
    ['✓', 'tick check yes ok'], ['✔', 'tick check bold'], ['✅', 'tick check green done'], ['☑', 'checkbox tick'], ['✔️', 'tick check'],
    ['•', 'dot bullet'], ['◦', 'circle bullet hollow'], ['●', 'circle dot big'], ['○', 'circle ring'], ['▪', 'square small'],
    ['■', 'square'], ['□', 'square box hollow'], ['◆', 'diamond'], ['◇', 'diamond hollow'], ['❖', 'diamond four'],
    ['★', 'star'], ['☆', 'star hollow'], ['✦', 'sparkle star four'], ['✧', 'sparkle hollow'], ['✱', 'asterisk star'],
    ['✪', 'star circle'], ['❋', 'flower star'], ['✿', 'flower'], ['❀', 'flower hollow'], ['♦', 'diamond suit'],
    ['♥', 'heart'], ['❤', 'heart red love'], ['✚', 'plus cross'], ['✖', 'cross no'], ['✗', 'cross wrong'],
  ]),
  G('Arrows', [
    ['➜', 'arrow right'], ['→', 'arrow right thin'], ['⇒', 'arrow double'], ['➤', 'arrow pointer'], ['➔', 'arrow heavy'],
    ['➝', 'arrow'], ['➞', 'arrow'], ['▶', 'play triangle'], ['►', 'triangle pointer'], ['›', 'chevron'],
    ['»', 'chevron double'], ['⟶', 'arrow long'], ['↗', 'arrow up right growth'], ['⬆', 'arrow up'], ['⬇', 'arrow down'],
    ['↪', 'arrow return'], ['⤴', 'arrow curve up'], ['🔜', 'soon arrow'], ['👉', 'hand point right finger'], ['👆', 'hand point up'],
  ]),
  G('Land & home', [
    ['🏠', 'house home veedu'], ['🏡', 'house garden home villa'], ['🏘️', 'houses colony layout'], ['🏢', 'building office apartment'], ['🏬', 'building shop complex'],
    ['🏗️', 'construction crane building'], ['🧱', 'brick wall construction'], ['🏚️', 'old house'], ['🏰', 'castle'], ['🏛️', 'government building'],
    ['🛖', 'hut farm house'], ['⛺', 'tent'], ['🏞️', 'land park nature'], ['🗺️', 'map layout'], ['📍', 'location pin place'],
    ['📌', 'pin location'], ['🧭', 'compass direction vastu'], ['📐', 'measure plot size angle'], ['📏', 'ruler measure size'], ['🔑', 'key possession'],
    ['🗝️', 'key old'], ['🚪', 'door gate'], ['🪴', 'plant pot garden'], ['🛋️', 'sofa interior'], ['🛏️', 'bed bedroom'],
    ['🚿', 'shower bathroom'], ['🚽', 'toilet'], ['🪟', 'window'], ['🧰', 'tools maintenance'], ['🔨', 'hammer build'],
  ]),
  G('Roads & travel', [
    ['🛣️', 'road highway'], ['🛤️', 'railway track'], ['🚧', 'road work construction'], ['🚦', 'signal traffic'], ['🚗', 'car'],
    ['🚙', 'suv car'], ['🏍️', 'bike motorcycle'], ['🛵', 'scooter bike'], ['🚌', 'bus'], ['🚍', 'bus stop'],
    ['🚆', 'train'], ['🚉', 'railway station'], ['✈️', 'airport flight'], ['🛫', 'airport'], ['⛽', 'petrol bunk fuel'],
    ['🅿️', 'parking'], ['🚏', 'bus stop'], ['🛺', 'auto rickshaw'], ['🚲', 'cycle bicycle'], ['🌉', 'bridge'],
  ]),
  G('Nearby places', [
    ['🏫', 'school'], ['🎓', 'college education'], ['🏥', 'hospital'], ['💊', 'pharmacy medical'], ['🩺', 'clinic doctor'],
    ['🛕', 'temple kovil'], ['🕌', 'mosque'], ['⛪', 'church'], ['🛒', 'market shopping supermarket'], ['🏪', 'shop store'],
    ['🏦', 'bank'], ['🏧', 'atm'], ['🏟️', 'stadium ground'], ['🏏', 'cricket ground playground'], ['⚽', 'football play'],
    ['🎢', 'park amusement'], ['🎡', 'park fun'], ['🍽️', 'restaurant hotel food'], ['☕', 'tea coffee shop'], ['🏨', 'hotel lodge'],
    ['🏭', 'factory industry sipcot'], ['🏢', 'it park office'], ['📮', 'post office'], ['🚓', 'police station'], ['🚒', 'fire station'],
  ]),
  G('Nature & water', [
    ['🌳', 'tree'], ['🌴', 'coconut palm tree thennai'], ['🌲', 'tree pine'], ['🌿', 'leaf green herb'], ['🍃', 'leaves'],
    ['🌾', 'paddy farm crop'], ['🥥', 'coconut'], ['🥭', 'mango'], ['🍌', 'banana'], ['🌱', 'plant seedling'],
    ['🌻', 'sunflower'], ['🌸', 'flower'], ['🌼', 'flower'], ['💧', 'water drop'], ['🚰', 'water tap drinking'],
    ['🌊', 'water river'], ['🏞️', 'lake'], ['⛲', 'fountain'], ['☀️', 'sun'], ['🌤️', 'weather'],
    ['🌧️', 'rain'], ['🌅', 'sunrise east'], ['🐄', 'cow farm'], ['🐓', 'hen farm'], ['🦚', 'peacock'],
  ]),
  G('Power & services', [
    ['⚡', 'power electricity eb current'], ['💡', 'light street light'], ['🔌', 'plug electricity'], ['🔋', 'battery backup'], ['☀', 'solar sun'],
    ['📶', 'network signal internet'], ['📡', 'dish tv'], ['🌐', 'internet web'], ['🔒', 'security lock safe'], ['🛡️', 'security safe gated'],
    ['📹', 'cctv camera'], ['👮', 'security guard watchman'], ['🚨', 'alert'], ['🧯', 'fire safety'], ['♻️', 'recycle drainage'],
  ]),
  G('Money & documents', [
    ['💰', 'money bag price'], ['💵', 'cash money'], ['💸', 'money offer'], ['💳', 'card payment'], ['🪙', 'coin'],
    ['🏷️', 'price tag offer'], ['💹', 'growth investment'], ['📈', 'growth chart investment'], ['📊', 'chart'], ['🧾', 'receipt bill'],
    ['📄', 'document patta'], ['📃', 'document page'], ['📑', 'documents'], ['📜', 'deed scroll'], ['📝', 'registration form write'],
    ['✍️', 'sign registration'], ['🖋️', 'pen sign'], ['📋', 'checklist'], ['🗂️', 'files'], ['🏦', 'bank loan'],
    ['🤝', 'deal handshake agreement'], ['🎁', 'gift offer'], ['🎉', 'celebration offer'], ['🏆', 'award best trophy'], ['🥇', 'first best'],
    ['⭐', 'star rating'], ['💯', 'hundred percent'], ['🔥', 'hot offer fire'], ['⏳', 'limited time'], ['🆕', 'new'],
  ]),
  G('Contact & people', [
    ['📞', 'phone call'], ['☎', 'phone'], ['☎️', 'telephone call'], ['📱', 'mobile phone'], ['💬', 'chat whatsapp message'],
    ['✉', 'mail'], ['✉️', 'email mail'], ['📧', 'email'], ['📅', 'date calendar visit'], ['🗓️', 'calendar'],
    ['⏰', 'time alarm'], ['🕘', 'time clock'], ['👤', 'person user'], ['👥', 'people team'], ['👨‍👩‍👧', 'family'],
    ['👍', 'good thumbs up'], ['🙏', 'thank you vanakkam'], ['😊', 'happy smile'], ['📣', 'announcement'], ['🔔', 'notification bell'],
  ]),
];

export const ALL_ICONS = ICON_GROUPS.flatMap(g => g.items.map(i => i.icon));

export function searchIcons(query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const seen = new Set(), out = [];
  ICON_GROUPS.forEach(g => g.items.forEach(i => {
    if (!seen.has(i.icon) && (i.words.includes(q) || i.words.split(' ').some(w => w.startsWith(q)))) { seen.add(i.icon); out.push(i.icon); }
  }));
  return out;
}
