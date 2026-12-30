import {
  ItemCategory,
  Market,
  MarketItem,
  PriceEntry,
  SECity,
  SECityFilter,
  SEState,
  Stall,
  StallItem,
  VendorAccount,
} from '../types/market';

export const SE_STATES: SEState[] = ['Anambra', 'Abia', 'Enugu', 'Imo', 'Ebonyi'];

export const SE_CITIES: SECity[] = [
  'Awka',
  'Onitsha',
  'Nnewi',
  'Enugu',
  'Owerri',
  'Aba',
  'Umuahia',
  'Abakaliki',
];

export const SE_CITY_FILTERS: SECityFilter[] = ['All SE', ...SE_CITIES];

export const SE_CITY_STATE_MAP: Record<
  SECity,
  { state: SEState; defaultLga: string; lgas: string[] }
> = {
  Awka: { state: 'Anambra', defaultLga: 'Awka South', lgas: ['Awka South', 'Awka North'] },
  Onitsha: {
    state: 'Anambra',
    defaultLga: 'Onitsha North',
    lgas: ['Onitsha North', 'Onitsha South'],
  },
  Nnewi: {
    state: 'Anambra',
    defaultLga: 'Nnewi North',
    lgas: ['Nnewi North', 'Nnewi South'],
  },
  Enugu: {
    state: 'Enugu',
    defaultLga: 'Enugu North',
    lgas: ['Enugu North', 'Enugu South', 'Enugu East'],
  },
  Owerri: {
    state: 'Imo',
    defaultLga: 'Owerri Municipal',
    lgas: ['Owerri Municipal', 'Owerri North', 'Owerri West'],
  },
  Aba: { state: 'Abia', defaultLga: 'Aba South', lgas: ['Aba North', 'Aba South', 'Osisioma Ngwa'] },
  Umuahia: {
    state: 'Abia',
    defaultLga: 'Umuahia North',
    lgas: ['Umuahia North', 'Umuahia South'],
  },
  Abakaliki: {
    state: 'Ebonyi',
    defaultLga: 'Abakaliki',
    lgas: ['Abakaliki', 'Ebonyi'],
  },
};

export const ITEM_CATEGORIES: ItemCategory[] = [
  'Food/Drinks',
  'Cakes',
  'Small Chops',
  'Snacks',
  'Food',
  'Fashion',
  'Foodstuff',
  'Vegetables',
  'Meat & Fish',
  'Provisions',
  'Clothes',
  'Building Materials',
  'Electronics',
  'Livestock',
  'Furniture',
  'Home Decor',
  'Beauty',
  'Services',
];

export const STATE_LGAS: Record<SEState, string[]> = {
  Anambra: [
    'Aguata',
    'Anambra East',
    'Anambra West',
    'Anaocha',
    'Aniocha',
    'Awka North',
    'Awka South',
    'Ayamelum',
    'Dunukofia',
    'Ekwusigo',
    'Idemili North',
    'Idemili South',
    'Ihiala',
    'Njikoka',
    'Nnewi North',
    'Nnewi South',
    'Ogbaru',
    'Onitsha North',
    'Onitsha South',
    'Orumba North',
    'Orumba South',
    'Oyi',
  ],
  Abia: [
    'Aba North',
    'Aba South',
    'Arochukwu',
    'Bende',
    'Ikwuano',
    'Isiala Ngwa North',
    'Isiala Ngwa South',
    'Isuikwuato',
    'Obi Ngwa',
    'Ohafia',
    'Osisioma Ngwa',
    'Ugwunagbo',
    'Ukwa East',
    'Ukwa West',
    'Umuahia North',
    'Umuahia South',
    'Umu Nneochi',
  ],
  Enugu: [
    'Aninri',
    'Awgu',
    'Enugu East',
    'Enugu North',
    'Enugu South',
    'Ezeagu',
    'Igbo Etiti',
    'Igbo Eze North',
    'Igbo Eze South',
    'Isi Uzo',
    'Nkanu East',
    'Nkanu West',
    'Nsukka',
    'Oji River',
    'Udenu',
    'Udi',
    'Uzo Uwani',
  ],
  Imo: [
    'Aboh Mbaise',
    'Ahiazu Mbaise',
    'Ehime Mbano',
    'Ezinihitte Mbaise',
    'Ideato North',
    'Ideato South',
    'Ihitte/Uboma',
    'Ikeduru',
    'Isiala Mbano',
    'Isu',
    'Mbaitoli',
    'Ngor Okpala',
    'Njaba',
    'Nkwerre',
    'Nwangele',
    'Obowo',
    'Oguta',
    'Ohaji/Egbema',
    'Okigwe',
    'Orlu',
    'Orsu',
    'Oru East',
    'Oru West',
    'Owerri Municipal',
    'Owerri North',
    'Owerri West',
    'Unuimo',
  ],
  Ebonyi: [
    'Abakaliki',
    'Afikpo North',
    'Afikpo South',
    'Ebonyi',
    'Ezza North',
    'Ezza South',
    'Ikwo',
    'Ishielu',
    'Ivo',
    'Izzi',
    'Ohaozara',
    'Ohaukwu',
    'Onicha',
  ],
};

export const SE_STATES_IN_ORDER: SEState[] = ['Anambra', 'Enugu', 'Imo', 'Abia', 'Ebonyi'];

export const SE_LGA_TOWNS: Record<SEState, Record<string, string[]>> = {
  Anambra: {
    Aguata: ['Ekwulobia', 'Igboukwu', 'Aguata', 'Umuchu', 'Uga'],
    'Anambra East': ['Otuocha', 'Aguleri', 'Umueri', 'Nsugbe'],
    'Anambra West': ['Nzam', 'Umueze Anam', 'Oroma-Etiti'],
    Anaocha: ['Neni', 'Adazi-Nnukwu', 'Agulu', 'Ichida', 'Akwaeze'],
    Aniocha: ['Neni', 'Adazi-Nnukwu', 'Agulu'],
    'Awka North': ['Achalla', 'Amansea', 'Awba-Ofemili', 'Mgbakwu', 'Isuaniocha'],
    'Awka South': ['Awka', 'Amawbia', 'Nibo', 'Nise', 'Okpuno', 'Ifite Awka'],
    Ayamelum: ['Anaku', 'Omor', 'Ifite Ogwari', 'Igbakwu'],
    Dunukofia: ['Ukpo', 'Umunnachi', 'Ifitedunu', 'Ukpo-Akpu'],
    Ekwusigo: ['Ozubulu', 'Oraifite', 'Ichi', 'Ihembosi'],
    'Idemili North': ['Ogidi', 'Nkpor', 'Abatete', 'Obosi', 'Umuoji'],
    'Idemili South': ['Ojoto', 'Nnobi', 'Alor', 'Oba', 'Awka-Etiti'],
    Ihiala: ['Ihiala', 'Okija', 'Uli', 'Azia', 'Mbosi'],
    Njikoka: ['Abagana', 'Enugwu-Ukwu', 'Nawfia', 'Enugwu-Agidi'],
    'Nnewi North': ['Nnewi', 'Otolo', 'Uruagu', 'Umudim', 'Nnewichi'],
    'Nnewi South': ['Ukpor', 'Ezinifite', 'Utuh', 'Amichi', 'Osumenyi'],
    Ogbaru: ['Atani', 'Okpoko', 'Odekpe', 'Iyiowa Odekpe', 'Ossomala'],
    'Onitsha North': ['Onitsha', 'Inland Town', 'GRA Onitsha', 'Odoakpu'],
    'Onitsha South': ['Onitsha', 'Fegge', 'Woliwo', 'Bridge Head'],
    'Orumba North': ['Ajalli', 'Oko', 'Ufuma', 'Ndiowu', 'Ndikelionwu'],
    'Orumba South': ['Umunze', 'Owerre-Ezukala', 'Ezira', 'Nawfija'],
    Oyi: ['Nteje', 'Awkuzu', 'Ogbunike', 'Umunya', 'Nkwelle-Ezunaka'],
  },
  Enugu: {
    Aninri: ['Ndeaboh', 'Oduma', 'Nenwe', 'Okpanku'],
    Awgu: ['Awgu', 'Mgbowo', 'Owelli', 'Ihe'],
    'Enugu East': ['Nkwo Nike', 'Abakpa Nike', 'Emene', 'Trans-Ekulu'],
    'Enugu North': ['Enugu', 'Ogui', 'New Haven', 'Coal Camp', 'Independence Layout'],
    'Enugu South': ['Uwani', 'Achara Layout', 'Awkunanaw', 'Garriki', 'Maryland'],
    Ezeagu: ['Aguobu-Owa', 'Iwollo', 'Olo', 'Umumba Ndiuno'],
    'Igbo Etiti': ['Ogbede', 'Aku', 'Ukehe', 'Ozalla'],
    'Igbo Eze North': ['Enugu-Ezike', 'Ogrute', 'Ette'],
    'Igbo Eze South': ['Ibagwa-Aka', 'Ovoko', 'Unadu'],
    'Isi Uzo': ['Ikem', 'Eha-Amufu', 'Neke', 'Mbu'],
    'Nkanu East': ['Amagunze', 'Nkerefi', 'Ugbawka', 'Nara'],
    'Nkanu West': ['Agbani', 'Akpugo', 'Ozalla', 'Obe'],
    Nsukka: ['Nsukka', 'Opi', 'Ede-Oballa', 'Obukpa', 'Lejja'],
    'Oji River': ['Oji River', 'Achi', 'Inyi', 'Ugwuoba'],
    Udenu: ['Obollo-Afor', 'Orba', 'Obollo-Eke', 'Ezimo'],
    Udi: ['Udi', '9th Mile Corner', 'Ngwo', 'Abor', 'Eke'],
    'Uzo Uwani': ['Umulokpa', 'Adani', 'Nimbo', 'Nsugbe-Uzo'],
  },
  Imo: {
    'Aboh Mbaise': ['Aboh', 'Enyiogugu', 'Nguru', 'Lorji'],
    'Ahiazu Mbaise': ['Afor Oru', 'Ogbe', 'Ekwereazu', 'Obohia'],
    'Ehime Mbano': ['Ehime', 'Umunakanu', 'Nzerem'],
    'Ezinihitte Mbaise': ['Itu', 'Chokoneze', 'Ife', 'Onicha Mbaise'],
    'Ideato North': ['Urualla', 'Arondizuogu', 'Osina', 'Akokwa'],
    'Ideato South': ['Dikenafai', 'Isiekenesi', 'Ntueke'],
    'Ihitte/Uboma': ['Isinweke', 'Etiti', 'Amainyi'],
    Ikeduru: ['Iho', 'Akabo', 'Atta', 'Amaimo'],
    'Isiala Mbano': ['Umuelemai', 'Amaraku', 'Osu', 'Anara'],
    Isu: ['Umundugba', 'Amandugba', 'Ekwe'],
    Mbaitoli: ['Nwaorieubi', 'Egbeada', 'Orodo', 'Mbieri'],
    'Ngor Okpala': ['Umuneke', 'Obiangwu', 'Logara', 'Okpala'],
    Njaba: ['Nnenasa', 'Okwudor', 'Atta'],
    Nkwerre: ['Nkwerre', 'Amaokpara', 'Owerre-Nkworji'],
    Nwangele: ['Amaigbo', 'Abba', 'Isu'],
    Obowo: ['Otoko', 'Alike', 'Avutu'],
    Oguta: ['Oguta', 'Izombe', 'Egbuoma'],
    'Ohaji/Egbema': ['Mmahu', 'Egbema', 'Umuagwo', 'Assa'],
    Okigwe: ['Okigwe', 'Ihube', 'Umulolo'],
    Orlu: ['Orlu', 'Amaifeke', 'Owerre-Ebeiri', 'Umuna'],
    Orsu: ['Awo-Idemili', 'Orsu-Ihiteukwa', 'Eziawa'],
    'Oru East': ['Omuma', 'Awo-Omamma', 'Amiri'],
    'Oru West': ['Mgbidi', 'Nempi', 'Elelem'],
    'Owerri Municipal': ['Owerri', 'Douglas', 'Ama JK', 'Ikenegbu'],
    'Owerri North': ['Orie Uratta', 'Emekuku', 'Orji', 'Egbu', 'Awaka'],
    'Owerri West': ['Umuguma', 'Nekede', 'Ihiagwa', 'Obinze', 'Irete'],
    Unuimo: ['Umuna', 'Okwe', 'Ihube'],
  },
  Abia: {
    'Aba North': ['Aba', 'Eziama', 'Ariaria', 'Ogbor Hill'],
    'Aba South': ['Aba', 'Asa Road', 'Ngwa Road', 'Cemetery'],
    Arochukwu: ['Arochukwu', 'Ututu', 'Ihechiowa'],
    Bende: ['Bende', 'Uzuakoli', 'Item', 'Alayi'],
    Ikwuano: ['Isiala Oboro', 'Ndoro', 'Ariam', 'Oloko'],
    'Isiala Ngwa North': ['Okpuala Ngwa', 'Nbawsi', 'Nsulu'],
    'Isiala Ngwa South': ['Omoba', 'Mbutu', 'Ovungwu'],
    Isuikwuato: ['Mbalano', 'Uturu', 'Ovim', 'Amiyi'],
    'Obi Ngwa': ['Mgboko', 'Alaukwu', 'Amapu'],
    Ohafia: ['Ebem Ohafia', 'Abiriba', 'Nkporo', 'Asaga'],
    'Osisioma Ngwa': ['Osisioma', 'Aba', 'Uratta'],
    Ugwunagbo: ['Ugwunagbo', 'Asa', 'Ihie'],
    'Ukwa East': ['Akwete', 'Azumini', 'Obohia'],
    'Ukwa West': ['Oke Ikpe', 'Obehie', 'Owaza', 'Asa'],
    'Umuahia North': ['Umuahia', 'Ibeku', 'Isi Gate', 'Ohuhu'],
    'Umuahia South': ['Apumiri', 'Ubakala', 'Olokoro', 'Old Umuahia'],
    'Umu Nneochi': ['Nkwagu', 'Isuochi', 'Leru', 'Lomara'],
  },
  Ebonyi: {
    Abakaliki: ['Abakaliki', 'Kpirikpiri', 'Azuiyiokwu', 'Nkaliki'],
    'Afikpo North': ['Afikpo', 'Ehugbo', 'Unwana', 'Ozizza'],
    'Afikpo South': ['Nguzu Edda', 'Ekoli Edda', 'Owutu Edda'],
    Ebonyi: ['Ugbodo', 'Ishieke', 'Kpirikpiri', 'Nkaleke'],
    'Ezza North': ['Ebiaji', 'Imoha', 'Ekka', 'Oriuzor'],
    'Ezza South': ['Onueke', 'Amuzu', 'Ameka'],
    Ikwo: ['Onuabonyi', 'Ndufu-Alike', 'Echara'],
    Ishielu: ['Ezillo', 'Nkalagu', 'Ntezi'],
    Ivo: ['Ishiagu', 'Akaeze', 'Ihie'],
    Izzi: ['Iboko', 'Nwofe', 'Igbeagu'],
    Ohaozara: ['Obiozara', 'Uburu', 'Okposi', 'Ugwulangwu'],
    Ohaukwu: ['Ezzamgbo', 'Ngbo', 'Effium'],
    Onicha: ['Isu', 'Onicha', 'Oshiri', 'Ukawu'],
  },
};

export function getTownsForStateAndLga(
  state: SEState | '',
  lga: string,
  marketsList: Market[] = []
): string[] {
  if (!state || !lga) return [];
  const baseTowns = SE_LGA_TOWNS[state]?.[lga] || [];
  const marketTowns = marketsList
    .filter((m) => m.status !== 'archived' && m.state === state && m.lga === lga)
    .map((m) => (m.town || '').trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const combined: string[] = [];
  for (const t of [...baseTowns, ...marketTowns]) {
    const clean = t.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(clean);
  }
  return combined.length > 0 ? combined : [lga];
}

export function getMarketsForStateAndLga(
  state: SEState | '',
  lga: string,
  marketsList: Market[] = [],
  town?: string
): Market[] {
  if (!state || !lga) return [];
  const cleanTown = (town || '').trim().toLowerCase();
  const matching = marketsList.filter(
    (m) => m.status !== 'archived' && m.state === state && m.lga === lga
  );
  return [...matching].sort((a, b) => {
    if (cleanTown) {
      const aTownMatch = (a.town || '').trim().toLowerCase() === cleanTown ? 0 : 1;
      const bTownMatch = (b.town || '').trim().toLowerCase() === cleanTown ? 0 : 1;
      if (aTownMatch !== bTownMatch) return aTownMatch - bTownMatch;
    }
    return a.name.localeCompare(b.name);
  });
}

export const STALL_PHOTO_PRESETS = [
  {
    label: 'Foodstuff & Grains Stall',
    url: '/src/assets/images/stall_foodstuff_grains_1796057905689.jpg',
  },
  {
    label: 'Fresh Produce & Vegetables',
    url: '/src/assets/images/stall_fresh_produce_1796057906091.jpg',
  },
  {
    label: 'Provisions, Spices & Fish',
    url: '/src/assets/images/stall_provisions_spices_1796057905710.jpg',
  },
  {
    label: 'Building Materials & Hardware',
    url: '/src/assets/images/stall_building_hardware_1796057907495.jpg',
  },
  {
    label: 'Main Market Panorama',
    url: '/src/assets/images/hero_igbo_market_1796057904451.jpg',
  },
];

export const HERO_MARKET_IMAGE = '/src/assets/images/hero_igbo_market_1796057904451.jpg';

export const SEED_MARKETS: Market[] = [
  // ==========================================
  // ANAMBRA STATE
  // ==========================================
  // Awka Town (Awka South LGA)
  {
    id: 'mkt_eke_awka',
    name: 'Eke Awka Market',
    market_name: 'Eke Awka Market',
    town: 'Awka',
    city: 'Awka',
    state: 'Anambra',
    lga: 'Awka South',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Zik Avenue, Awka',
    location: 'Zik Avenue, Awka',
    latitude: 6.2105,
    longitude: 7.0719,
    status: 'active',
  },
  {
    id: 'mkt_nkwo_amenyi',
    name: 'Nkwo Amenyi Market',
    market_name: 'Nkwo Amenyi Market',
    town: 'Awka',
    city: 'Awka',
    state: 'Anambra',
    lga: 'Awka South',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Amaenyi, Zik Avenue, Awka',
    location: 'Amaenyi, Zik Avenue, Awka',
    latitude: 6.2215,
    longitude: 7.078,
    status: 'active',
  },
  // Adazi-Nnukwu Town (Anaocha LGA)
  {
    id: 'mkt_afor_adazi',
    name: 'Afor Adazi Market',
    market_name: 'Afor Adazi Market',
    town: 'Adazi-Nnukwu',
    state: 'Anambra',
    lga: 'Anaocha',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Afor Market Square, Adazi-Nnukwu',
    location: 'Afor Market Square, Adazi-Nnukwu',
    latitude: 6.103,
    longitude: 7.0195,
    status: 'active',
  },
  // Nibo Town (Awka South LGA)
  {
    id: 'mkt_eke_nibo',
    name: 'Eke Nibo Market',
    market_name: 'Eke Nibo Market',
    town: 'Nibo',
    state: 'Anambra',
    lga: 'Awka South',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Eke Market Square, Nibo',
    location: 'Eke Market Square, Nibo',
    latitude: 6.177,
    longitude: 7.068,
    status: 'active',
  },
  // Amawbia Town (Awka South LGA)
  {
    id: 'mkt_eke_amawbia',
    name: 'Eke Amawbia Market',
    market_name: 'Eke Amawbia Market',
    town: 'Amawbia',
    state: 'Anambra',
    lga: 'Awka South',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Old Enugu-Onitsha Expressway, Amawbia',
    location: 'Old Enugu-Onitsha Expressway, Amawbia',
    latitude: 6.1985,
    longitude: 7.0515,
    status: 'active',
  },
  // Abagana Town (Njikoka LGA)
  {
    id: 'mkt_orie_abagana',
    name: 'Orie Abagana Market',
    market_name: 'Orie Abagana Market',
    town: 'Abagana',
    state: 'Anambra',
    lga: 'Njikoka',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Abagana Junction, Njikoka',
    location: 'Abagana Junction, Njikoka',
    latitude: 6.1852,
    longitude: 6.993,
    status: 'active',
  },
  // Onitsha Town (Onitsha North & South / Ogbaru LGAs)
  {
    id: 'mkt_onitsha_main',
    name: 'Onitsha Main Market',
    market_name: 'Onitsha Main Market',
    town: 'Onitsha',
    city: 'Onitsha',
    state: 'Anambra',
    lga: 'Onitsha North',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    market_days: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    isDaily: true,
    is_daily: true,
    address: 'Bright Street / Main Market Rd, Onitsha',
    location: 'Bright Street, Onitsha',
    latitude: 6.1528,
    longitude: 6.7769,
    status: 'active',
  },
  {
    id: 'mkt_ochanja_onitsha',
    name: 'Ochanja Market',
    market_name: 'Ochanja Market',
    town: 'Onitsha',
    city: 'Onitsha',
    state: 'Anambra',
    lga: 'Onitsha South',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    market_days: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    isDaily: true,
    is_daily: true,
    address: 'Ochanja Roundabout, Fegge, Onitsha',
    location: 'Ochanja Roundabout, Fegge, Onitsha',
    latitude: 6.1362,
    longitude: 6.7845,
    status: 'active',
  },
  {
    id: 'mkt_relief_onitsha',
    name: 'Relief Market',
    market_name: 'Relief Market',
    town: 'Onitsha',
    city: 'Onitsha',
    state: 'Anambra',
    lga: 'Ogbaru',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Onitsha-Owerri Expressway, Okpoko, Onitsha',
    location: 'Onitsha-Owerri Rd, Okpoko, Ogbaru',
    latitude: 6.118,
    longitude: 6.789,
    status: 'active',
  },
  {
    id: 'mkt_ose_okwodu',
    name: 'Ose Okwodu Market',
    market_name: 'Ose Okwodu Market',
    town: 'Onitsha',
    city: 'Onitsha',
    state: 'Anambra',
    lga: 'Onitsha North',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    market_days: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    isDaily: true,
    is_daily: true,
    address: 'Marine Road, Ose Okwodu, Onitsha',
    location: 'Marine Road, Ose Okwodu, Onitsha',
    latitude: 6.159,
    longitude: 6.7745,
    status: 'active',
  },
  // Nkpor Town (Idemili North LGA)
  {
    id: 'mkt_nkpor_onitsha',
    name: 'Nkpor Market',
    market_name: 'Nkpor Market',
    town: 'Nkpor',
    state: 'Anambra',
    lga: 'Idemili North',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Nkpor Junction, Idemili North',
    location: 'Nkpor Junction, Idemili North',
    latitude: 6.1472,
    longitude: 6.8285,
    status: 'active',
  },
  // Ogidi Town (Idemili North LGA)
  {
    id: 'mkt_afor_ogidi',
    name: 'Building Materials Market Ogidi',
    market_name: 'Building Materials Market Ogidi',
    town: 'Ogidi',
    state: 'Anambra',
    lga: 'Idemili North',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Onitsha-Enugu Expressway, Ogidi',
    location: 'Ogidi, Idemili North',
    latitude: 6.151,
    longitude: 6.864,
    status: 'active',
  },
  // Nnewi Town (Nnewi North LGA)
  {
    id: 'mkt_nkwo_nnewi',
    name: 'Nkwo Nnewi Market',
    market_name: 'Nkwo Nnewi Market',
    town: 'Nnewi',
    city: 'Nnewi',
    state: 'Anambra',
    lga: 'Nnewi North',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Central Market Road, Nnewi',
    location: 'Central Market Road, Nnewi',
    latitude: 6.0194,
    longitude: 6.9174,
    status: 'active',
  },
  {
    id: 'mkt_orie_agbo_nnewi',
    name: 'Orie Agbo Market',
    market_name: 'Orie Agbo Market',
    town: 'Nnewi',
    city: 'Nnewi',
    state: 'Anambra',
    lga: 'Nnewi North',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Nnewichi, Nnewi',
    location: 'Nnewichi, Nnewi',
    latitude: 6.035,
    longitude: 6.923,
    status: 'active',
  },
  {
    id: 'mkt_eke_amaobi_nnewi',
    name: 'Eke Amaobi Market',
    market_name: 'Eke Amaobi Market',
    town: 'Nnewi',
    city: 'Nnewi',
    state: 'Anambra',
    lga: 'Nnewi North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Otolo, Nnewi',
    location: 'Otolo, Nnewi',
    latitude: 6.002,
    longitude: 6.938,
    status: 'active',
  },
  {
    id: 'mkt_motor_parts_nnewi',
    name: 'Motorcycle Spare Parts Market Nnewi',
    market_name: 'Motorcycle Spare Parts Market Nnewi',
    town: 'Nnewi',
    city: 'Nnewi',
    state: 'Anambra',
    lga: 'Nnewi North',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Nkwo Triangle, Nnewi',
    location: 'Nkwo Triangle, Nnewi',
    latitude: 6.017,
    longitude: 6.915,
    status: 'active',
  },
  // Nnobi Town (Idemili South LGA)
  {
    id: 'mkt_afor_nnobi',
    name: 'Afor Nnobi Market',
    market_name: 'Afor Nnobi Market',
    town: 'Nnobi',
    state: 'Anambra',
    lga: 'Idemili South',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Nnobi-Ekwulobia Rd, Nnobi',
    location: 'Nnobi, Idemili South',
    latitude: 6.069,
    longitude: 6.953,
    status: 'active',
  },
  // Ekwulobia Town (Aguata LGA)
  {
    id: 'mkt_eke_ekwulobia',
    name: 'Eke Ekwulobia Market',
    market_name: 'Eke Ekwulobia Market',
    town: 'Ekwulobia',
    state: 'Anambra',
    lga: 'Aguata',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Ekwulobia Roundabout, Aguata',
    location: 'Ekwulobia Roundabout, Aguata',
    latitude: 6.022,
    longitude: 7.086,
    status: 'active',
  },

  // ==========================================
  // ENUGU STATE
  // ==========================================
  // Enugu City (Enugu North & South LGAs)
  {
    id: 'mkt_ogbete_enugu',
    name: 'Ogbete Main Market',
    market_name: 'Ogbete Main Market',
    town: 'Enugu',
    city: 'Enugu',
    state: 'Enugu',
    lga: 'Enugu North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    market_days: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    isDaily: true,
    is_daily: true,
    address: 'Market Road, Holy Ghost Axis, Enugu',
    location: 'Market Road, Enugu',
    latitude: 6.442,
    longitude: 7.491,
    status: 'active',
  },
  {
    id: 'mkt_new_market_enugu',
    name: 'New Market Enugu',
    market_name: 'New Market Enugu',
    town: 'Enugu',
    city: 'Enugu',
    state: 'Enugu',
    lga: 'Enugu North',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Ngwo / Milliken Hill Rd, Enugu',
    location: 'Ngwo / Enugu Express, Enugu',
    latitude: 6.452,
    longitude: 7.472,
    status: 'active',
  },
  {
    id: 'mkt_kenyatta_enugu',
    name: 'Kenyatta Market',
    market_name: 'Kenyatta Market',
    town: 'Enugu',
    city: 'Enugu',
    state: 'Enugu',
    lga: 'Enugu South',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Uwani, Kenyatta Street, Enugu',
    location: 'Uwani, Enugu',
    latitude: 6.425,
    longitude: 7.498,
    status: 'active',
  },
  {
    id: 'mkt_holy_ghost_enugu',
    name: 'Holy Ghost Market',
    market_name: 'Holy Ghost Market',
    town: 'Enugu',
    city: 'Enugu',
    state: 'Enugu',
    lga: 'Enugu North',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Holy Ghost Railway Terminal Axis, Enugu',
    location: 'Holy Ghost Axis, Enugu',
    latitude: 6.44,
    longitude: 7.494,
    status: 'active',
  },
  // Emene Town (Enugu East LGA)
  {
    id: 'mkt_orie_emene_enugu',
    name: 'Orie Emene Market',
    market_name: 'Orie Emene Market',
    town: 'Emene',
    state: 'Enugu',
    lga: 'Enugu East',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Old Abakaliki Rd, Emene',
    location: 'Old Abakaliki Rd, Emene, Enugu East',
    latitude: 6.467,
    longitude: 7.575,
    status: 'active',
  },
  // Awkunanaw Town (Enugu South LGA)
  {
    id: 'mkt_garriki_awkunanaw',
    name: 'Mayor Market / Garriki Awkunanaw',
    market_name: 'Mayor Market / Garriki Awkunanaw',
    town: 'Awkunanaw',
    state: 'Enugu',
    lga: 'Enugu South',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Garriki, Agbani Road, Awkunanaw',
    location: 'Garriki, Agbani Road, Awkunanaw, Enugu South',
    latitude: 6.398,
    longitude: 7.514,
    status: 'active',
  },
  // Nsukka Town (Nsukka LGA)
  {
    id: 'mkt_ogige_nsukka',
    name: 'Ogige Main Market',
    market_name: 'Ogige Main Market',
    town: 'Nsukka',
    state: 'Enugu',
    lga: 'Nsukka',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'University Road, Nsukka',
    location: 'University Road, Nsukka',
    latitude: 6.858,
    longitude: 7.394,
    status: 'active',
  },
  // Orba Town (Udenu LGA)
  {
    id: 'mkt_orba_udenu',
    name: 'Orba International Market',
    market_name: 'Orba International Market',
    town: 'Orba',
    state: 'Enugu',
    lga: 'Udenu',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Orba Market Square, Udenu',
    location: 'Orba Market Square, Udenu',
    latitude: 6.879,
    longitude: 7.462,
    status: 'active',
  },
  // Obollo-Afor Town (Udenu LGA)
  {
    id: 'mkt_obollo_afor',
    name: 'Obollo-Afor Market',
    market_name: 'Obollo-Afor Market',
    town: 'Obollo-Afor',
    state: 'Enugu',
    lga: 'Udenu',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Makurdi-Enugu Expressway, Obollo-Afor',
    location: 'Makurdi-Enugu Expressway, Obollo-Afor, Udenu',
    latitude: 6.918,
    longitude: 7.518,
    status: 'active',
  },

  // ==========================================
  // IMO STATE
  // ==========================================
  // Owerri City (Owerri Municipal LGA)
  {
    id: 'mkt_ekeonunwa_owerri',
    name: 'Eke Ukwu Owerri Market',
    market_name: 'Eke Ukwu Owerri Market',
    town: 'Owerri',
    city: 'Owerri',
    state: 'Imo',
    lga: 'Owerri Municipal',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Douglas Road, Owerri',
    location: 'Douglas Road, Owerri',
    latitude: 5.4835,
    longitude: 7.032,
    status: 'active',
  },
  {
    id: 'mkt_relief_owerri',
    name: 'Relief Market Owerri',
    market_name: 'Relief Market Owerri',
    town: 'Owerri',
    city: 'Owerri',
    state: 'Imo',
    lga: 'Owerri Municipal',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Egbu Road, Owerri',
    location: 'Egbu Road, Owerri',
    latitude: 5.491,
    longitude: 7.046,
    status: 'active',
  },
  {
    id: 'mkt_new_market_owerri',
    name: 'New Market Owerri',
    market_name: 'New Market Owerri',
    town: 'Owerri',
    city: 'Owerri',
    state: 'Imo',
    lga: 'Owerri Municipal',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Rotibi / School Road, Owerri',
    location: 'Rotibi / School Road, Owerri',
    latitude: 5.485,
    longitude: 7.028,
    status: 'active',
  },
  // Orlu Town (Orlu LGA)
  {
    id: 'mkt_intl_orlu',
    name: 'International Market Orlu',
    market_name: 'International Market Orlu',
    town: 'Orlu',
    state: 'Imo',
    lga: 'Orlu',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Owerri-Orlu Road, Orlu',
    location: 'Owerri-Orlu Road, Orlu',
    latitude: 5.795,
    longitude: 7.038,
    status: 'active',
  },
  // Okigwe Town (Okigwe LGA)
  {
    id: 'mkt_okigwe_main',
    name: 'Okigwe Main Market',
    market_name: 'Okigwe Main Market',
    town: 'Okigwe',
    state: 'Imo',
    lga: 'Okigwe',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Owerri-Enugu Road Junction, Okigwe',
    location: 'Owerri-Enugu Road Junction, Okigwe',
    latitude: 5.832,
    longitude: 7.352,
    status: 'active',
  },
  // Egbeada Town (Mbaitoli LGA)
  {
    id: 'mkt_egbeada_owerri',
    name: 'Egbeada Market',
    market_name: 'Egbeada Market',
    town: 'Egbeada',
    state: 'Imo',
    lga: 'Mbaitoli',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Egbeada / Onitsha Rd, Mbaitoli',
    location: 'Egbeada / Onitsha Rd, Mbaitoli',
    latitude: 5.512,
    longitude: 7.009,
    status: 'active',
  },
  // Akabo Town (Ikeduru LGA)
  {
    id: 'mkt_orie_akabo_owerri',
    name: 'Orie Akabo Market',
    market_name: 'Orie Akabo Market',
    town: 'Akabo',
    state: 'Imo',
    lga: 'Ikeduru',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Okigwe Rd, Akabo, Ikeduru',
    location: 'Okigwe Rd, Akabo, Ikeduru',
    latitude: 5.558,
    longitude: 7.082,
    status: 'active',
  },
  // Ogbe Town (Ahiazu Mbaise LGA)
  {
    id: 'mkt_afor_ogbe',
    name: 'Afor Ogbe Market',
    market_name: 'Afor Ogbe Market',
    town: 'Ogbe',
    state: 'Imo',
    lga: 'Ahiazu Mbaise',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Ogbe Town Centre, Ahiazu Mbaise',
    location: 'Ogbe Town Centre, Ahiazu Mbaise',
    latitude: 5.525,
    longitude: 7.275,
    status: 'active',
  },
  // Oru Town (Ahiazu Mbaise LGA)
  {
    id: 'mkt_afor_oru_owerri',
    name: 'Afor Oru Market',
    market_name: 'Afor Oru Market',
    town: 'Oru',
    state: 'Imo',
    lga: 'Ahiazu Mbaise',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'Oru, Ahiazu Mbaise',
    location: 'Oru, Ahiazu Mbaise',
    latitude: 5.518,
    longitude: 7.26,
    status: 'active',
  },

  // ==========================================
  // ABIA STATE
  // ==========================================
  // Aba Town (Aba North & Aba South LGAs)
  {
    id: 'mkt_ariaria_aba',
    name: 'Ariaria International Market',
    market_name: 'Ariaria International Market',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    market_days: ['Eke', 'Orie', 'Afor', 'Nkwo'],
    isDaily: true,
    is_daily: true,
    address: 'Faulks Road, Ariaria, Aba',
    location: 'Faulks Road, Ariaria, Aba',
    latitude: 5.132,
    longitude: 7.339,
    status: 'active',
  },
  {
    id: 'mkt_ekeoha_aba',
    name: 'Ekeoha Shopping Centre',
    market_name: 'Ekeoha Shopping Centre',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba South',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Aba-Owerri Rd, Aba',
    location: 'Aba-Owerri Rd, Aba',
    latitude: 5.118,
    longitude: 7.362,
    status: 'active',
  },
  {
    id: 'mkt_ngwa_road_aba',
    name: 'Ngwa Road Market',
    market_name: 'Ngwa Road Market',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba South',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Ngwa Road, Aba',
    location: 'Ngwa Road, Aba',
    latitude: 5.105,
    longitude: 7.371,
    status: 'active',
  },
  {
    id: 'mkt_new_market_aba',
    name: 'New Market Aba',
    market_name: 'New Market Aba',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba South',
    marketDay: 'Afor',
    market_day: 'Afor',
    marketDays: ['Afor'],
    market_days: ['Afor'],
    isDaily: false,
    is_daily: false,
    address: 'New Market Square, Aba',
    location: 'New Market Square, Aba',
    latitude: 5.112,
    longitude: 7.358,
    status: 'active',
  },
  {
    id: 'mkt_cemetery_aba',
    name: 'Cemetery Market',
    market_name: 'Cemetery Market',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba South',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Cemetery Road, Aba',
    location: 'Cemetery Road, Aba',
    latitude: 5.122,
    longitude: 7.378,
    status: 'active',
  },
  {
    id: 'mkt_ahia_ohuru',
    name: 'Ahia Ohuru Market',
    market_name: 'Ahia Ohuru Market',
    town: 'Aba',
    city: 'Aba',
    state: 'Abia',
    lga: 'Aba South',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Ngwa Road / Ahia Ohuru, Aba',
    location: 'Ngwa Road / Ahia Ohuru, Aba',
    latitude: 5.104,
    longitude: 7.368,
    status: 'active',
  },
  // Umuahia Town (Umuahia North LGA)
  {
    id: 'mkt_umuahia_ubani',
    name: 'Orie Umuahia / Relief Market',
    market_name: 'Orie Umuahia / Relief Market',
    town: 'Umuahia',
    city: 'Umuahia',
    state: 'Abia',
    lga: 'Umuahia North',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Ubani Ibeku Modern Market, Umuahia',
    location: 'Ubani Ibeku, Umuahia',
    latitude: 5.485,
    longitude: 7.525,
    status: 'active',
  },
  {
    id: 'mkt_isi_gate_umuahia',
    name: 'Isi Gate Market',
    market_name: 'Isi Gate Market',
    town: 'Umuahia',
    city: 'Umuahia',
    state: 'Abia',
    lga: 'Umuahia North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Isi Gate Central, Umuahia',
    location: 'Isi Gate Central, Umuahia',
    latitude: 5.528,
    longitude: 7.496,
    status: 'active',
  },
  {
    id: 'mkt_orie_ugba_umuahia',
    name: 'Orie Ugba Market',
    market_name: 'Orie Ugba Market',
    town: 'Umuahia',
    city: 'Umuahia',
    state: 'Abia',
    lga: 'Umuahia North',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Ugba Junction, Umuahia',
    location: 'Ugba Junction, Umuahia',
    latitude: 5.534,
    longitude: 7.487,
    status: 'active',
  },
  // Ubakala Town (Umuahia South LGA)
  {
    id: 'mkt_apumiri_umuahia',
    name: 'Apumiri Market Ubakala',
    market_name: 'Apumiri Market Ubakala',
    town: 'Ubakala',
    state: 'Abia',
    lga: 'Umuahia South',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Apumiri Market Square, Ubakala',
    location: 'Ubakala, Umuahia South',
    latitude: 5.461,
    longitude: 7.476,
    status: 'active',
  },

  // ==========================================
  // EBONYI STATE
  // ==========================================
  // Abakaliki Town (Abakaliki & Ebonyi LGAs)
  {
    id: 'mkt_abakpa_abakaliki',
    name: 'Abakaliki Main Market',
    market_name: 'Abakaliki Main Market',
    town: 'Abakaliki',
    city: 'Abakaliki',
    state: 'Ebonyi',
    lga: 'Abakaliki',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Ogoja Road, Abakaliki',
    location: 'Ogoja Road, Abakaliki',
    latitude: 6.326,
    longitude: 8.114,
    status: 'active',
  },
  {
    id: 'mkt_intl_abakaliki',
    name: 'International Market Abakaliki',
    market_name: 'International Market Abakaliki',
    town: 'Abakaliki',
    city: 'Abakaliki',
    state: 'Ebonyi',
    lga: 'Abakaliki',
    marketDay: 'Nkwo',
    market_day: 'Nkwo',
    marketDays: ['Nkwo'],
    market_days: ['Nkwo'],
    isDaily: false,
    is_daily: false,
    address: 'Enugu-Abakaliki Expressway, Abakaliki',
    location: 'Enugu-Abakaliki Expressway, Abakaliki',
    latitude: 6.345,
    longitude: 8.098,
    status: 'active',
  },
  {
    id: 'mkt_kpirikpiri_ebonyi',
    name: 'Kpirikpiri Market',
    market_name: 'Kpirikpiri Market',
    town: 'Abakaliki',
    city: 'Abakaliki',
    state: 'Ebonyi',
    lga: 'Ebonyi',
    marketDay: 'Orie',
    market_day: 'Orie',
    marketDays: ['Orie'],
    market_days: ['Orie'],
    isDaily: false,
    is_daily: false,
    address: 'Old Enugu Road, Kpirikpiri, Abakaliki',
    location: 'Kpirikpiri Ring Road, Ebonyi LGA',
    latitude: 6.312,
    longitude: 8.128,
    status: 'active',
  },
  // Afikpo Town (Afikpo North LGA)
  {
    id: 'mkt_eke_afikpo',
    name: 'Eke Afikpo Market',
    market_name: 'Eke Afikpo Market',
    town: 'Afikpo',
    state: 'Ebonyi',
    lga: 'Afikpo North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Eke Market Square, Afikpo',
    location: 'Eke Market Square, Afikpo, Ebonyi',
    latitude: 5.892,
    longitude: 7.936,
    status: 'active',
  },
  // Imoha Town (Ezza North LGA)
  {
    id: 'mkt_eke_imoha_abakaliki',
    name: 'Eke Imoha Market',
    market_name: 'Eke Imoha Market',
    town: 'Imoha',
    state: 'Ebonyi',
    lga: 'Ezza North',
    marketDay: 'Eke',
    market_day: 'Eke',
    marketDays: ['Eke'],
    market_days: ['Eke'],
    isDaily: false,
    is_daily: false,
    address: 'Imoha Market Square, Ezza North',
    location: 'Imoha, Ezza North',
    latitude: 6.274,
    longitude: 8.012,
    status: 'active',
  },
];

export const MARKET_TOWN_BY_ID: Record<string, string> = Object.fromEntries(
  SEED_MARKETS.map((m) => [m.id, m.town])
);

export const MARKET_CITY_BY_ID: Record<string, SECity> = Object.fromEntries(
  SEED_MARKETS.filter((m) => m.city).map((m) => [m.id, m.city as SECity])
);

/**
 * Resolves the genuine town of a market without collapsing neighboring towns into the state capital.
 */
export function resolveMarketTown(input?: {
  id?: string;
  marketId?: string;
  town?: string;
  name?: string;
  marketName?: string;
  lga?: string;
  location?: string;
  address?: string;
  areaName?: string;
  landmark?: string;
  state?: string;
} | null): string {
  if (!input) return 'Awka';
  if (input.town && typeof input.town === 'string' && input.town.trim()) {
    return input.town.trim();
  }
  const id = input.id || input.marketId || '';
  if (id && MARKET_TOWN_BY_ID[id]) {
    return MARKET_TOWN_BY_ID[id];
  }

  const hay = [
    input.name,
    input.marketName,
    input.location,
    input.address,
    input.areaName,
    input.landmark,
    input.lga,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  // Specific towns first (do NOT lump into capital)
  if (hay.includes('adazi')) return 'Adazi-Nnukwu';
  if (hay.includes('nibo')) return 'Nibo';
  if (hay.includes('amawbia')) return 'Amawbia';
  if (hay.includes('abagana')) return 'Abagana';
  if (hay.includes('nkpor')) return 'Nkpor';
  if (hay.includes('ogidi')) return 'Ogidi';
  if (hay.includes('nnobi')) return 'Nnobi';
  if (hay.includes('ekwulobia')) return 'Ekwulobia';
  if (hay.includes('ogige') || hay.includes('nsukka')) return 'Nsukka';
  if (hay.includes('orba')) return 'Orba';
  if (hay.includes('obollo')) return 'Obollo-Afor';
  if (hay.includes('emene')) return 'Emene';
  if (hay.includes('awkunanaw') || hay.includes('garriki')) return 'Awkunanaw';
  if (hay.includes('orlu')) return 'Orlu';
  if (hay.includes('okigwe')) return 'Okigwe';
  if (hay.includes('egbeada')) return 'Egbeada';
  if (hay.includes('akabo')) return 'Akabo';
  if (hay.includes('ogbe')) return 'Ogbe';
  if (hay.includes('afor oru') || (hay.includes('oru') && hay.includes('ahiazu'))) return 'Oru';
  if (hay.includes('ubakala') || hay.includes('apumiri')) return 'Ubakala';
  if (hay.includes('afikpo')) return 'Afikpo';
  if (hay.includes('imoha')) return 'Imoha';

  // Major hubs
  if (hay.includes('awka') || hay.includes('amenyi') || hay.includes('amaenyi')) return 'Awka';
  if (hay.includes('onitsha') || hay.includes('ochanja') || hay.includes('ose okwodu')) return 'Onitsha';
  if (hay.includes('nnewi')) return 'Nnewi';
  if (hay.includes('ogbete') || hay.includes('kenyatta') || hay.includes('holy ghost') || hay.includes('enugu')) return 'Enugu';
  if (hay.includes('douglas') || hay.includes('ekeukwu') || hay.includes('owerri')) return 'Owerri';
  if (hay.includes('ariaria') || hay.includes('ekeoha') || hay.includes('ngwa road') || hay.includes('ahia ohuru') || /\baba\b/.test(hay)) return 'Aba';
  if (hay.includes('isi gate') || hay.includes('ubani') || hay.includes('ugba') || hay.includes('umuahia')) return 'Umuahia';
  if (hay.includes('abakpa') || hay.includes('kpirikpiri') || hay.includes('abakaliki')) return 'Abakaliki';

  return input.lga || 'Awka';
}

/**
 * Resolves SECity only if the market genuinely belongs to one of the 8 designated commercial city hubs.
 * Never assigns neighboring towns (e.g. Adazi-Nnukwu, Nibo, Nsukka, Afikpo) to a capital!
 */
export function resolveMarketCity(input: {
  id?: string;
  marketId?: string;
  city?: SECity;
  town?: string;
  name?: string;
  marketName?: string;
  lga?: string;
  location?: string;
  areaName?: string;
  landmark?: string;
  state?: string;
}): SECity | undefined {
  const town = resolveMarketTown(input);
  if (town && (SE_CITIES as readonly string[]).includes(town)) {
    return town as SECity;
  }
  // Backward compatibility: If an explicit valid SECity was saved and its town is genuinely that city
  if (input.city && SE_CITIES.includes(input.city) && (!input.town || input.town === input.city)) {
    return input.city;
  }
  return undefined;
}


export const SEED_ITEMS: MarketItem[] = [
  { id: 'item_garri_yellow', name: 'Yellow Garri (Ijebu / Igbo)', category: 'Foodstuff', unit: 'paint', status: 'active' },
  { id: 'item_garri_white', name: 'White Garri', category: 'Foodstuff', unit: 'paint', status: 'active' },
  { id: 'item_abakaliki_rice', name: 'Abakaliki Local Rice', category: 'Foodstuff', unit: 'paint', status: 'active' },
  { id: 'item_rice_50kg', name: 'Polished Rice (50kg Bag)', category: 'Foodstuff', unit: 'bag (50kg)', status: 'active' },
  { id: 'item_beans_oloyin', name: 'Honey Beans (Oloyin)', category: 'Foodstuff', unit: 'paint', status: 'active' },
  { id: 'item_palm_oil', name: 'Pure Red Palm Oil', category: 'Foodstuff', unit: 'bottle (75cl)', status: 'active' },
  { id: 'item_yam_tuber', name: 'White Yam (Ji Ocha)', category: 'Foodstuff', unit: 'tuber (large)', status: 'active' },
  { id: 'item_egusi', name: 'Shelled Egusi (Melon)', category: 'Foodstuff', unit: 'derica', status: 'active' },

  { id: 'item_tomatoes', name: 'Fresh Plum Tomatoes', category: 'Vegetables', unit: 'paint', status: 'active' },
  { id: 'item_ose_nsukka', name: 'Ose Nsukka (Aromatic Pepper)', category: 'Vegetables', unit: 'cup (large)', status: 'active' },
  { id: 'item_onions', name: 'Red Onions', category: 'Vegetables', unit: 'paint', status: 'active' },
  { id: 'item_ugu', name: 'Fresh Ugu (Fluted Pumpkin)', category: 'Vegetables', unit: 'bundle', status: 'active' },

  { id: 'item_stockfish', name: 'Stockfish (Okporoko Ear)', category: 'Meat & Fish', unit: 'medium bundle', status: 'active' },
  { id: 'item_crayfish', name: 'Dry Crayfish', category: 'Meat & Fish', unit: 'paint', status: 'active' },
  { id: 'item_beef', name: 'Fresh Red Beef', category: 'Meat & Fish', unit: 'kg', status: 'active' },
  { id: 'item_catfish', name: 'Smoked Mangala Catfish', category: 'Meat & Fish', unit: 'dozen', status: 'active' },

  { id: 'item_peak_milk', name: 'Peak Evaporated Milk', category: 'Provisions', unit: 'tin (160g)', status: 'active' },
  { id: 'item_indomie', name: 'Indomie Super Pack', category: 'Provisions', unit: 'carton (40)', status: 'active' },
  { id: 'item_golden_morn', name: 'Golden Morn Maize Cereal', category: 'Provisions', unit: 'pack (900g)', status: 'active' },

  { id: 'item_hollandis', name: 'Hollandis Wax Print', category: 'Clothes', unit: '6 yards', status: 'active' },
  { id: 'item_isiagu', name: 'Isiagu Velvet Top (Lions Head)', category: 'Clothes', unit: 'piece', status: 'active' },
  { id: 'item_akwete', name: 'Handwoven Akwete Cloth', category: 'Clothes', unit: 'wrapper', status: 'active' },

  { id: 'item_cement', name: 'Dangote Cement (42.5R)', category: 'Building Materials', unit: 'bag (50kg)', status: 'active' },
  { id: 'item_zinc', name: 'Long-Span Aluminum Sheet', category: 'Building Materials', unit: 'sheet', status: 'active' },
  { id: 'item_iron_rod', name: '12mm Reinforcement Iron Rod', category: 'Building Materials', unit: 'length (12m)', status: 'active' },

  { id: 'item_solar_panel', name: '200W Monocrystalline Solar Panel', category: 'Electronics', unit: 'unit', status: 'active' },
  { id: 'item_rechargeable_fan', name: '16-inch Rechargeable Fan + Solar', category: 'Electronics', unit: 'unit', status: 'active' },
  { id: 'item_tv_32', name: '32-inch Smart LED TV', category: 'Electronics', unit: 'unit', status: 'active' },

  { id: 'item_broiler', name: 'Live Mature Broiler Chicken', category: 'Livestock', unit: 'bird', status: 'active' },
  { id: 'item_goat', name: 'Local West African Dwarf Goat', category: 'Livestock', unit: 'head', status: 'active' },
];

export const FAKE_SEED_STALL_IDS: ReadonlySet<string> = new Set([
  'stall_mama_nkechi_awka',
  'stall_amenyi_awka_produce',
  'stall_sample_awka_meat_fish',
  'stall_mama_joy_onitsha',
  'stall_ochanja_onitsha',
  'stall_ogidi_provisions_hub',
  'stall_nnewi_spares_hub',
  'stall_ogbete_enugu_fresh',
  'stall_emene_enugu_foods',
  'stall_ada_spices_owerri',
  'stall_relief_owerri_groceries',
  'stall_aba_textiles_electronics',
  'stall_ekeoha_aba_fashion',
  'stall_ubani_umuahia_farm',
  'stall_isi_gate_umuahia_mart',
  'stall_ebonyi_rice_abakaliki',
  'stall_kpirikpiri_ebonyi_yams',
]);

// All demo/sample stalls and products have been removed.
// Real stalls and products are loaded strictly from the live Supabase database.
export const SEED_STALLS: Stall[] = [];

export const SEED_STALL_ITEMS: StallItem[] = [];

export const SEED_PRICES: PriceEntry[] = [];

export const TWELVE_STAPLE_PRODUCT_IDS = [] as const;

export const SEED_TWELVE_PRODUCTS: StallItem[] = [];

export function buildAutoSeedStallsForVendors(
  _existingVendors: VendorAccount[],
  existingStalls: Stall[]
): Stall[] {
  return existingStalls;
}

export function buildTwelveSeedProductsForStalls(_targetStalls: Stall[]): StallItem[] {
  return [];
}
