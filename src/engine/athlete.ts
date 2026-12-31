import { getSportConfig } from '../data/sports';
import type { Athlete, AthleteRegion, PositionSpec, SportId } from '../types/game';
import { assignTraitsForAthlete } from './clubDepthPhase2';
import { clamp, createId, createRng, type Rng } from './rng';
import { alignStarterIdsToFormation } from './tactics';

export const TRAINING_COOLDOWN_MS = 60_000; // 60 seconds snappy cooldown

export interface CountryNamePool {
  code: string;
  name: string;
  region: AthleteRegion;
  maleFirst: string[];
  femaleFirst: string[];
  last: string[];
}

export const GLOBAL_COUNTRY_POOLS: CountryNamePool[] = [
  // AFRICA
  {
    code: 'NG',
    name: 'Nigeria',
    region: 'africa',
    maleFirst: ['Chidi', 'Tunde', 'Emeka', 'Ikenna', 'Femi', 'Ayo', 'Damilola', 'Segun'],
    femaleFirst: ['Chioma', 'Ngozi', 'Amina', 'Tolu', 'Funke', 'Bimpe'],
    last: ['Olawale', 'Bankole', 'Chukwu', 'Afolabi', 'Eze', 'Ogunleye', 'Nwachukwu', 'Ogunbiyi'],
  },
  {
    code: 'SN',
    name: 'Senegal',
    region: 'africa',
    maleFirst: ['Moussa', 'Cheikh', 'Ibrahima', 'Lamine', 'Ousmane', 'Modou', 'Babacar'],
    femaleFirst: ['Aminata', 'Fatou', 'Awa', 'Khady', 'Mariama', 'Ndeye'],
    last: ['Sall', 'Ndour', 'Fall', 'Thiam', 'Seck', 'Faye', 'Mbaye', 'Badji'],
  },
  {
    code: 'CM',
    name: 'Cameroon',
    region: 'africa',
    maleFirst: ['Alain', 'Cedric', 'Brice', 'Joel', 'Thierry', 'Herve', 'Patrick'],
    femaleFirst: ['Estelle', 'Nadine', 'Claudine', 'Mireille', 'Solange'],
    last: ['Tchami', 'Njoya', 'Ndi', 'Fokou', 'Talla', 'Bikoi', 'Ngoh', 'Essomba'],
  },
  {
    code: 'GH',
    name: 'Ghana',
    region: 'africa',
    maleFirst: ['Yaw', 'Kofi', 'Kwame', 'Nana', 'Kojo', 'Fiifi', 'Ebo'],
    femaleFirst: ['Akosua', 'Abena', 'Esi', 'Ama', 'Efua'],
    last: ['Mensah', 'Owusu', 'Osei', 'Addo', 'Darko', 'Boadu', 'Quaye', 'Tetteh'],
  },
  {
    code: 'MA',
    name: 'Morocco',
    region: 'africa',
    maleFirst: ['Karim', 'Mehdi', 'Samir', 'Nabil', 'Rachid', 'Tariq', 'Bilal'],
    femaleFirst: ['Salma', 'Nadia', 'Imane', 'Leila', 'Hanae', 'Kenza'],
    last: ['Bennani', 'Tazi', 'Fassi', 'Idrissi', 'El-Khoury', 'Chraibi', 'Berrada', 'Alami'],
  },
  {
    code: 'EG',
    name: 'Egypt',
    region: 'africa',
    maleFirst: ['Tarek', 'Hossam', 'Sherif', 'Khaled', 'Walid', 'Rami', 'Adel'],
    femaleFirst: ['Sara', 'Nour', 'Yasmine', 'Hoda', 'Farida', 'Mona'],
    last: ['Hassan', 'Mansour', 'Farouk', 'Nassar', 'Gaber', 'Kamel', 'Sadek', 'Zaki'],
  },
  {
    code: 'CI',
    name: 'Ivory Coast',
    region: 'africa',
    maleFirst: ['Arnaud', 'Cedric', 'Yannick', 'Benoit', 'Martial', 'Romaric', 'Fabrice'],
    femaleFirst: ['Ines', 'Mariam', 'Nadege', 'Rebecca', 'Clarisse'],
    last: ['Kouame', 'Kouadio', 'Brou', 'Yao', 'Kouassi', 'Doumbia', 'Gnahore', 'Tano'],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    region: 'africa',
    maleFirst: ['Thabo', 'Sipho', 'Kagiso', 'Mandla', 'Sibusiso', 'Bongani', 'Tshepo'],
    femaleFirst: ['Lerato', 'Zanele', 'Nandi', 'Thandi', 'Palesa'],
    last: ['Khumalo', 'Dlamini', 'Ndlovu', 'Mokoena', 'Sithole', 'Mahlangu', 'Nkosi', 'Botha'],
  },

  // ASIA
  {
    code: 'JP',
    name: 'Japan',
    region: 'asia',
    maleFirst: ['Kenji', 'Haruto', 'Ren', 'Sora', 'Yuto', 'Kaito', 'Shota', 'Daiki'],
    femaleFirst: ['Yui', 'Saki', 'Hinata', 'Mina', 'Aoi', 'Haruka', 'Riko', 'Mana'],
    last: ['Takahashi', 'Sato', 'Nakamura', 'Tanaka', 'Kobayashi', 'Watanabe', 'Ito', 'Yamamoto'],
  },
  {
    code: 'KR',
    name: 'South Korea',
    region: 'asia',
    maleFirst: ['Jun-Ho', 'Seo-Jun', 'Do-Yun', 'Si-Woo', 'Ji-Hoon', 'Hyun-Woo', 'Tae-Hyun'],
    femaleFirst: ['Ji-Soo', 'Seo-Yeon', 'Min-Ji', 'Ha-Eun', 'Ye-Jin', 'Soo-Bin'],
    last: ['Kim', 'Park', 'Lee', 'Choi', 'Jung', 'Kang', 'Yoon', 'Han'],
  },
  {
    code: 'CN',
    name: 'China',
    region: 'asia',
    maleFirst: ['Wei', 'Jun', 'Hao', 'Ming', 'Zhen', 'Cheng', 'Bo', 'Feng'],
    femaleFirst: ['Lin', 'Mei', 'Xia', 'Jing', 'Ying', 'Yue', 'Lan'],
    last: ['Wang', 'Zhang', 'Li', 'Chen', 'Liu', 'Yang', 'Wu', 'Zhao', 'Zhou'],
  },
  {
    code: 'PH',
    name: 'Philippines',
    region: 'asia',
    maleFirst: ['Paolo', 'Mateo', 'Miguel', 'Marco', 'Carlo', 'Rafael', 'Andres'],
    femaleFirst: ['Camille', 'Bianca', 'Sofia', 'Clarissa', 'Isabel', 'Mika'],
    last: ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Mendoza', 'Soriano', 'Garcia', 'Aquino'],
  },
  {
    code: 'IN',
    name: 'India',
    region: 'asia',
    maleFirst: ['Arjun', 'Rohan', 'Vikram', 'Kabir', 'Dev', 'Aarav', 'Nikhil'],
    femaleFirst: ['Aditi', 'Priya', 'Ananya', 'Kavya', 'Meera', 'Riya'],
    last: ['Sharma', 'Patel', 'Verma', 'Singh', 'Nair', 'Rao', 'Kapoor', 'Mehta'],
  },
  {
    code: 'IR',
    name: 'Iran',
    region: 'asia',
    maleFirst: ['Amir', 'Reza', 'Hossein', 'Saeed', 'Navid', 'Kaveh', 'Omid'],
    femaleFirst: ['Zahra', 'Parisa', 'Niloofar', 'Maryam', 'Tara'],
    last: ['Karimi', 'Hosseini', 'Rezaei', 'Mohammadi', 'Ahmadi', 'Moradi', 'Rahimi'],
  },

  // NORTH AMERICA
  {
    code: 'US',
    name: 'USA',
    region: 'north_america',
    maleFirst: ['Devon', 'Tyler', 'Caleb', 'Austin', 'Bryce', 'Trevor', 'Nolan', 'Garrett'],
    femaleFirst: ['Maya', 'Chloe', 'Madison', 'Paige', 'Hannah', 'Claire', 'Tessa'],
    last: ['Brooks', 'Carter', 'Hayes', 'Jenkins', 'Coleman', 'Bennett', 'Grant', 'Sullivan'],
  },
  {
    code: 'CA',
    name: 'Canada',
    region: 'north_america',
    maleFirst: ['Liam', 'Owen', 'Nathan', 'Callum', 'Ethan', 'Gavin', 'Cole'],
    femaleFirst: ['Emma', 'Claire', 'Sophie', 'Natalie', 'Lauren', 'Avery'],
    last: ['Bouchard', 'Tremblay', 'MacLeod', 'Fraser', 'Roy', 'Gagnon', 'Cote', 'Pelletier'],
  },
  {
    code: 'MX',
    name: 'Mexico',
    region: 'north_america',
    maleFirst: ['Diego', 'Emiliano', 'Mateo', 'Andres', 'Hector', 'Cesar', 'Arturo'],
    femaleFirst: ['Valeria', 'Camila', 'Renata', 'Daniela', 'Mariana'],
    last: ['Herrera', 'Reyes', 'Morales', 'Castillo', 'Vargas', 'Rojas', 'Delgado', 'Navarro'],
  },

  // SOUTH AMERICA
  {
    code: 'BR',
    name: 'Brazil',
    region: 'south_america',
    maleFirst: ['Lucas', 'Matheus', 'Thiago', 'Rafael', 'Bruno', 'Caio', 'Henrique', 'Danilo'],
    femaleFirst: ['Beatriz', 'Larissa', 'Camila', 'Fernanda', 'Juliana', 'Leticia'],
    last: ['Silva', 'Oliveira', 'Costa', 'Pereira', 'Almeida', 'Ribeiro', 'Rocha', 'Barbosa', 'Ferreira'],
  },
  {
    code: 'AR',
    name: 'Argentina',
    region: 'south_america',
    maleFirst: ['Franco', 'Facundo', 'Matias', 'Tomas', 'Ignacio', 'Lucas', 'Agustin'],
    femaleFirst: ['Florencia', 'Camila', 'Aldana', 'Valentina', 'Lucia'],
    last: ['Medina', 'Gomez', 'Diaz', 'Benitez', 'Sosa', 'Acosta', 'Ruiz', 'Pereyra'],
  },
  {
    code: 'CO',
    name: 'Colombia',
    region: 'south_america',
    maleFirst: ['Camilo', 'Andres', 'Sebastian', 'Esteban', 'Felipe', 'Julian', 'Mauricio'],
    femaleFirst: ['Catalina', 'Manuela', 'Laura', 'Andrea', 'Natalia'],
    last: ['Rios', 'Salazar', 'Cardona', 'Mejia', 'Pardo', 'Lozano', 'Montoya', 'Castro'],
  },
  {
    code: 'UY',
    name: 'Uruguay',
    region: 'south_america',
    maleFirst: ['Joaquin', 'Ignacio', 'Gonzalo', 'Martin', 'Santiago', 'Emanuel'],
    femaleFirst: ['Belen', 'Sofia', 'Lucia', 'Agustina', 'Florencia'],
    last: ['Mendez', 'Cabrera', 'Silveira', 'Pereira', 'Acuna', 'Borges', 'Ibarra'],
  },

  // BALKANS & EASTERN EUROPE
  {
    code: 'RS',
    name: 'Serbia',
    region: 'balkans_east',
    maleFirst: ['Milos', 'Stefan', 'Marko', 'Aleksa', 'Vuk', 'Ognjen', 'Lazar', 'Petar'],
    femaleFirst: ['Milica', 'Jovana', 'Ivana', 'Jelena', 'Maja', 'Teodora'],
    last: ['Petrovic', 'Markovic', 'Stojanovic', 'Popovic', 'Ilic', 'Djordjevic', 'Nikolic', 'Kostic'],
  },
  {
    code: 'HR',
    name: 'Croatia',
    region: 'balkans_east',
    maleFirst: ['Ivan', 'Marin', 'Bruno', 'Filip', 'Lovro', 'Karlo', 'Josip'],
    femaleFirst: ['Ana', 'Petra', 'Lucija', 'Klara', 'Ema', 'Iva'],
    last: ['Horvat', 'Babic', 'Knezevic', 'Vukovic', 'Maric', 'Tomic', 'Juric', 'Novak'],
  },
  {
    code: 'SI',
    name: 'Slovenia',
    region: 'balkans_east',
    maleFirst: ['Ziga', 'Klemen', 'Matic', 'Nejc', 'Rok', 'Anze', 'Tim'],
    femaleFirst: ['Kaja', 'Nina', 'Lara', 'Eva', 'Nika', 'Sara'],
    last: ['Novak', 'Kralj', 'Vidmar', 'Kovac', 'Zupan', 'Kos', 'Krajnc', 'Bizjak'],
  },
  {
    code: 'GR',
    name: 'Greece',
    region: 'balkans_east',
    maleFirst: ['Nikos', 'Dimitris', 'Panagiotis', 'Alexandros', 'Christos', 'Giorgos'],
    femaleFirst: ['Maria', 'Elena', 'Sofia', 'Eleni', 'Katerina', 'Anna'],
    last: ['Papadopoulos', 'Nikolaidis', 'Georgiou', 'Vlahos', 'Makris', 'Petrou', 'Pappas'],
  },
  {
    code: 'PL',
    name: 'Poland',
    region: 'balkans_east',
    maleFirst: ['Kamil', 'Jakub', 'Tomasz', 'Michal', 'Maciej', 'Dawid', 'Mateusz'],
    femaleFirst: ['Ewa', 'Karolina', 'Natalia', 'Paulina', 'Zofia', 'Maja'],
    last: ['Kowalski', 'Nowak', 'Kaminski', 'Wisniewski', 'Wojcik', 'Mazur', 'Krawczyk'],
  },

  // WESTERN & NORTHERN EUROPE
  {
    code: 'ES',
    name: 'Spain',
    region: 'western_europe',
    maleFirst: ['Alejandro', 'Jordi', 'Adrian', 'Marc', 'Hugo', 'Alvaro', 'Javier'],
    femaleFirst: ['Alba', 'Lucia', 'Paula', 'Ines', 'Elena', 'Carmen', 'Nuria'],
    last: ['Navarro', 'Delgado', 'Ortega', 'Cano', 'Serrano', 'Rubio', 'Molina', 'Vega'],
  },
  {
    code: 'FR',
    name: 'France',
    region: 'western_europe',
    maleFirst: ['Benoit', 'Hugo', 'Jules', 'Romain', 'Maxime', 'Clément', 'Bastien'],
    femaleFirst: ['Camille', 'Marie', 'Lea', 'Clara', 'Manon', 'Chloe'],
    last: ['Moreau', 'Laurent', 'Lefevre', 'Garnier', 'Chevalier', 'Fontaine', 'Mercier', 'Dupont'],
  },
  {
    code: 'DE',
    name: 'Germany',
    region: 'western_europe',
    maleFirst: ['Lukas', 'Jonas', 'Felix', 'Tobias', 'Moritz', 'Fabian', 'Niklas'],
    femaleFirst: ['Lena', 'Hanna', 'Clara', 'Sophie', 'Katharina', 'Marie'],
    last: ['Bauer', 'Richter', 'Berger', 'Wagner', 'Hoffman', 'Weber', 'Keller', 'Vogel'],
  },
  {
    code: 'IT',
    name: 'Italy',
    region: 'western_europe',
    maleFirst: ['Marco', 'Alessandro', 'Lorenzo', 'Matteo', 'Davide', 'Simone', 'Luca'],
    femaleFirst: ['Sofia', 'Chiara', 'Giulia', 'Elena', 'Valeria', 'Paola'],
    last: ['Moretti', 'Rossi', 'Bianchi', 'Conti', 'Esposito', 'Lombardi', 'Ricci', 'Gallo'],
  },
  {
    code: 'GB',
    name: 'England',
    region: 'western_europe',
    maleFirst: ['Oliver', 'Callum', 'Ethan', 'Owen', 'Sam', 'Liam', 'Ben'],
    femaleFirst: ['Chloe', 'Georgia', 'Lucy', 'Hannah', 'Emily', 'Grace'],
    last: ['Ward', 'Harrison', 'Clarke', 'Turner', 'Cooper', 'Edwards', 'Hughes', 'Mason'],
  },
  {
    code: 'SE',
    name: 'Sweden',
    region: 'western_europe',
    maleFirst: ['Emil', 'Henrik', 'Oskar', 'Filip', 'Anton', 'Erik', 'Gustav'],
    femaleFirst: ['Hanna', 'Freja', 'Astrid', 'Maja', 'Elin', 'Linnea'],
    last: ['Lindqvist', 'Bergstrom', 'Holm', 'Ekstrom', 'Nystrom', 'Sandberg', 'Engstrom'],
  },

  // OCEANIA
  {
    code: 'AU',
    name: 'Australia',
    region: 'oceania',
    maleFirst: ['Lachlan', 'Jack', 'Riley', 'Harrison', 'Connor', 'Callum', 'Ethan'],
    femaleFirst: ['Ellie', 'Hayley', 'Chloe', 'Grace', 'Maddison', 'Zoe'],
    last: ['Ryan', 'Cooper', 'Reid', 'Campbell', 'Fraser', 'Kelly', 'Murray', 'Scott'],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    region: 'oceania',
    maleFirst: ['Finn', 'Liam', 'Tama', 'Callum', 'Blake', 'Wiremu'],
    femaleFirst: ['Ria', 'Hannah', 'Maia', 'Olivia', 'Aria'],
    last: ['Reid', 'Walker', 'Taylor', 'Bennett', 'Wilson', 'Clarke', 'Fraser'],
  },
];

const REGION_ORDER: AthleteRegion[] = [
  'africa',
  'asia',
  'north_america',
  'south_america',
  'balkans_east',
  'western_europe',
  'oceania',
];

/**
 * Converts a 2-letter ISO code (e.g. 'JP', 'NG', 'US') into a Unicode regional flag emoji.
 */
export function getCountryFlag(code?: string): string {
  if (!code || code.length !== 2) return '🌍';
  const upper = code.toUpperCase();
  const a = upper.charCodeAt(0) - 65;
  const b = upper.charCodeAt(1) - 65;
  if (a < 0 || a > 25 || b < 0 || b > 25) return '🌍';
  return String.fromCodePoint(0x1f1e6 + a, 0x1f1e6 + b);
}

/**
 * Backfills nationality & region deterministically for legacy saved athletes.
 */
export function inferOriginForAthlete(athlete: Pick<Athlete, 'id' | 'name' | 'nationality' | 'countryName' | 'region'>): {
  nationality: string;
  countryName: string;
  region: AthleteRegion;
} {
  if (athlete.nationality && athlete.region) {
    const match = GLOBAL_COUNTRY_POOLS.find((c) => c.code === athlete.nationality);
    return {
      nationality: athlete.nationality,
      countryName: athlete.countryName ?? match?.name ?? athlete.nationality,
      region: athlete.region,
    };
  }
  // Try matching by last name first for accurate heritage
  const surname = athlete.name.split(' ').slice(-1)[0]?.toLowerCase() ?? '';
  const byLast = GLOBAL_COUNTRY_POOLS.find((c) => c.last.some((l) => l.toLowerCase() === surname));
  if (byLast) {
    return { nationality: byLast.code, countryName: byLast.name, region: byLast.region };
  }
  let h = 2166136261;
  const key = `${athlete.id}_${athlete.name}`;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const pool = GLOBAL_COUNTRY_POOLS[Math.abs(h) % GLOBAL_COUNTRY_POOLS.length];
  return { nationality: pool.code, countryName: pool.name, region: pool.region };
}

export function computeOverall(
  stats: { attack: number; defense: number; physical: number; tacticalIQ: number },
  position?: PositionSpec
): number {
  const weights = position?.weights ?? {
    attack: 0.25,
    defense: 0.25,
    physical: 0.25,
    tacticalIQ: 0.25,
  };
  const weighted =
    stats.attack * weights.attack +
    stats.defense * weights.defense +
    stats.physical * weights.physical +
    stats.tacticalIQ * weights.tacticalIQ;
  return clamp(Math.round(weighted), 35, 99);
}

/**
 * Top Eleven-inspired 1.0–5.0 star scale in 0.5 increments derived from 1–99 OVR.
 */
export function computeStarRating(overall: number): number {
  const normalized = clamp((overall - 36) / 11, 1, 5);
  return Math.round(normalized * 2) / 2;
}

export function computeMarketValue(overall: number, potential: number, age: number): number {
  const base = Math.pow(Math.max(1, overall - 34), 2.18) * 190;
  const potentialUpside = Math.max(0, potential - overall) * 6500;
  const ageFactor = age <= 21 ? 1.24 : age <= 26 ? 1.12 : age <= 30 ? 0.96 : 0.72;
  return Math.round(((base + potentialUpside) * ageFactor) / 5000) * 5000;
}

export function computeWage(overall: number): number {
  const raw = Math.pow(Math.max(1, overall - 38), 1.65) * 48;
  return Math.max(800, Math.round(raw / 100) * 100);
}

export function pickAthleteIdentity(
  gender: 'men' | 'women' | 'mixed',
  rng: Rng,
  preferredRegion?: AthleteRegion
): { name: string; nationality: string; countryName: string; region: AthleteRegion } {
  const region = preferredRegion ?? rng.pick(REGION_ORDER);
  const regionCountries = GLOBAL_COUNTRY_POOLS.filter((c) => c.region === region);
  const country = rng.pick(regionCountries.length > 0 ? regionCountries : GLOBAL_COUNTRY_POOLS);
  const useFemale =
    gender === 'women' ? true : gender === 'men' ? false : rng.chance(0.5);
  const firstPool = useFemale ? country.femaleFirst : country.maleFirst;
  const firstName = rng.pick(firstPool);
  const distinctLastPool = country.last.filter(
    (ln) => ln.toLowerCase() !== firstName.toLowerCase()
  );
  const lastName = rng.pick(distinctLastPool.length > 0 ? distinctLastPool : country.last);
  return {
    name: `${firstName} ${lastName}`,
    nationality: country.code,
    countryName: country.name,
    region: country.region,
  };
}

export function pickAthleteName(
  gender: 'men' | 'women' | 'mixed',
  rng: Rng,
  preferredRegion?: AthleteRegion
): string {
  return pickAthleteIdentity(gender, rng, preferredRegion).name;
}

export interface GenerateAthleteOptions {
  sportId: SportId;
  positionCode?: string;
  targetOverall: number;
  age?: number;
  potentialBoost?: number;
  preferredRegion?: AthleteRegion;
  portraitVariant?: number;
  rng?: Rng;
}

export function generateAthlete(options: GenerateAthleteOptions): Athlete {
  const rng = options.rng ?? createRng();
  const config = getSportConfig(options.sportId);
  const position =
    config.positions.find((p) => p.code === options.positionCode) ?? rng.pick(config.positions);

  const age = options.age ?? rng.int(19, 31);
  const target = clamp(options.targetOverall, 42, 92);

  // Bias attributes gently toward position weights while keeping natural variety
  const makeAttr = (weight: number): number => {
    const roleShift = Math.round((weight - 0.25) * 26);
    const variance = rng.int(-5, 5);
    return clamp(target + roleShift + variance, 35, 99);
  };

  let attack = makeAttr(position.weights.attack);
  let defense = makeAttr(position.weights.defense);
  let physical = makeAttr(position.weights.physical);
  let tacticalIQ = makeAttr(position.weights.tacticalIQ);
  let technique = clamp(
    Math.round(attack * 0.45 + tacticalIQ * 0.4 + physical * 0.15) + rng.int(-5, 5),
    35,
    99
  );
  let mentality = clamp(
    Math.round(tacticalIQ * 0.45 + defense * 0.25 + attack * 0.3 + (age >= 27 ? 3 : age <= 20 ? -2 : 0)) +
      rng.int(-5, 5),
    35,
    99
  );

  // Fine-tune toward exact target OVR so Tier 1 rosters stay PvP-fair
  let overall = computeOverall({ attack, defense, physical, tacticalIQ }, position);
  const delta = target - overall;
  if (Math.abs(delta) >= 2) {
    attack = clamp(attack + delta, 35, 99);
    defense = clamp(defense + delta, 35, 99);
    physical = clamp(physical + delta, 35, 99);
    tacticalIQ = clamp(tacticalIQ + delta, 35, 99);
    technique = clamp(technique + delta, 35, 99);
    mentality = clamp(mentality + delta, 35, 99);
    overall = computeOverall({ attack, defense, physical, tacticalIQ }, position);
  }

  const naturalGrowthRoom =
    age <= 19 ? rng.int(14, 24) : age <= 23 ? rng.int(6, 15) : age <= 27 ? rng.int(1, 6) : 0;
  const potential = clamp(overall + (options.potentialBoost ?? naturalGrowthRoom), overall, 96);
  const identity = pickAthleteIdentity(config.gender, rng, options.preferredRegion);
  const marketValue = computeMarketValue(overall, potential, age);
  const wage = computeWage(overall);
  const morale = rng.int(74, 86);

  const id = createId(`ath_${options.sportId.slice(0, 3)}`, rng);
  const traits = assignTraitsForAthlete(
    {
      id,
      sportId: options.sportId,
      position: position.code,
      overall,
      potential,
      age,
    },
    rng
  );

  return {
    id,
    name: identity.name,
    sportId: options.sportId,
    position: position.code,
    age,
    nationality: identity.nationality,
    countryName: identity.countryName,
    region: identity.region,
    portraitVariant: options.portraitVariant ?? rng.int(0, 15),
    attack,
    defense,
    physical,
    tacticalIQ,
    technique,
    mentality,
    overall,
    potential,
    wage,
    morale,
    satisfaction: clamp(morale + rng.int(-3, 5), 60, 92),
    recentRatings: [],
    benchedStreak: 0,
    marketValue,
    traits,
    contract: {
      rolePromise:
        overall >= 76 ? 'star' : overall >= 62 ? 'starter' : age <= 20 ? 'prospect' : 'rotation',
      releaseClause: Math.max(
        60_000,
        Math.round((marketValue * (age <= 22 ? 1.85 : 1.45)) / 5000) * 5000
      ),
      signingBonus: Math.round((wage * 2) / 1000) * 1000,
      goalBonus: Math.round((wage * 0.15) / 500) * 500,
    },
  };
}

/**
 * Top Eleven-inspired PvP-fair Tier 1 starter roster generator.
 * Every new club starts on an equalized ~58–60 avg OVR starter budget with:
 * - 1 Club Wonderkid (age 18–19, OVR 58, POT 81–86)
 * - 1 Veteran Captain (age 28–30, OVR 64)
 * - Balanced positional starters + bench
 */
export function generateStarterRoster(
  sportId: SportId,
  tierOffset = 0,
  rng: Rng = createRng()
): { roster: Athlete[]; starterIds: string[] } {
  const config = getSportConfig(sportId);
  const roster: Athlete[] = [];
  const starterIds: string[] = [];

  const starterPositions: string[] = [];
  const benchPositions: string[] = [];

  for (const pos of config.positions) {
    for (let i = 0; i < pos.starterSlots; i++) starterPositions.push(pos.code);
    for (let i = 0; i < pos.benchSlots; i++) benchPositions.push(pos.code);
  }

  while (starterPositions.length < config.starterCount) {
    starterPositions.push(rng.pick(config.positions).code);
  }
  while (benchPositions.length < config.benchSize) {
    benchPositions.push(rng.pick(config.positions).code);
  }

  // Deterministic spread around 59 OVR so average starter OVR is equalized (~58.5–60.0)
  const captainIdx = Math.min(1, starterPositions.length - 1);
  const wonderkidIdx = Math.max(0, starterPositions.length - 1);

  // Shuffle global regions so every new squad is truly international (Africa, Asia, US, South America, Europe, Oceania)
  const regionCycle = [...REGION_ORDER];
  for (let i = regionCycle.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = regionCycle[i];
    regionCycle[i] = regionCycle[j];
    regionCycle[j] = tmp;
  }
  const usedNames = new Set<string>();

  starterPositions.slice(0, config.starterCount).forEach((posCode, index) => {
    let targetOverall = 59 + tierOffset;
    let age = rng.int(22, 27);
    let potentialBoost: number | undefined;

    if (index === captainIdx) {
      targetOverall = 64 + tierOffset;
      age = rng.int(28, 30);
      potentialBoost = 2;
    } else if (index === wonderkidIdx) {
      targetOverall = 58 + tierOffset;
      age = rng.int(18, 19);
      potentialBoost = rng.int(22, 26);
    } else {
      const wave = index % 3 === 0 ? 2 : index % 3 === 1 ? -1 : -2;
      targetOverall = 59 + wave + tierOffset;
    }

    const preferredRegion = regionCycle[index % regionCycle.length];
    let athlete = generateAthlete({
      sportId,
      positionCode: posCode,
      targetOverall,
      age,
      potentialBoost,
      preferredRegion,
      portraitVariant: index,
      rng,
    });
    let retries = 0;
    while (usedNames.has(athlete.name) && retries < 6) {
      const iden = pickAthleteIdentity(config.gender, rng, preferredRegion);
      athlete = {
        ...athlete,
        name: iden.name,
        nationality: iden.nationality,
        countryName: iden.countryName,
        region: iden.region,
      };
      retries++;
    }
    usedNames.add(athlete.name);
    roster.push(athlete);
    starterIds.push(athlete.id);
  });

  benchPositions.slice(0, config.benchSize).forEach((posCode, index) => {
    const isYoungBench = index === 0;
    const slotNum = config.starterCount + index;
    const preferredRegion = regionCycle[slotNum % regionCycle.length];
    let athlete = generateAthlete({
      sportId,
      positionCode: posCode,
      targetOverall: (isYoungBench ? 54 : 56) + tierOffset,
      age: isYoungBench ? rng.int(18, 20) : rng.int(21, 28),
      potentialBoost: isYoungBench ? rng.int(16, 22) : undefined,
      preferredRegion,
      portraitVariant: slotNum,
      rng,
    });
    let retries = 0;
    while (usedNames.has(athlete.name) && retries < 6) {
      const iden = pickAthleteIdentity(config.gender, rng, preferredRegion);
      athlete = {
        ...athlete,
        name: iden.name,
        nationality: iden.nationality,
        countryName: iden.countryName,
        region: iden.region,
      };
      retries++;
    }
    usedNames.add(athlete.name);
    roster.push(athlete);
  });

  return { roster, starterIds: alignStarterIdsToFormation(sportId, roster, starterIds) };
}

export function getTrainingCooldownRemainingMs(athlete: Athlete, now: number): number {
  if (!athlete.lastTrainedAt) return 0;
  return Math.max(0, athlete.lastTrainedAt + TRAINING_COOLDOWN_MS - now);
}

export interface TrainResult {
  ok: boolean;
  reason?: string;
  athlete?: Athlete;
  improvedStats?: string[];
}

export function trainAthlete(
  athlete: Athlete,
  medicalLabLevel: number,
  now: number,
  rng: Rng = createRng(),
  u21GrowthBonus = 0
): TrainResult {
  const remaining = getTrainingCooldownRemainingMs(athlete, now);
  if (remaining > 0) {
    return { ok: false, reason: 'Athlete is still recovering from the last training session.' };
  }

  const config = getSportConfig(athlete.sportId);
  const posSpec = config.positions.find((p) => p.code === athlete.position);

  const statKeys = ['attack', 'defense', 'physical', 'tacticalIQ', 'technique', 'mentality'] as const;
  const baseTech =
    athlete.technique ?? clamp(Math.round(athlete.attack * 0.5 + athlete.tacticalIQ * 0.5), 35, 99);
  const baseMent =
    athlete.mentality ?? clamp(Math.round(athlete.tacticalIQ * 0.55 + athlete.defense * 0.45), 35, 99);
  const updated: Athlete & { technique: number; mentality: number } = {
    ...athlete,
    technique: baseTech,
    mentality: baseMent,
    lastTrainedAt: now,
  };
  const improvedStats: string[] = [];

  const isU21 = athlete.age <= 21;
  const youthBoost = isU21 ? clamp(u21GrowthBonus, 0, 0.55) : 0;
  const headroom = Math.max(0, athlete.potential - athlete.overall);
  const bonusSessions =
    (medicalLabLevel >= 3 || youthBoost > 0) &&
    rng.chance(clamp(0.35 + medicalLabLevel * 0.05 + youthBoost * 0.6, 0.1, 0.92))
      ? 2
      : 1;

  for (let i = 0; i < bonusSessions; i++) {
    // 55% chance to target the manager's chosen individual training focus!
    const key =
      i === 0 && athlete.trainingFocus && rng.chance(0.55)
        ? athlete.trainingFocus
        : rng.pick(statKeys);
    const maxCap = headroom > 0 ? 99 : Math.min(99, athlete.potential + 2);
    const gain =
      headroom >= 6 &&
      rng.chance(clamp(0.35 + medicalLabLevel * 0.05 + youthBoost * 0.5, 0.1, 0.9))
        ? 2
        : 1;
    const prevVal = updated[key];
    const nextVal = clamp(prevVal + gain, 35, maxCap);
    if (nextVal > prevVal) {
      updated[key] = nextVal;
      improvedStats.push(`${key} +${nextVal - prevVal}`);
    }
  }

  updated.overall = computeOverall(updated, posSpec);
  updated.potential = Math.max(updated.potential, updated.overall);
  updated.morale = clamp(updated.morale + 3 + Math.floor(medicalLabLevel / 2), 30, 100);
  updated.marketValue = computeMarketValue(updated.overall, updated.potential, updated.age);
  updated.wage = computeWage(updated.overall);

  return {
    ok: true,
    athlete: updated,
    improvedStats: improvedStats.length > 0 ? improvedStats : ['sharpness +1'],
  };
}

export function ageAndDevelopRoster(
  roster: Athlete[],
  youthAcademyLevel: number,
  rng: Rng = createRng()
): Athlete[] {
  return roster.map((athlete) => {
    const config = getSportConfig(athlete.sportId);
    const posSpec = config.positions.find((p) => p.code === athlete.position);
    const nextAge = athlete.age + 1;
    let delta = 0;

    if (nextAge <= 23 && athlete.overall < athlete.potential) {
      const gap = athlete.potential - athlete.overall;
      delta = Math.min(gap, rng.int(1, 2) + (youthAcademyLevel >= 3 ? 1 : 0));
    } else if (nextAge <= 28 && athlete.overall < athlete.potential) {
      delta = rng.chance(0.55) ? 1 : 0;
    } else if (nextAge >= 33) {
      delta = -rng.int(1, 2);
    }

    const attack = clamp(athlete.attack + delta, 35, 99);
    const defense = clamp(athlete.defense + delta, 35, 99);
    const physical = clamp(athlete.physical + (nextAge >= 32 ? delta - 1 : delta), 35, 99);
    const tacticalIQ = clamp(athlete.tacticalIQ + (nextAge <= 34 ? Math.max(0, delta) : 0), 35, 99);
    const baseTech =
      athlete.technique ?? clamp(Math.round(athlete.attack * 0.5 + athlete.tacticalIQ * 0.5), 35, 99);
    const baseMent =
      athlete.mentality ?? clamp(Math.round(athlete.tacticalIQ * 0.55 + athlete.defense * 0.45), 35, 99);
    const technique = clamp(baseTech + delta, 35, 99);
    const mentality = clamp(baseMent + (nextAge <= 35 ? Math.max(0, delta) + (nextAge >= 27 ? 1 : 0) : 0), 35, 99);
    const overall = computeOverall({ attack, defense, physical, tacticalIQ }, posSpec);

    return {
      ...athlete,
      age: nextAge,
      attack,
      defense,
      physical,
      tacticalIQ,
      technique,
      mentality,
      overall,
      potential: Math.max(athlete.potential, overall),
      marketValue: computeMarketValue(overall, Math.max(athlete.potential, overall), nextAge),
      wage: computeWage(overall),
      morale: clamp(athlete.morale + 5, 50, 95),
      // Softly dampen form streak between seasons
      recentRatings: (athlete.recentRatings ?? []).slice(-2),
    };
  });
}

export function getLineupAverageRating(roster: Athlete[], starterIds: string[]): number {
  const starters = roster.filter((a) => starterIds.includes(a.id));
  const group = starters.length > 0 ? starters : roster;
  if (group.length === 0) return 50;
  return Math.round(group.reduce((sum, a) => sum + a.overall, 0) / group.length);
}
