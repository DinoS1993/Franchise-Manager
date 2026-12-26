import { getSportConfig } from '../data/sports';
import type { Athlete, AthleteRegion, PositionSpec, SportId } from '../types/game';
import { clamp, createId, createRng, type Rng } from './rng';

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
    maleFirst: ['Victor', 'Samuel', 'Chidi', 'Tunde', 'Emeka', 'Kelechi', 'Ademola', 'Taiwo'],
    femaleFirst: ['Asisat', 'Rasheedat', 'Chioma', 'Ngozi', 'Chiamaka', 'Ify'],
    last: ['Okafor', 'Adeyemi', 'Chukwu', 'Balogun', 'Ndidi', 'Eze', 'Bankole', 'Iwobi', 'Onyeka'],
  },
  {
    code: 'SN',
    name: 'Senegal',
    region: 'africa',
    maleFirst: ['Sadio', 'Kalidou', 'Ismaila', 'Pape', 'Idrissa', 'Moussa', 'Boulaye'],
    femaleFirst: ['Aminata', 'Fatou', 'Awa', 'Khady', 'Mariama', 'Ndeye'],
    last: ['Diallo', 'Ndiaye', 'Sarr', 'Kouyate', 'Gueye', 'Mendy', 'Diouf', 'Cisse', 'Fall'],
  },
  {
    code: 'CM',
    name: 'Cameroon',
    region: 'africa',
    maleFirst: ['Andre', 'Vincent', 'Bryan', 'Eric', 'Karl', 'Jean', 'Frank'],
    femaleFirst: ['Ajara', 'Gabrielle', 'Estelle', 'Nadine', 'Claudine'],
    last: ['Aboubakar', 'Onana', 'Mbeumo', 'Anguissa', 'Nkoulou', 'Bassogog', 'Toko', 'Eto'],
  },
  {
    code: 'GH',
    name: 'Ghana',
    region: 'africa',
    maleFirst: ['Mohammed', 'Thomas', 'Jordan', 'Kamaldeen', 'Yaw', 'Tariq', 'Kofi'],
    femaleFirst: ['Evelyn', 'Portia', 'Akosua', 'Abena', 'Priscilla'],
    last: ['Kudus', 'Partey', 'Mensah', 'Boateng', 'Asamoah', 'Owusu', 'Appiah', 'Gyasi'],
  },
  {
    code: 'MA',
    name: 'Morocco',
    region: 'africa',
    maleFirst: ['Achraf', 'Hakim', 'Youssef', 'Sofyan', 'Noussair', 'Azzedine', 'Bilal'],
    femaleFirst: ['Ghizlane', 'Ibtissam', 'Salma', 'Nadia', 'Sakina', 'Hanane'],
    last: ['Hakimi', 'Ziyech', 'Amrabat', 'Bounou', 'Ounahi', 'Benatia', 'En-Nesyri', 'El-Khoury'],
  },
  {
    code: 'EG',
    name: 'Egypt',
    region: 'africa',
    maleFirst: ['Mohamed', 'Omar', 'Tarek', 'Mahmoud', 'Ahmed', 'Mostafa', 'Karim'],
    femaleFirst: ['Sara', 'Nour', 'Yasmine', 'Hoda', 'Farida', 'Salma'],
    last: ['Salah', 'Marmoush', 'Elneny', 'Hegazi', 'Hassan', 'Mansour', 'Farouk', 'Sobhi'],
  },
  {
    code: 'CI',
    name: 'Ivory Coast',
    region: 'africa',
    maleFirst: ['Didier', 'Nicolas', 'Franck', 'Sebastien', 'Serge', 'Wilfried', 'Simon'],
    femaleFirst: ['Ines', 'Mariam', 'Nadege', 'Rebecca', 'Awa'],
    last: ['Kessie', 'Zaha', 'Haller', 'Aurier', 'Sangare', 'Kone', 'Traore', 'Adingra'],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    region: 'africa',
    maleFirst: ['Percy', 'Themba', 'Bongani', 'Thabo', 'Sipho', 'Lyle', 'Teboho'],
    femaleFirst: ['Thembi', 'Refiloe', 'Lerato', 'Zanele', 'Noko'],
    last: ['Tau', 'Zwane', 'Mokoena', 'Sithole', 'Khumalo', 'Dlamini', 'Ndlovu', 'Foster'],
  },

  // ASIA
  {
    code: 'JP',
    name: 'Japan',
    region: 'asia',
    maleFirst: ['Kenji', 'Haruto', 'Kaoru', 'Takefusa', 'Daichi', 'Ren', 'Sora', 'Yuto', 'Rui'],
    femaleFirst: ['Yui', 'Saki', 'Hinata', 'Mina', 'Aoi', 'Haruka', 'Riko', 'Mana'],
    last: ['Takahashi', 'Sato', 'Nakamura', 'Tanaka', 'Kobayashi', 'Watanabe', 'Ito', 'Yoshida', 'Yamamoto', 'Endo'],
  },
  {
    code: 'KR',
    name: 'South Korea',
    region: 'asia',
    maleFirst: ['Min-Jae', 'Heung-Min', 'Kang-In', 'Ji-Sung', 'Jae-Sung', 'Hyun-Woo', 'Tae-Hyun'],
    femaleFirst: ['Ji-Soo', 'Seo-Yeon', 'Min-Ji', 'Ha-Eun', 'So-Yun', 'Ye-Jin'],
    last: ['Kim', 'Park', 'Son', 'Lee', 'Cho', 'Hwang', 'Jung', 'Kang', 'Yoon'],
  },
  {
    code: 'CN',
    name: 'China',
    region: 'asia',
    maleFirst: ['Wei', 'Lei', 'Jun', 'Hao', 'Ming', 'Zhen', 'Cheng', 'Bo'],
    femaleFirst: ['Shuang', 'Lin', 'Mei', 'Xia', 'Jing', 'Ying', 'Yue'],
    last: ['Wang', 'Zhang', 'Li', 'Chen', 'Liu', 'Yang', 'Wu', 'Zhao', 'Sun', 'Zhou'],
  },
  {
    code: 'PH',
    name: 'Philippines',
    region: 'asia',
    maleFirst: ['Kai', 'Paolo', 'Rafa', 'Mateo', 'Miguel', 'Kiefer', 'Dwight'],
    femaleFirst: ['Alyssa', 'Bea', 'Jia', 'Mika', 'Camille', 'Tots'],
    last: ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Mendoza', 'Ramos', 'Sotto', 'Ravena'],
  },
  {
    code: 'IN',
    name: 'India',
    region: 'asia',
    maleFirst: ['Sunil', 'Arjun', 'Rohan', 'Vikram', 'Kabir', 'Dev', 'Aarav'],
    femaleFirst: ['Aditi', 'Priya', 'Ananya', 'Kavya', 'Meera', 'Riya'],
    last: ['Chhetri', 'Sharma', 'Patel', 'Verma', 'Singh', 'Nair', 'Rao', 'Kapoor'],
  },
  {
    code: 'IR',
    name: 'Iran',
    region: 'asia',
    maleFirst: ['Mehdi', 'Sardar', 'Alireza', 'Amir', 'Reza', 'Hossein', 'Saeed'],
    femaleFirst: ['Zahra', 'Parisa', 'Niloofar', 'Maryam', 'Tara'],
    last: ['Taremi', 'Azmoun', 'Jahanbakhsh', 'Karimi', 'Hosseini', 'Rezaei', 'Mohammadi'],
  },

  // NORTH AMERICA
  {
    code: 'US',
    name: 'USA',
    region: 'north_america',
    maleFirst: ['Jalen', 'Marcus', 'Devon', 'Tyler', 'Christian', 'Caleb', 'Jordan', 'Austin', 'Trey', 'Bryce'],
    femaleFirst: ['Megan', 'Trinity', 'Sophia', 'Maya', 'Chloe', 'Madison', 'Alyssa', 'Paige', 'Aja'],
    last: ['Brooks', 'Carter', 'Mitchell', 'Hayes', 'Jenkins', 'Coleman', 'Robinson', 'Bennett', 'Grant', 'Foster', 'Sullivan'],
  },
  {
    code: 'CA',
    name: 'Canada',
    region: 'north_america',
    maleFirst: ['Alphonso', 'Jonathan', 'Shai', 'Jamal', 'Liam', 'Owen', 'Nathan'],
    femaleFirst: ['Christine', 'Jessie', 'Ashley', 'Kadeisha', 'Emma', 'Quinn'],
    last: ['Davies', 'David', 'Murray', 'Bouchard', 'Tremblay', 'MacLeod', 'Fraser', 'Brooks'],
  },
  {
    code: 'MX',
    name: 'Mexico',
    region: 'north_america',
    maleFirst: ['Santiago', 'Diego', 'Hirving', 'Raul', 'Edson', 'Luis', 'Cesar'],
    femaleFirst: ['Charlyn', 'Stephany', 'Katty', 'Rebeca', 'Valeria'],
    last: ['Gimenez', 'Lozano', 'Alvarez', 'Jimenez', 'Chavez', 'Herrera', 'Ochoa', 'Reyes'],
  },

  // SOUTH AMERICA
  {
    code: 'BR',
    name: 'Brazil',
    region: 'south_america',
    maleFirst: ['Gabriel', 'Vinicius', 'Lucas', 'Matheus', 'Thiago', 'Rafael', 'Bruno', 'Caio'],
    femaleFirst: ['Marta', 'Debinha', 'Kerolin', 'Rafaelle', 'Beatriz', 'Larissa', 'Gabi'],
    last: ['Silva', 'Santos', 'Oliveira', 'Costa', 'Pereira', 'Almeida', 'Ribeiro', 'Rocha', 'Barbosa', 'Ferreira'],
  },
  {
    code: 'AR',
    name: 'Argentina',
    region: 'south_america',
    maleFirst: ['Lautaro', 'Julian', 'Enzo', 'Rodrigo', 'Alexis', 'Franco', 'Facundo', 'Matias'],
    femaleFirst: ['Estefania', 'Yamila', 'Florencia', 'Camila', 'Aldana'],
    last: ['Martinez', 'Alvarez', 'Fernandez', 'Romero', 'Paredes', 'Molina', 'Medina', 'Gomez'],
  },
  {
    code: 'CO',
    name: 'Colombia',
    region: 'south_america',
    maleFirst: ['Luis', 'James', 'Jhon', 'Mateo', 'Camilo', 'Juan', 'Daniel'],
    femaleFirst: ['Linda', 'Catalina', 'Mayra', 'Leicy', 'Manuela'],
    last: ['Diaz', 'Rodriguez', 'Zapata', 'Arias', 'Quintero', 'Ospina', 'Murillo', 'Rios'],
  },
  {
    code: 'UY',
    name: 'Uruguay',
    region: 'south_america',
    maleFirst: ['Federico', 'Darwin', 'Ronald', 'Rodrigo', 'Facundo', 'Nicolas'],
    femaleFirst: ['Esperanza', 'Belen', 'Sofia', 'Wendy', 'Pamela'],
    last: ['Valverde', 'Nunez', 'Araujo', 'Bentancur', 'Gimenez', 'Suarez', 'Olivera'],
  },

  // BALKANS & EASTERN EUROPE
  {
    code: 'RS',
    name: 'Serbia',
    region: 'balkans_east',
    maleFirst: ['Nikola', 'Luka', 'Bogdan', 'Milos', 'Stefan', 'Dusan', 'Nemanja', 'Filip'],
    femaleFirst: ['Milica', 'Jovana', 'Tijana', 'Ivana', 'Jelena', 'Maja'],
    last: ['Jokic', 'Petrovic', 'Markovic', 'Jovic', 'Stojanovic', 'Popovic', 'Milinkovic', 'Pavlovic'],
  },
  {
    code: 'HR',
    name: 'Croatia',
    region: 'balkans_east',
    maleFirst: ['Luka', 'Mateo', 'Josko', 'Ivan', 'Mario', 'Dario', 'Domagoj'],
    femaleFirst: ['Ana', 'Ivana', 'Petra', 'Lucija', 'Klara'],
    last: ['Kovacic', 'Modric', 'Gvardiol', 'Perisic', 'Saric', 'Bogdanovic', 'Babic'],
  },
  {
    code: 'SI',
    name: 'Slovenia',
    region: 'balkans_east',
    maleFirst: ['Luka', 'Jan', 'Goran', 'Benjamin', 'Ziga', 'Klemen'],
    femaleFirst: ['Kaja', 'Nina', 'Lara', 'Eva', 'Nika'],
    last: ['Doncic', 'Oblak', 'Dragic', 'Sesko', 'Novak', 'Kralj'],
  },
  {
    code: 'GR',
    name: 'Greece',
    region: 'balkans_east',
    maleFirst: ['Giannis', 'Kostas', 'Vasilis', 'Nikos', 'Dimitris', 'Stefanos'],
    femaleFirst: ['Maria', 'Elena', 'Sofia', 'Eleni', 'Katerina'],
    last: ['Sloukas', 'Spanoulis', 'Papadopoulos', 'Nikolaidis', 'Georgiou', 'Tsitsipas'],
  },
  {
    code: 'PL',
    name: 'Poland',
    region: 'balkans_east',
    maleFirst: ['Robert', 'Piotr', 'Kamil', 'Jakub', 'Tomasz', 'Michal'],
    femaleFirst: ['Iga', 'Ewa', 'Karolina', 'Natalia', 'Paulina'],
    last: ['Zielinski', 'Kowalski', 'Nowak', 'Kaminski', 'Wisniewski', 'Lewandowski'],
  },

  // WESTERN & NORTHERN EUROPE
  {
    code: 'ES',
    name: 'Spain',
    region: 'western_europe',
    maleFirst: ['Alejandro', 'Pablo', 'Jordi', 'Sergio', 'Carlos', 'Adrian', 'Marc'],
    femaleFirst: ['Aitana', 'Alexia', 'Alba', 'Lucia', 'Marta', 'Paula', 'Ines'],
    last: ['Vidal', 'Navarro', 'Torres', 'Hernandez', 'Delgado', 'Ortega', 'Molina', 'Cano'],
  },
  {
    code: 'FR',
    name: 'France',
    region: 'western_europe',
    maleFirst: ['Kylian', 'Antoine', 'Victor', 'Theo', 'Benoit', 'Hugo', 'Jules'],
    femaleFirst: ['Wendie', 'Camille', 'Delphine', 'Marie', 'Lea', 'Clara'],
    last: ['Moreau', 'Laurent', 'Lefevre', 'Garnier', 'Chevalier', 'Fontaine', 'Mercier', 'Dupont'],
  },
  {
    code: 'DE',
    name: 'Germany',
    region: 'western_europe',
    maleFirst: ['Florian', 'Jamal', 'Kai', 'Lukas', 'Julian', 'Leon', 'Joshua'],
    femaleFirst: ['Alexandra', 'Lena', 'Klara', 'Lea', 'Hanna', 'Giulia'],
    last: ['Wirtz', 'Bauer', 'Richter', 'Berger', 'Wagner', 'Hoffman', 'Weber', 'Brandt'],
  },
  {
    code: 'IT',
    name: 'Italy',
    region: 'western_europe',
    maleFirst: ['Nicolo', 'Federico', 'Marco', 'Alessandro', 'Sandro', 'Lorenzo', 'Jannik'],
    femaleFirst: ['Sofia', 'Chiara', 'Giulia', 'Elena', 'Valeria', 'Paola'],
    last: ['Moretti', 'Rossi', 'Bianchi', 'Conti', 'Esposito', 'Lombardi', 'Ricci'],
  },
  {
    code: 'GB',
    name: 'England',
    region: 'western_europe',
    maleFirst: ['Jude', 'Bukayo', 'Phil', 'Declan', 'Oliver', 'Harry', 'Cole'],
    femaleFirst: ['Lauren', 'Alessia', 'Chloe', 'Georgia', 'Lucy', 'Keira'],
    last: ['Bellingham', 'Rice', 'Ward', 'Harrison', 'Clarke', 'Sterling', 'Walker'],
  },
  {
    code: 'SE',
    name: 'Sweden',
    region: 'western_europe',
    maleFirst: ['Viktor', 'Emil', 'Henrik', 'Alexander', 'Lucas', 'Filip'],
    femaleFirst: ['Fridolina', 'Kosovare', 'Stina', 'Hanna', 'Freja'],
    last: ['Lindqvist', 'Sorensen', 'Bergstrom', 'Holm', 'Ekstrom', 'Forsberg'],
  },

  // OCEANIA
  {
    code: 'AU',
    name: 'Australia',
    region: 'oceania',
    maleFirst: ['Josh', 'Patty', 'Mathew', 'Lachlan', 'Jack', 'Riley', 'Alex'],
    femaleFirst: ['Sam', 'Caitlin', 'Ellie', 'Steph', 'Hayley', 'Ash'],
    last: ['Giddey', 'Mills', 'Kerr', 'Ryan', 'Cooper', 'Mitchell', 'Reid', 'Campbell'],
  },
  {
    code: 'NZ',
    name: 'New Zealand',
    region: 'oceania',
    maleFirst: ['Steven', 'Chris', 'Finn', 'Liam', 'Tama', 'Callum'],
    femaleFirst: ['Ali', 'Ria', 'Hannah', 'Maia', 'Olivia'],
    last: ['Adams', 'Wood', 'Reid', 'Walker', 'Taylor', 'Bennett'],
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
  return {
    name: `${rng.pick(firstPool)} ${rng.pick(country.last)}`,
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

  return {
    id: createId(`ath_${options.sportId.slice(0, 3)}`, rng),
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

  return { roster, starterIds };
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
  rng: Rng = createRng()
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

  const headroom = Math.max(0, athlete.potential - athlete.overall);
  const bonusSessions = medicalLabLevel >= 3 && rng.chance(0.35 + medicalLabLevel * 0.05) ? 2 : 1;

  for (let i = 0; i < bonusSessions; i++) {
    // 55% chance to target the manager's chosen individual training focus!
    const key =
      i === 0 && athlete.trainingFocus && rng.chance(0.55)
        ? athlete.trainingFocus
        : rng.pick(statKeys);
    const maxCap = headroom > 0 ? 99 : Math.min(99, athlete.potential + 2);
    const gain = headroom >= 6 && rng.chance(0.35 + medicalLabLevel * 0.05) ? 2 : 1;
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
