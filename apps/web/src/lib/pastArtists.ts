export interface PastArtist {
  year: number;
  name: string;
  /** Who else played, or what people remember of the night. */
  also?: string;
}

/**
 * Who has headlined Bitotsav, newest first. Every line has a source in docs/LANDING.md, and a year
 * without one is left out. Add the next headliner at the top.
 */
export const PAST_ARTISTS: readonly PastArtist[] = [
  { year: 2026, name: "Armaan Malik" },
  { year: 2025, name: "Meet Bros", also: "With Khushboo Grewal" },
  { year: 2024, name: "Monali Thakur" },
  { year: 2019, name: "Shalmali Kholgade", also: "Naalayak and Moongphali played band night" },
  { year: 2017, name: "Sunidhi Chauhan", also: "About 10,000 people at the NCC Ground" },
  { year: 2016, name: "Mohit Chauhan" },
  { year: 2015, name: "Salim–Sulaiman" },
  { year: 2014, name: "Farhan Akhtar", also: "With Siddharth Mahadevan. Advaita and Underground Authority played too" },
  { year: 2013, name: "Kailash Kher", also: "With his band, Kailasa" },
  { year: 2012, name: "Jal" },
];
