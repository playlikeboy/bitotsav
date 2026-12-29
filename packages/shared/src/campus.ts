import campus from "./campus.json" with { type: "json" };

export const CAMPUS = campus;

export interface Place {
  id: string;
  name: string;
  kind: "venue" | "food" | "hostel" | "help" | "landmark";
  /** Metres east and south of the map's top-left corner. */
  at: [number, number];
}

const at = (name: string): [number, number] => {
  const place = campus.places.find((candidate) => candidate.name === name);
  if (!place) throw new Error(`${name} is missing from campus.json`);
  return place.at as [number, number];
};

const place = (id: string, kind: Place["kind"], osmName: string, name = osmName): Place => ({
  id,
  kind,
  name,
  at: at(osmName),
});

/** Only places OpenStreetMap can locate. Others get a pin from the admin panel. */
export const PLACES: readonly Place[] = [
  place("shorbagh-1", "venue", "Shorbagh-1"),
  place("gp-birla", "venue", "GP Birla Auditorium"),
  place("lh-1-2", "venue", "Lecture Hall 1 & 2"),
  place("lh-3-4", "venue", "Lecture Hall 3 & 4"),
  place("ncc-ground", "venue", "NCC Ground"),
  place("fujiya", "venue", "Fujiya Ground"),
  place("music-room", "venue", "Music Room, Dhwani- Music Club", "Dhwani music room"),
  place("fine-arts", "venue", "Fine Arts Society"),
  place("badminton", "venue", "Indoor Badminton Court"),
  place("hot-n-cold", "food", "Hot 'N' Cold"),
  place("inner-canteen", "food", "Inner Canteen"),
  place("apni-rasoi", "food", "Apni Rasoi"),
  place("laxmi", "food", "Laxmi Canteen"),
  place("sharma-dhaba", "food", "Sharma Dhaba"),
  place("chhotu-dhaba", "food", "Chhotu Dhaba"),
  place("uco-atm", "help", "UCO Bank", "UCO Bank ATM"),
  place("sbi", "help", "State Bank of India", "SBI branch"),
  place("ms-xerox", "help", "MS Xerox"),
  place("transport", "help", "Transport Department"),
  place("guest-house", "help", "Institute Guest House - I", "Institute Guest House"),
  place("upper-lawn", "landmark", "Upper Lawn"),
  place("lower-lawn", "landmark", "Lower Lawn"),
  place("bit-park", "landmark", "BIT Park"),
  place("club-house", "landmark", "Club House"),
  place("shiv-mandir", "landmark", "Shiv Mandir"),
  place("srijan", "landmark", "Team Srijan Manufacturing House", "Team Srijan workshop"),
  place("firebolt", "landmark", "Firebolt Racing, Fabrication Bay", "Firebolt Racing bay"),
  place("shooting-range", "landmark", "NCC Shooting Range"),
  place("hostel-1", "hostel", "Hostel 1"),
  place("hostel-2", "hostel", "Hostel 2"),
  place("hostel-3", "hostel", "Hostel 3"),
  place("hostel-4", "hostel", "Hostel 4"),
  place("hostel-5", "hostel", "Hostel 5"),
  place("hostel-6", "hostel", "Hostel 6"),
  place("hostel-7", "hostel", "Hostel 7"),
  place("hostel-10", "hostel", "Hostel 10"),
  place("hostel-11", "hostel", "Hostel 11"),
  place("hostel-12", "hostel", "Hostel 12"),
  place("hostel-13", "hostel", "Hostel 13"),
];

export const findPlace = (id: string | null) => PLACES.find((candidate) => candidate.id === id) ?? null;

const METRES_PER_DEG_LAT = 110_760;
const METRES_PER_DEG_LON = 102_190;

const project = (lat: number, lon: number): [number, number] => [(lon - campus.bounds.west) * METRES_PER_DEG_LON, (campus.bounds.north - lat) * METRES_PER_DEG_LAT];

/** GPS to map metres. Null when the reading is off the map. */
export function locate(lat: number, lon: number): [number, number] | null {
  const [x, y] = project(lat, lon);
  return x < 0 || y < 0 || x > campus.width || y > campus.height ? null : [Math.round(x), Math.round(y)];
}

/** Map metres to GPS, for handing a place to another map. */
export const toGps = ([x, y]: readonly [number, number]): { lat: number; lon: number } => ({
  lat: campus.bounds.north - y / METRES_PER_DEG_LAT,
  lon: campus.bounds.west + x / METRES_PER_DEG_LON,
});

/** How far a reading is from the edge of the map. Good to a few percent within a city's distance. */
export function metresToCampus(lat: number, lon: number): number {
  const [x, y] = project(lat, lon);
  return Math.hypot(Math.max(0, -x, x - campus.width), Math.max(0, -y, y - campus.height));
}

export const distance = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const WALK_METRES_PER_MINUTE = 75;
